import { createHmac, timingSafeEqual } from 'node:crypto'
import { User } from '../models/index.js'
import { activeRecord } from '../models/lifecycle.js'

const lifetime = 7 * 24 * 60 * 60
const cookie = { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/' }
const signature = value => createHmac('sha256', process.env.SESSION_SECRET).update(value).digest('hex')
const unauthorized = res => res.status(401).json({ error: 'Sign in to continue.' })

export function signIn(res, user) {
  const value = [user.id, Math.floor(Date.now() / 1000) + lifetime, user.sessionVersion ?? 0].join('.')
  res.cookie('session', `${value}.${signature(value)}`, { ...cookie, maxAge: lifetime * 1000 })
}
export function signOut(res) {
  res.clearCookie('session', cookie)
}
export async function requireUser(req, res, next) {
  const token = req.cookies.session ?? ''
  const match = /^([a-f0-9]{24})\.(\d+)(?:\.(\d+))?\.([a-f0-9]{64})$/.exec(token)
  if (!match || Number(match[2]) <= Date.now() / 1000 ||
    !timingSafeEqual(Buffer.from(match[4]), Buffer.from(signature(token.slice(0, -65))))) {
    return unauthorized(res)
  }
  const account = await User.findOne({ _id: match[1], ...activeRecord }).select('sessionVersion')
  if (!account || (account.sessionVersion ?? 0) !== Number(match[3] ?? 0)) return unauthorized(res)
  req.user = match[1]
  next()
}
