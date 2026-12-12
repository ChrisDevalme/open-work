import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { isValidObjectId } from 'mongoose'
import { goalsForQuarter, localDay, quarterDates, quarterOf, removedGoalIds } from '../../shared/quarter.js'
import { activeMembership, activeRecord, deleteOwnedBoard, leaveBoard, membershipIdentity } from '../models/lifecycle.js'
import { Board, Entry, User } from '../models/index.js'
import { wrapUpsEnabled } from './wrap-ups.js'

const digest = code => createHash('sha256').update(code).digest('hex')
const clean = (value, max) => typeof value === 'string' && value.trim().length <= max ? value.trim() : null
const validId = value => typeof value === 'string' && /^[a-z0-9-]{1,64}$/.test(value)
const trackersFor = member => member.trackers ?? (
  member.metric ? [{ id: 'legacy', name: member.metric, target: 1 }] : []
)
const visibleBoard = (id, user, identity = {}) => ({
  _id: id, ...activeRecord, members: { $elemMatch: { user, ...activeMembership, ...identity } },
})
const boardForRequest = req => visibleBoard(req.board.id, req.user, membershipIdentity(req.boardMember))
const missing = res => res.status(404).json({ error: 'Board not found.' })

export async function requireBoard(req, res, next) {
  if (!isValidObjectId(req.params.id)) return missing(res)
  req.board = await Board.findOne(visibleBoard(req.params.id, req.user))
  if (!req.board) return missing(res)
  const member = req.board.members.find(item => String(item.user) === req.user)
  req.boardMember = member
  req.boardRole = String(req.board.owner) === req.user ? 'owner' : 'contributor'
  next()
}

export function requireOwner(req, res, next) {
  if (req.boardRole !== 'owner') {
    return res.status(403).json({ error: 'Only the board owner can manage this board.' })
  }
  next()
}

export async function list(req, res) {
  res.json(await Board.find({ ...activeRecord, members: { $elemMatch: { user: req.user, ...activeMembership } } }).select('name owner').sort({ createdAt: 1 }))
}
export async function create(req, res) {
  const name = clean(req.body.name, 80)
  if (!name) return res.status(400).json({ error: 'Enter a board name of up to 80 characters.' })
  const board = await Board.create({ name, owner: req.user, members: [{ user: req.user, membershipId: randomUUID() }] })
  if (!await User.exists({ _id: req.user, ...activeRecord })) {
    await deleteOwnedBoard(board.id, req.user)
    return res.status(401).json({ error: 'Sign in to continue.' })
  }
  res.status(201).json({ _id: board.id, name, owner: board.owner })
}
export async function detail(req, res) {
  await req.board.populate({ path: 'members.user', select: 'name avatar bio', match: activeRecord })
  const board = req.board.toJSON()
  const ownWrapUps = board.members.find(member => String(member.user?._id) === req.user)?.wrapUps
  const wrapUps = Object.fromEntries(Object.entries(ownWrapUps ?? {}).flatMap(([key, recap]) =>
    recap.text ? [[key, { text: recap.text, generatedAt: recap.generatedAt }]] : []))
  board.members = board.members.filter(member => !member.leftAt && member.user).map(({ wrapUps, ...member }) => ({
    ...member, role: String(member.user._id) === String(board.owner) ? 'owner' : 'contributor',
  }))
  const memberships = board.members.map(member => ({ user: member.user._id, ...membershipIdentity(member) }))
  const entries = memberships.length ? await Entry.find({ board: board._id, $or: memberships }).sort({ week: -1 }) : []
  res.json({ board, entries, wrapUps, wrapUpsEnabled: wrapUpsEnabled() })
}
export async function invite(req, res) {
  const code = randomBytes(24).toString('base64url')
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  await Board.updateOne({ _id: req.board.id }, { $pull: { invites: { expires: { $lte: new Date() } } } })
  await Board.updateOne({ _id: req.board.id }, { $push: { invites: { digest: digest(code), expires } } })
  res.status(201).json({ code, expires, role: 'contributor' })
}
export async function join(req, res) {
  const code = clean(req.body.code, 32)
  if (!code || !/^[\w-]{32}$/.test(code)) {
    return res.status(400).json({ error: 'Enter a valid invitation code.' })
  }
  const hash = digest(code)
  const validInvite = { digest: hash, expires: { $gt: new Date() } }
  const filter = { ...activeRecord, 'members.user': { $ne: req.user }, invites: { $elemMatch: validInvite } }
  const source = await Board.findOne(filter, { invites: { $elemMatch: validInvite } })
    .schemaLevelProjections(false)
  if (source?.invites.length) {
    const board = await Board.findOneAndUpdate({
      ...filter, _id: source.id, invites: { $elemMatch: { ...validInvite, expires: { $gt: new Date() } } },
    }, {
      $push: { members: { user: req.user, membershipId: randomUUID() } },
      $pull: { invites: { digest: hash } },
    }, { returnDocument: 'after' }).select('name owner')
    if (board) {
      if (await User.exists({ _id: req.user, ...activeRecord })) return res.json(board)
      await leaveBoard(board.id, req.user)
      return res.status(401).json({ error: 'Sign in to continue.' })
    }
  }
  res.status(400).json({ error: 'Invitation expired, was used, or belongs to a board you already joined.' })
}

