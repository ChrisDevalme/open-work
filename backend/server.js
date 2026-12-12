import express from 'express'
import cookieParser from 'cookie-parser'
import mongoose from 'mongoose'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { api } from './routes/api.js'
import { User, Entry } from './models/index.js'

import { migrateGroupTasks, resumeDeletions } from './models/lifecycle.js'
import { migrateQuarterGoals } from './models/migrate-quarter-goals.js'
import { localDay, quarterOf } from '../shared/quarter.js'

const { MONGO_URI, SESSION_SECRET, HOST, PORT = 3001 } = process.env
if (!MONGO_URI || !SESSION_SECRET || SESSION_SECRET.length < 32) {
  throw new Error('Set MONGO_URI and a SESSION_SECRET of at least 32 characters.')
}
await mongoose.connect(MONGO_URI)
await Promise.all([User.init(), Entry.init()])
await migrateQuarterGoals(quarterOf(localDay()))
await resumeDeletions()
await migrateGroupTasks()
const app = express()
app.disable('x-powered-by')
if (process.env.RENDER === 'true') app.set('trust proxy', 1)
app.use('/api', cookieParser(), api)
app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found.' }))
const frontend = fileURLToPath(new URL('../frontend/dist', import.meta.url))
if (existsSync(frontend)) {
  app.use(express.static(frontend))
  app.get(['/updates', '/quarterly', '/profile', '/projects', '/boards', '/year', '/quarter', '/reset-password'], (_req, res) => res.sendFile('index.html', { root: frontend }))
}
app.use((error, _req, res, _next) => {
  if (error.code === 11000) return res.status(409).json({ error: 'An account with that email already exists.' })
  if (error.status === 400 || error.status === 413) return res.status(error.status).json({ error: 'Invalid request body.' })
  console.error(error.name, error.code ?? '')
  res.status(500).json({ error: 'Something went wrong. Try again.' })
})
app.listen(PORT, HOST, () => console.log(`Open Work listening on port ${PORT}`))
