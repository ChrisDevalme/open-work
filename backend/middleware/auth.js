import { createHmac, timingSafeEqual } from 'node:crypto'

const lifetime = 7 * 24 * 60 * 60
const cookie = { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/' }
const signature = value => createHmac('sha256', process.env.SESSION_SECRET).update(value).digest('hex')

export function signIn(res, id) {
  const value = `${id}.${Math.floor(Date.now() / 1000) + lifetime}`
  res.cookie('session', `${value}.${signature(value)}`, { ...cookie, maxAge: lifetime * 1000 })
}
export function signOut(res) {
  res.clearCookie('session', cookie)
}
export function requireUser(req, res, next) {
  const match = /^([a-f0-9]{24})\.(\d+)\.([a-f0-9]{64})$/.exec(req.cookies.session ?? '')
  if (!match || Number(match[2]) <= Date.now() / 1000 ||
    !timingSafeEqual(Buffer.from(match[3]), Buffer.from(signature(`${match[1]}.${match[2]}`)))) {
    return res.status(401).json({ error: 'Sign in to continue.' })
  }
  req.user = match[1]
  next()
}
