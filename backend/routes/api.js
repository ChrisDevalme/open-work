import { Router, json } from 'express'
import * as accounts from '../controllers/accounts.js'
import { generateWrapUp } from '../controllers/wrap-ups.js'
import * as projects from '../controllers/projects.js'
import * as boards from '../controllers/boards.js'
import { limitRequests } from '../middleware/rate-limit.js'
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
api.post('/register', limitRequests({ minutes: 15, perAddress: 15 }), accounts.register)
api.post('/login', limitRequests({ minutes: 15, perAddress: 35, perEmail: 8 }), accounts.login)
api.post('/password/forgot', limitRequests({ minutes: 15, perAddress: 20, perEmail: 3 }), accounts.requestPasswordReset)
api.post('/password/reset', limitRequests({ minutes: 15, perAddress: 20 }), accounts.resetPassword)
api.post('/logout', accounts.logout)
api.use(requireUser)
api.get('/me', accounts.me)
api.delete('/me', accounts.removeAccount)
api.get('/boards', boards.list)
api.post('/boards', boards.create)
api.post('/boards/join', boards.join)
api.delete('/boards/:id', boards.remove)
api.delete('/boards/:id/membership', boards.leave)
api.use('/boards/:id', boards.requireBoard)
api.get('/boards/:id', boards.detail)
api.post('/boards/:id/invites', boards.requireOwner, boards.invite)
api.patch('/boards/:id', boards.requireOwner, boards.rename)
api.delete('/boards/:id/members/:memberId', boards.requireOwner, boards.removeMember)
api.post('/boards/:id/group-tasks', boards.requireOwner, boards.createGroupTask)
api.patch('/boards/:id/group-tasks/:taskId', boards.requireOwner, boards.updateGroupTask)
api.put('/boards/:id/group-tasks/:taskId/completion', boards.completeGroupTask)
api.put('/boards/:id/quarter-reviews/:quarter', boards.saveQuarterReview)
api.put('/boards/:id/trackers', boards.saveTrackers)
api.put('/boards/:id/goal', boards.goal)
api.put('/boards/:id/weeks/:week', boards.checkIn)
api.post('/boards/:id/wrap-ups/:period', generateWrapUp)
api.post('/boards/:id/projects', boards.requireOwner, projects.createProject)
api.post('/boards/:id/projects/:projectId/tasks', boards.requireOwner, projects.createTask)
api.patch('/boards/:id/projects/:projectId/tasks/:taskId', projects.editTask)
