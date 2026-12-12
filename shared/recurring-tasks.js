import { goalsForQuarter, quarterDates, quarterOf, shiftDay } from './quarter.js'

export function projectRecurringEntries(members, entries, throughWeek) {
  const entryKey = (user, week) => user + ':' + week
  const result = new Map(entries.map(entry => [entryKey(entry.user, entry.week), entry]))
  const byUser = new Map()
  for (const entry of entries) {
    if (!byUser.has(entry.user)) byUser.set(entry.user, new Map())
    byUser.get(entry.user).set(entry.week, entry)
  }

  for (const member of members) {
    const { user } = member
    const saved = byUser.get(user._id)
    if (!saved) continue
    const starts = new Map()
    for (const [week, entry] of saved) {
      if (week > throughWeek || !entry.commitments.some(task => task.repeatStarts)) continue
      const quarter = quarterOf(week)
      if (!starts.has(quarter) || week < starts.get(quarter)) starts.set(quarter, week)
    }

    for (const [quarter, firstWeek] of starts) {
      const goalIds = new Set(goalsForQuarter(member, quarter).map(goal => goal.id))
      const active = new Map()
      const { finalWeek } = quarterDates(quarter)
      for (let week = firstWeek; week <= finalWeek && week <= throughWeek; week = shiftDay(week, 7)) {
        const entry = saved.get(week)
        const scheduled = entry?.commitments ?? []
        const stopped = new Set(entry?.stoppedRepeatIds)
        const recorded = new Set(scheduled.map(task => task.repeatId))

        const carried = [...active.values()]
          .filter(task => !recorded.has(task.repeatId) && !stopped.has(task.repeatId))
          .map(task => ({ ...task, done: false, repeatStarts: false }))

        let adjusted = false
        const commitments = scheduled.map(task => {
          if (!task.repeatId) return task
          if (task.recurring && goalIds.has(task.goalId) && (task.repeatStarts || active.has(task.repeatId))) {
            active.set(task.repeatId, task)
            return task
          }
          active.delete(task.repeatId)
          if (!task.recurring) return task
          adjusted = true
          return { ...task, recurring: false, repeatStarts: false }
        })
        for (const id of stopped) active.delete(id)

        if (entry && (carried.length || adjusted)) {
          result.set(entryKey(user._id, week), { ...entry, commitments: [...commitments, ...carried] })
        } else if (!entry && carried.length) {
          result.set(entryKey(user._id, week), { user: user._id, week, commitments: carried, recurringOnly: true })
        }
      }
    }
  }
  return [...result.values()].sort((left, right) => right.week.localeCompare(left.week))
}
