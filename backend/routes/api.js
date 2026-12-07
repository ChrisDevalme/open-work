import { Router, json } from 'express'
import * as accounts from '../controllers/accounts.js'
import * as boards from '../controllers/boards.js'
import { requireUser } from '../middleware/auth.js'

export const api = Router()
api.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !req.is('application/json')) {
    return res.status(415).json({ error: 'Send a JSON request.' })
  }
  next()
})
api.patch('/me', requireUser, json({ limit: '200kb' }), accounts.updateProfile)
api.use(json({ limit: '20kb' }))
api.post('/register', accounts.register)
api.post('/login', accounts.login)
api.post('/logout', accounts.logout)
api.use(requireUser)
api.get('/me', accounts.me)
api.get('/boards', boards.list)
api.post('/boards', boards.create)
api.post('/boards/join', boards.join)
api.use('/boards/:id', boards.requireBoard)
api.get('/boards/:id', boards.detail)
api.post('/boards/:id/invites', boards.invite)
api.patch('/boards/:id', boards.requireEditor, boards.rename)
api.post('/boards/:id/group-tasks', boards.requireEditor, boards.createGroupTask)
api.patch('/boards/:id/group-tasks/:taskId', boards.requireEditor, boards.updateGroupTask)
api.put('/boards/:id/quarter-reviews/:quarter', boards.requireContributor, boards.saveQuarterReview)
api.put('/boards/:id/trackers', boards.requireContributor, boards.saveTrackers)
api.put('/boards/:id/goal', boards.requireContributor, boards.goal)
api.put('/boards/:id/weeks/:week', boards.requireContributor, boards.checkIn)
