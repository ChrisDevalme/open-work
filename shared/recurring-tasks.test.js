import assert from 'node:assert/strict'
import test from 'node:test'
import { projectRecurringEntries } from './recurring-tasks.js'

const members = [
  { user: { _id: 'alex' }, quarterGoals: { '2026-Q4': [{ id: 'portfolio' }], '2027-Q1': [{ id: 'portfolio' }] } },
  { user: { _id: 'casey' }, quarterGoals: { '2026-Q4': [{ id: 'portfolio' }] } },
]
const task = { goalId: 'portfolio', text: 'Share a portfolio update', repeatId: 'portfolio-update', recurring: true }
const first = entry('2026-11-30', [{ ...task, done: true, repeatStarts: true }])

function entry(week, commitments, fields = {}) {
  return { user: 'alex', week, commitments, ...fields }
}

test('repeats start unchecked, cover skipped weeks, and stop at the quarter boundary', () => {
  const result = projectRecurringEntries(members, [first], '2027-01-11')
  assert.deepEqual(result.map(item => item.week), ['2026-12-28', '2026-12-21', '2026-12-14', '2026-12-07', '2026-11-30'])
  assert.ok(result.slice(0, -1).every(item => item.recurringOnly && item.commitments[0].done === false))
  assert.deepEqual(result.at(-1), first)
  assert.equal(first.commitments[0].done, true)
})

test('a repeat joins existing tasks without duplicating a saved occurrence or another member', () => {
  const saved = entry('2026-12-07', [{ text: 'Other task', done: true }])
  const accounted = entry('2026-12-14', [{ ...task, done: true }])
  const other = { ...saved, user: 'casey' }
  const result = projectRecurringEntries(members, [first, saved, accounted, other], '2026-12-14')
  assert.deepEqual(result.find(item => item.week === saved.week && item.user === 'alex').commitments,
    [...saved.commitments, { ...task, done: false, repeatStarts: false }])
  assert.deepEqual(result.find(item => item.week === accounted.week), accounted)
  assert.deepEqual(result.find(item => item.user === 'casey'), other)
})

test('removal stops future copies even when a later continuation was already saved', () => {
  const removed = entry('2026-12-07', [], { stoppedRepeatIds: [task.repeatId] })
  const future = entry('2026-12-14', [{ ...task, done: false }])
  const result = projectRecurringEntries(members, [first, removed, future], '2026-12-28')
  assert.equal(result.length, 3)
  assert.equal(result.find(item => item.week === future.week).commitments[0].recurring, false)
})

test('unchecking keeps that week’s task and allows an explicit restart later', () => {
  const stopped = entry('2026-12-07', [{ ...task, done: true, recurring: false }])
  const resumed = entry('2026-12-21', [{ ...task, done: true, repeatStarts: true }])
  const result = projectRecurringEntries(members, [first, stopped, resumed], '2026-12-28')
  assert.deepEqual(result.find(item => item.week === stopped.week), stopped)
  assert.ok(!result.some(item => item.week === '2026-12-14'))
  assert.equal(result.find(item => item.week === '2026-12-28').commitments[0].done, false)
})
