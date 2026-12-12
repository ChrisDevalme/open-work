import { Types, isValidObjectId } from 'mongoose'
import { Board } from '../models/index.js'
import { activeMembership, activeRecord, membershipIdentity } from '../models/lifecycle.js'
import { projectStatuses } from '../../shared/projects.js'

const clean = (value, max) => typeof value === 'string' && value.trim().length <= max ? value.trim() : null
const missing = res => res.status(404).json({ error: 'Project or task not found.' })

function boardFilter(req, assignee) {
  const memberships = [{ members: { $elemMatch: { user: req.user, ...activeMembership, ...membershipIdentity(req.boardMember) } } }]
  if (assignee) memberships.push({ members: { $elemMatch: { user: assignee, ...activeMembership } } })
  return { _id: req.board.id, ...activeRecord, $and: memberships }
}

export async function createProject(req, res) {
  const name = clean(req.body.name, 80)
  if (!name) return res.status(400).json({ error: 'Enter a project name of up to 80 characters.' })
  const project = { _id: new Types.ObjectId(), name, tasks: [] }
  const result = await Board.updateOne(boardFilter(req), { $push: { projects: project } })
  if (!result.matchedCount) return missing(res)
  res.status(201).json(project)
}

function taskFields(body) {
  const title = clean(body.title, 120)
  const notes = clean(body.notes ?? '', 1200)
  const due = body.due || null
  const assignee = body.assignee || null
  const date = typeof due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(due) ? new Date(due + 'T00:00:00Z') : null
  if (!title || notes === null ||
    (due !== null && (!date || !Number.isFinite(+date) || date.toISOString().slice(0, 10) !== due)) ||
    (assignee !== null && (typeof assignee !== 'string' || !isValidObjectId(assignee)))) return null
  return { title, notes, due, assignee }
}

export async function createTask(req, res) {
  const { projectId } = req.params
  if (!isValidObjectId(projectId)) return missing(res)
  const fields = taskFields(req.body)
  if (!fields) return res.status(400).json({ error: 'Check the task title, notes, assignee, and due date.' })
  const task = { ...fields, _id: new Types.ObjectId(), status: 'todo' }
  const result = await Board.updateOne({ ...boardFilter(req, task.assignee), 'projects._id': projectId },
    { $push: { 'projects.$[project].tasks': task } }, { arrayFilters: [{ 'project._id': projectId }] })
  if (!result.matchedCount) return res.status(404).json({ error: 'The project or selected member is no longer available.' })
  res.status(201).json(task)
}

export async function editTask(req, res) {
  const { projectId, taskId } = req.params
  if (!isValidObjectId(projectId) || !isValidObjectId(taskId)) return missing(res)

  const owner = req.boardRole === 'owner'
  const statusOnly = Object.keys(req.body).every(key => key === 'status')
  if (!owner && !statusOnly) return res.status(403).json({ error: 'Only the board owner can change task details.' })
  const fields = statusOnly ? {} : taskFields(req.body)
  if (!fields || (req.body.status === undefined ? statusOnly : (typeof req.body.status !== 'string' || !Object.hasOwn(projectStatuses, req.body.status)))) {
    return res.status(400).json({ error: 'Check the task details and status.' })
  }
  if (req.body.status !== undefined) fields.status = req.body.status

  const taskMatch = { _id: taskId, ...(!owner && { assignee: req.user }) }
  const result = await Board.updateOne({
    ...boardFilter(req, fields.assignee), projects: { $elemMatch: { _id: projectId, tasks: { $elemMatch: taskMatch } } },
  }, {
    $set: Object.fromEntries(Object.entries(fields).map(([key, value]) => ['projects.$[project].tasks.$[task].' + key, value])),
  }, {
    arrayFilters: [{ 'project._id': projectId }, Object.fromEntries(Object.entries(taskMatch).map(([key, value]) => ['task.' + key, value]))],
  })
  if (!result.matchedCount) return missing(res)
  res.json({ ok: true })
}
