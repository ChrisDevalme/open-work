import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { activeRecord, deleteAccount } from '../models/lifecycle.js'
import { User } from '../models/index.js'
import { signIn, signOut } from '../middleware/auth.js'

const derive = promisify(scrypt)
const validPassword = password => typeof password === 'string' && password.length >= 6 && password.length <= 128
const normalizeEmail = email => typeof email === 'string' ? email.trim().toLowerCase() : ''
const validEmail = email => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
const tokenDigest = token => createHash('sha256').update(token).digest('hex')
async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const key = await derive(password, salt, 64)
  return `${salt}:${key.toString('hex')}`
}
const profile = ({ id, name, email, bio = '', avatar = '' }) => ({ id, name, email, bio, avatar })

function validAvatar(value) {
  if (value === '') return true
  if (typeof value !== 'string' || value.length > 180_000 ||
    !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return false
  const photo = Buffer.from(value.slice('data:image/jpeg;base64,'.length), 'base64')
  return photo.length > 4 && photo[0] === 0xff && photo[1] === 0xd8 && photo[2] === 0xff &&
    photo.at(-2) === 0xff && photo.at(-1) === 0xd9
}

export async function register(req, res) {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : ''
  const email = normalizeEmail(req.body.email)
  const { password } = req.body
  if (!name || name.length > 80 || !validEmail(email) || !validPassword(password)) {
    return res.status(400).json({ error: 'Enter a name, a valid email, and a password of 6–128 characters.' })
  }
  const user = await User.create({ name, email, password: await hashPassword(password) })
  signIn(res, user)
  res.status(201).json(profile(user))
}
export async function login(req, res) {
  const { email, password } = req.body
  if (typeof email !== 'string' || email.length > 254 || typeof password !== 'string' || password.length > 128) {
    return res.status(400).json({ error: 'Enter an email and password.' })
  }
  const user = await User.findOne({ email: normalizeEmail(email), ...activeRecord }).select('+password')
  const [salt, hash] = user?.password.split(':') ?? ['00000000000000000000000000000000', '00'.repeat(64)]
  const key = await derive(password, salt, 64)
  if (!timingSafeEqual(key, Buffer.from(hash, 'hex')) || !user) {
    return res.status(401).json({ error: 'Email or password is incorrect.' })
  }
  signIn(res, user)
  res.json(profile(user))
}
export async function me(req, res) {
  const user = await User.findById(req.user)
  if (!user) return res.status(401).json({ error: 'Sign in to continue.' })
  res.json(profile(user))
}
export async function updateProfile(req, res) {
  const { name, bio, avatar } = req.body ?? {}
  const changes = {}
  if (name !== undefined) {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) {
      return res.status(400).json({ error: 'Enter a display name of up to 80 characters.' })
    }
    changes.name = name.trim()
  }
  if (bio !== undefined) {
    if (typeof bio !== 'string' || bio.trim().length > 300) {
      return res.status(400).json({ error: 'Enter a bio of up to 300 characters.' })
    }
    changes.bio = bio.trim()
  }
  if (avatar !== undefined) {
    if (!validAvatar(avatar)) return res.status(400).json({ error: 'Choose a valid profile photo.' })
    changes.avatar = avatar
  }
  if (!Object.keys(changes).length) return res.status(400).json({ error: 'Enter a profile change to save.' })
  const user = await User.findByIdAndUpdate(req.user, { $set: changes }, { returnDocument: 'after' })
  if (!user) return res.status(401).json({ error: 'Sign in to continue.' })
  res.json(profile(user))
}
function resetOrigin() {
  try {
    const url = new URL(process.env.PUBLIC_APP_URL)
    if (url.protocol === 'https:' || (process.env.NODE_ENV !== 'production' && url.protocol === 'http:' &&
      ['localhost', '127.0.0.1'].includes(url.hostname))) return url.origin
  } catch {}
  return null
}

async function sendResetLink(email, origin) {
  const token = randomBytes(32).toString('base64url')
  const digest = tokenDigest(token)
  const user = await User.findOneAndUpdate({ email, ...activeRecord }, {
    $set: { passwordReset: { digest, expires: new Date(Date.now() + 30 * 60_000) } },
  }).select('_id')
  if (!user) return
  const link = new URL('/reset-password', origin)
  link.hash = new URLSearchParams({ token }).toString()
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.PASSWORD_RESET_FROM, to: [email], subject: 'Reset your Open Work password',
        text: `Open this link to choose a new password: ${link.href}

This link expires in 30 minutes. If you didn’t request a reset, you can ignore this email.`,
      }),
      signal: AbortSignal.timeout(10000),
    })
    if (!response.ok) throw new Error('Email provider declined the request.')
  } catch (error) {
    await User.updateOne({ _id: user.id, 'passwordReset.digest': digest }, { $unset: { passwordReset: 1 } })
    throw error
  }
}

export function requestPasswordReset(req, res) {
  const email = normalizeEmail(req.body?.email)
  if (!validEmail(email)) return res.status(400).json({ error: 'Enter a valid email address.' })
  const origin = resetOrigin()
  if (!origin || !process.env.RESEND_API_KEY || !process.env.PASSWORD_RESET_FROM) {
    return res.status(503).json({ error: 'Password reset email is unavailable right now.' })
  }
  const delivery = sendResetLink(email, origin).catch(() => console.error('Password reset email delivery failed.'))
  req.app.locals.deferWork?.(delivery)
  res.json({ ok: true })
}

export async function resetPassword(req, res) {
  const { token, password } = req.body ?? {}
  if (!validPassword(password)) return res.status(400).json({ error: 'Enter a password of 6–128 characters.' })
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return res.status(400).json({ error: 'This reset link is invalid or expired.' })
  }
  const filter = { ...activeRecord, 'passwordReset.digest': tokenDigest(token), 'passwordReset.expires': { $gt: new Date() } }
  if (!await User.exists(filter)) return res.status(400).json({ error: 'This reset link is invalid or expired.' })
  const passwordHash = await hashPassword(password)
  filter['passwordReset.expires'] = { $gt: new Date() }
  const result = await User.updateOne(filter, {
    $set: { password: passwordHash }, $unset: { passwordReset: 1 }, $inc: { sessionVersion: 1 },
  })
  if (!result.matchedCount) return res.status(400).json({ error: 'This reset link is invalid or expired.' })
  signOut(res)
  res.json({ ok: true })
}

export async function removeAccount(req, res) {
  await deleteAccount(req.user)
  signOut(res)
  res.json({ ok: true })
}
export function logout(req, res) {
  signOut(res)
  res.json({ ok: true })
}