export async function rename(req, res) {
  const name = clean(req.body.name, 80)
  if (!name) return res.status(400).json({ error: 'Enter a board name of up to 80 characters.' })
  await Board.updateOne({ _id: req.board.id }, { $set: { name } })
  res.json({ name })
}

export async function createGroupTask(req, res) {
  const text = clean(req.body.text, 200)
  if (!text) return res.status(400).json({ error: 'Enter a group task of up to 200 characters.' })
  await Board.updateOne(boardForRequest(req), { $push: { groupTasks: { text, completedBy: [] } } })
  res.status(201).json({ ok: true })
}

export async function updateGroupTask(req, res) {
  const { taskId } = req.params
  const text = clean(req.body.text, 200)
  if (!text) return res.status(400).json({ error: 'Enter a group task of up to 200 characters.' })
  if (!isValidObjectId(taskId)) return res.status(404).json({ error: 'Group task not found.' })
  const result = await Board.updateOne({ ...boardForRequest(req), 'groupTasks._id': taskId }, {
    $set: { 'groupTasks.$.text': text },
  })
  if (!result.matchedCount) return res.status(404).json({ error: 'Group task not found.' })
  res.json({ ok: true })
}

export async function completeGroupTask(req, res) {
  const { taskId } = req.params
  const { done } = req.body
  if (typeof done !== 'boolean') return res.status(400).json({ error: 'Choose a completion status.' })
  if (!isValidObjectId(taskId)) return res.status(404).json({ error: 'Group task not found.' })
  const result = await Board.updateOne({ ...boardForRequest(req), 'groupTasks._id': taskId }, {
    [done ? '$addToSet' : '$pull']: { 'groupTasks.$.completedBy': req.user },
  })
  if (!result.matchedCount) return res.status(404).json({ error: 'Group task not found.' })
  res.json({ ok: true })
}

export async function remove(req, res) {
  const { id } = req.params
  if (!isValidObjectId(id) || !await deleteOwnedBoard(id, req.user)) return missing(res)
  res.json({ ok: true })
}

export async function leave(req, res) {
  const { id } = req.params
  if (!isValidObjectId(id)) return missing(res)
  if (await Board.exists({ _id: id, ...activeRecord, owner: req.user })) {
    return res.status(409).json({ error: 'Board owners can delete their board from its settings.' })
  }
  if (!await leaveBoard(id, req.user)) return missing(res)
  res.json({ ok: true })
}

export async function removeMember(req, res) {
  const { memberId } = req.params
  if (!isValidObjectId(memberId)) return res.status(404).json({ error: 'Board member not found.' })
  if (String(req.board.owner) === memberId.toLowerCase()) {
    return res.status(409).json({ error: 'The board owner cannot be removed.' })
  }
  if (!await leaveBoard(req.board.id, memberId.toLowerCase())) return res.status(404).json({ error: 'Board member not found.' })
  res.json({ ok: true })
}

function trackerSettings(trackers) {
  if (!Array.isArray(trackers) || trackers.length > 20 || !trackers.every(tracker =>
    tracker && validId(tracker.id) && clean(tracker.name, 80) &&
    Number.isFinite(tracker.target) && tracker.target > 0) ||
    new Set(trackers.map(tracker => tracker.id)).size !== trackers.length) return null
  return trackers.map(({ id, name, target }) => ({ id, name: name.trim(), target }))
}

export async function goal(req, res) {
  const { goals, quarter = quarterOf(localDay()), trackers } = req.body
  if (!quarterDates(quarter)) return res.status(400).json({ error: 'Choose a valid quarter.' })
  if (!Array.isArray(goals) || !goals.every(goal => goal && validId(goal.id) && clean(goal.text, 500) &&
    (goal.done === undefined || typeof goal.done === 'boolean')) ||
    new Set(goals.map(goal => goal.id)).size !== goals.length) {
    return res.status(400).json({ error: 'Enter up to 500 characters for each goal.' })
  }
  const changes = {
    ['members.$.removedQuarterGoals.' + quarter]: removedGoalIds(req.boardMember, quarter, goals),
    ['members.$.quarterGoals.' + quarter]: goals.map(({ id, text, done = false }) => ({ id, text: text.trim(), done })),
  }
  if (trackers !== undefined) {
    const settings = trackerSettings(trackers)
    if (!settings) return res.status(400).json({ error: 'Enter a name and a positive target for each tracker.' })
    changes['members.$.trackers'] = settings
  }
  await Board.updateOne(boardForRequest(req), { $set: changes })
  res.json({ ok: true })
}

