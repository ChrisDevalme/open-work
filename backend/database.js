import mongoose from 'mongoose'
import { User, Entry } from './models/index.js'
import { migrateGroupTasks, resumeDeletions } from './models/lifecycle.js'
import { migrateQuarterGoals } from './models/migrate-quarter-goals.js'
import { localDay, quarterOf } from '../shared/quarter.js'

let initialization

async function initialize() {
  const { MONGO_URI, SESSION_SECRET } = process.env
  if (!MONGO_URI || !SESSION_SECRET || SESSION_SECRET.length < 32) {
    throw new Error('Set MONGO_URI and a SESSION_SECRET of at least 32 characters.')
  }
  await mongoose.connect(MONGO_URI, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000 })
  await Promise.all([User.init(), Entry.init()])
  await migrateQuarterGoals(quarterOf(localDay()))
  await resumeDeletions()
  await migrateGroupTasks()
}

export function connectDatabase() {
  initialization ??= initialize().catch(error => {
    initialization = undefined
    throw error
  })
  return initialization
}
