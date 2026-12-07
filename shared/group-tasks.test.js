import assert from 'node:assert/strict'
import test from 'node:test'
import { groupTaskProgress } from './group-tasks.js'

const participant = (_id, role) => ({ user: { _id }, role })
const board = {
  owner: 'owner',
  members: [participant('owner', 'owner'), participant('member', 'contributor'), participant('reader', 'viewer')],
}

test('a shared task stays open until each contributor has completed their part', () => {
  const partial = groupTaskProgress(board, { completedBy: ['owner', 'reader', 'departed'] })
  assert.equal(partial.checked, 1)
  assert.equal(partial.participants.length, 2)
  assert.equal(partial.done, false)
  assert.equal(groupTaskProgress(board, { completedBy: ['owner', 'member'] }).done, true)
})

test('a new contributor is required and departed contributors are excluded', () => {
  const completedBy = ['owner', 'member']
  const newMember = { ...board, members: [...board.members, participant('editor', 'editor')] }
  assert.equal(groupTaskProgress(newMember, { completedBy }).done, false)
  const fewerMembers = { ...board, members: board.members.filter(member => member.user._id !== 'member') }
  assert.equal(groupTaskProgress(fewerMembers, { completedBy }).done, true)
})
