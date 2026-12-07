import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { User } from '../models/index.js'
import { signIn, signOut } from '../middleware/auth.js'

const derive = promisify(scrypt)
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
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : ''
  const { password } = req.body
  if (!name || name.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
    typeof password !== 'string' || password.length < 12 || password.length > 128) {
    return res.status(400).json({ error: 'Enter a name, a valid email, and a password of 12–128 characters.' })
  }
  const salt = randomBytes(16).toString('hex')
  const key = await derive(password, salt, 64)
  const user = await User.create({ name, email, password: `${salt}:${key.toString('hex')}` })
  signIn(res, user.id)
  res.status(201).json(profile(user))
}
export async function login(req, res) {
  const { email, password } = req.body
  if (typeof email !== 'string' || email.length > 254 || typeof password !== 'string' || password.length > 128) {
    return res.status(400).json({ error: 'Enter an email and password.' })
  }
  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password')
  const [salt, hash] = user?.password.split(':') ?? ['00000000000000000000000000000000', '00'.repeat(64)]
  const key = await derive(password, salt, 64)
  if (!timingSafeEqual(key, Buffer.from(hash, 'hex')) || !user) {
    return res.status(401).json({ error: 'Email or password is incorrect.' })
  }
  signIn(res, user.id)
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
export function logout(req, res) {
  signOut(res)
  res.json({ ok: true })
}
