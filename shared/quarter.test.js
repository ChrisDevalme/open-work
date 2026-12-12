import assert from 'node:assert/strict'
import test from 'node:test'
import { goalsForQuarter, removedGoalIds } from './quarter.js'

test('unfinished goals carry across a year boundary and stop after completion or removal', () => {
  const draft = { id: 'draft', text: 'Draft the guide', done: false }
  const publish = { id: 'publish', text: 'Publish the guide', done: false }
  const outline = { id: 'outline', text: 'Outline the guide', done: true }
  const member = { quarterGoals: new Map([['2026-Q4', [draft, publish, outline]]]) }

  assert.deepEqual(goalsForQuarter(member, '2027-Q1'), [draft, publish])
  const finished = { ...draft, done: true }
  member.removedQuarterGoals = new Map([['2027-Q1', removedGoalIds(member, '2027-Q1', [finished])]])
  member.quarterGoals.set('2027-Q1', [finished])

  assert.deepEqual(goalsForQuarter(member, '2027-Q1'), [finished])
  assert.deepEqual(goalsForQuarter(member, '2027-Q2'), [])
  assert.deepEqual(goalsForQuarter(member, '2026-Q4'), [draft, publish, outline])
})
