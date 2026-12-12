import { Types } from 'mongoose'
import { Board, Entry, User } from './index.js'

export const activeRecord = { deletingAt: { $exists: false } }
export const activeMembership = { leftAt: { $exists: false } }
export const membershipIdentity = member => ({ membershipId: member.membershipId ?? { $exists: false } })

async function finishBoardDeletion(boardId) {
  await Entry.deleteMany({ board: boardId })
  await Board.deleteOne({ _id: boardId, deletingAt: { $exists: true } })
}

export async function deleteOwnedBoard(boardId, owner) {
  const board = await Board.findOneAndUpdate({
    _id: boardId, owner,
  }, { $set: { deletingAt: new Date() } }).select('_id')
  if (!board) return false
  await finishBoardDeletion(board.id)
  return true
}

async function finishLeaving(boardId, member) {
  const user = new Types.ObjectId(member.user)
  const identity = membershipIdentity(member)
  await Entry.deleteMany({ board: boardId, user, ...identity })
  await Board.updateOne({ _id: boardId, members: { $elemMatch: { user, ...identity, leftAt: { $exists: true } } } }, [
    { $set: {
      members: { $filter: { input: '$members', as: 'member', cond: { $ne: ['$$member.user', user] } } },
      projects: { $map: { input: { $ifNull: ['$projects', []] }, as: 'project', in: {
        $mergeObjects: ['$$project', { tasks: { $map: { input: '$$project.tasks', as: 'task', in: {
          $cond: [{ $eq: ['$$task.assignee', user] }, { $mergeObjects: ['$$task', { assignee: null }] }, '$$task'],
        } } } }],
      } } },
      groupTasks: { $map: { input: { $ifNull: ['$groupTasks', []] }, as: 'task', in: {
        $mergeObjects: ['$$task', { completedBy: {
          $filter: { input: { $ifNull: ['$$task.completedBy', []] }, as: 'completed', cond: { $ne: ['$$completed', user] } },
        } }],
      } } },
    } },
  ], { updatePipeline: true })
}

export async function leaveBoard(boardId, user) {
  const board = await Board.findOneAndUpdate({
    _id: boardId, ...activeRecord, owner: { $ne: user }, 'members.user': user,
  }, { $set: { 'members.$.leftAt': new Date() } }).select('members')
  if (!board) return false
  await finishLeaving(board.id, board.members.find(member => String(member.user) === String(user)))
  return true
}

async function finishAccountDeletion(userId) {
  for (const board of await Board.find({ owner: userId }).select('_id')) {
    await deleteOwnedBoard(board.id, userId)
  }
  for (const board of await Board.find({ ...activeRecord, 'members.user': userId }).select('_id')) {
    await leaveBoard(board.id, userId)
  }
  await Entry.deleteMany({ user: userId })
  await User.deleteOne({ _id: userId, deletingAt: { $exists: true } })
}

export async function deleteAccount(userId) {
  await User.updateOne({ _id: userId }, { $set: { deletingAt: new Date() } })
  await finishAccountDeletion(userId)
}

export async function resumeDeletions() {
  for (const user of await User.find({ deletingAt: { $exists: true } }).select('_id')) {
    await finishAccountDeletion(user.id)
  }
  for (const board of await Board.find({ deletingAt: { $exists: true } }).select('_id')) {
    await finishBoardDeletion(board.id)
  }
  for (const board of await Board.find({ 'members.leftAt': { $exists: true } }).select('members')) {
    for (const member of board.members.filter(item => item.leftAt)) {
      await finishLeaving(board.id, member)
    }
  }
}

export async function migrateGroupTasks() {
  await Board.updateMany({ groupTasks: { $elemMatch: { completedBy: { $exists: false } } } }, [
    { $set: { groupTasks: { $map: { input: '$groupTasks', as: 'task', in: {
      $mergeObjects: ['$$task', { completedBy: { $ifNull: ['$$task.completedBy', {
        $cond: ['$$task.done', { $map: {
          input: { $filter: { input: '$members', as: 'member', cond: { $ne: ['$$member.role', 'viewer'] } } },
          as: 'member', in: '$$member.user',
        } }, []],
      }] } }],
    } } } } },
  ], { timestamps: false, updatePipeline: true })
}