export async function saveTrackers(req, res) {
  const settings = trackerSettings(req.body.trackers)
  if (!settings) return res.status(400).json({ error: 'Enter a name and a positive target for each tracker.' })
  await Board.updateOne(boardForRequest(req), { $set: { 'members.$.trackers': settings } })
  res.json({ ok: true })
}
export async function saveQuarterReview(req, res) {
  const { quarter } = req.params
  const dates = quarterDates(quarter)
  if (!dates) return res.status(400).json({ error: 'Choose a valid quarter.' })
  if (localDay() < dates.finalWeek) {
    return res.status(409).json({ error: 'The wrap-up opens in the final week of the quarter.' })
  }
  const notes = Object.fromEntries(['accomplishments', 'openWork', 'nextQuarter']
    .map(field => [field, clean(req.body[field], 3000)]))
  if (Object.values(notes).includes(null)) {
    return res.status(400).json({ error: 'Enter up to 3,000 characters per response.' })
  }
  await Board.updateOne(boardForRequest(req), {
    $set: { ['members.$.quarterReviews.' + quarter]: notes },
  })
  res.json({ ok: true })
}
export async function checkIn(req, res) {
  const { week } = req.params
  const date = new Date(week + 'T00:00:00Z')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week) || !Number.isFinite(+date) ||
    date.toISOString().slice(0, 10) !== week || date.getUTCDay() !== 1) {
    return res.status(400).json({ error: 'Choose a valid Monday.' })
  }
  const { commitments, trackerValues } = req.body
  const progress = clean(req.body.progress, 2000)
  const blockers = clean(req.body.blockers, 2000)
  const member = req.boardMember
  const filter = { board: req.board.id, user: req.user, week, ...membershipIdentity(member) }
  const goals = new Map(goalsForQuarter(member, quarterOf(week)).map(goal => [goal.id, goal.text]))
  const previous = await Entry.findOne(filter).select('commitments stoppedRepeatIds')
  for (const task of previous?.commitments ?? []) {
    if (task.goalId && !goals.has(task.goalId)) goals.set(task.goalId, task.goalText)
  }
  const stopped = req.body.stoppedRepeatIds ?? previous?.stoppedRepeatIds ?? []
  const validCommitments = Array.isArray(commitments) && commitments.every(item =>
    item && clean(item.text, 200) && typeof item.done === 'boolean' &&
      (item.goalId == null || goals.has(item.goalId)) &&
      (item.repeatId === undefined || (validId(item.repeatId) && item.goalId != null)) &&
      (item.recurring === undefined || (typeof item.recurring === 'boolean' && item.repeatId !== undefined)) &&
      (item.repeatStarts === undefined || (item.repeatStarts === true && item.recurring === true)))
  if (!validCommitments || !Array.isArray(stopped) || !stopped.every(validId)) {
    return res.status(400).json({ error: 'Check your weekly tasks and repeat settings.' })
  }
  const repeating = commitments.flatMap(item => item.repeatId ? [item.repeatId] : [])
  if (new Set(repeating).size !== repeating.length || stopped.some(id => repeating.includes(id))) {
    return res.status(400).json({ error: 'Save each repeating task only once per week.' })
  }
  const trackers = trackersFor(member)
  if ([progress, blockers].includes(null) || !Array.isArray(trackerValues) ||
    trackerValues.length > trackers.length || !trackerValues.every(item => item &&
      trackers.some(tracker => tracker.id === item.id) &&
      Number.isFinite(item.value) && item.value >= 0) ||
    new Set(trackerValues.map(item => item.id)).size !== trackerValues.length) {
    return res.status(400).json({ error: 'Check your commitments and tracker values. Refresh the board if your trackers changed.' })
  }
  const trackerProgress = trackers.map(({ id, name, target }) => ({
    id, name, target, value: trackerValues.find(item => item.id === id)?.value ?? 0,
  }))
  const update = { $set: {
    commitments: commitments.map(({ text, done, goalId, repeatId, recurring, repeatStarts }) => ({
      text: text.trim(), done, goalId, goalText: goals.get(goalId),
      repeatId, recurring, repeatStarts,
    })),
    stoppedRepeatIds: [...new Set(stopped)],
    progress, blockers, trackerProgress,
  } }
  let entry
  try {
    entry = await Entry.findOneAndUpdate(filter, update, { upsert: true, returnDocument: 'after' })
  } catch (error) {
    if (error.code !== 11000) throw error
    entry = await Entry.findOneAndUpdate(filter, update, { returnDocument: 'after' })
    if (!entry) return res.status(409).json({ error: 'Refresh the board and try saving again.' })
  }
  if (!await Board.exists(boardForRequest(req))) {
    await Entry.deleteOne({ _id: entry._id, updatedAt: entry.updatedAt })
    return missing(res)
  }
  res.json(entry)
}
