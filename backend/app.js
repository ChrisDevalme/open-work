import express from 'express'
import cookieParser from 'cookie-parser'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { api } from './routes/api.js'
import { connectDatabase } from './database.js'

export function createApp({ serveFrontend = false, deferWork } = {}) {
  const app = express()
  app.locals.deferWork = deferWork
  app.disable('x-powered-by')
  if (process.env.RENDER === 'true' || process.env.VERCEL === '1') app.set('trust proxy', 1)
  app.use('/api', cookieParser(), async (req, res, next) => {
    if (req.method === 'GET' && req.path === '/me' && !req.cookies.session) {
      res.set('Cache-Control', 'no-store')
      return res.status(401).json({ error: 'Sign in to continue.' })
    }
    await connectDatabase()
    next()
  }, api)
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found.' }))
  const frontend = fileURLToPath(new URL('../frontend/dist', import.meta.url))
  if (serveFrontend && existsSync(frontend)) {
    app.use(express.static(frontend))
    app.get(['/updates', '/quarterly', '/profile', '/boards', '/year', '/quarter', '/reset-password'], (_req, res) => res.sendFile('index.html', { root: frontend }))
  }
  app.use((error, _req, res, _next) => {
    if (error.code === 11000) return res.status(409).json({ error: 'An account with that email already exists.' })
    if (error.status === 400 || error.status === 413) return res.status(error.status).json({ error: 'Invalid request body.' })
    console.error(error.name, error.code ?? '')
    res.status(500).json({ error: 'Something went wrong. Try again.' })
  })
  return app
}
