import React, { useState } from 'react'
import { shiftDay } from '../../shared/quarter.js'

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const shortDate = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('en', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

export const monthNames = Array.from({ length: 12 }, (_, index) =>
  new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, index, 1))))

function completion(tasks) {
  const total = tasks.length
  const done = tasks.filter(task => task.done).length
  if (!total) return { done, total, tone: 'neutral', percent: null }
  const tone = done === total ? 'green' : done * 100 >= total * 70 ? 'yellow' : 'red'
  return { done, total, tone, percent: Math.floor(100 * done / total) }
}

function calendarWeeks(month, entries) {
  const first = month + '-01'
  const next = new Date(first + 'T00:00:00Z')
  next.setUTCMonth(next.getUTCMonth() + 1)
  const end = next.toISOString().slice(0, 10)
  const monday = shiftDay(first, -((new Date(first).getUTCDay() + 6) % 7))
  const byWeek = new Map(entries.map(entry => [entry.week, entry.commitments]))
  const weeks = []
  for (let week = monday; week < end; week = shiftDay(week, 7)) {
    const tasks = byWeek.get(week) ?? []
    weeks.push({ week, end: shiftDay(week, 6), tasks, ...completion(tasks) })
  }
  return weeks
}

export function YearCalendar({ month, entries, today }) {
  const weeks = calendarWeeks(month, entries)
  const [selected, setSelected] = useState(() => (
    weeks.find(row => row.week <= today && today <= row.end) ?? weeks.find(row => row.total) ?? weeks[0]
  ).week)
  const selectedWeek = weeks.find(row => row.week === selected)
  const totals = completion(weeks.filter(row => row.end.startsWith(month)).flatMap(row => row.tasks))
  return <>
    <div className="year-month-totals">
      <strong>{totals.done} / {totals.total} tasks completed</strong>
      <span className="muted">Month totals count weeks by their Sunday date.</span>
    </div>
    <table className="week-calendar" aria-label="Weekly task completion calendar">
      <thead><tr>{days.map(day => <th key={day} scope="col">{day}</th>)}<th scope="col">Tasks</th></tr></thead>
      <tbody>{weeks.map(row => <tr key={row.week} className={'week-' + row.tone}>
        {days.map((day, index) => {
          const date = shiftDay(row.week, index)
          const isToday = date === today
          return <td key={day} className={date.startsWith(month) ? undefined : 'other-month'}>
            <time dateTime={date} aria-current={isToday ? 'date' : undefined}
              aria-label={(isToday ? 'Today, ' : '') + fullDate.format(new Date(date))}>
              <span className="calendar-day-number">{Number(date.slice(8))}</span>
              {isToday && <span className="calendar-today-label" aria-hidden="true">Today</span>}
            </time>
          </td>
        })}
        <td><button type="button" aria-pressed={selected === row.week} onClick={() => setSelected(row.week)}
          aria-label={'Week of ' + fullDate.format(new Date(row.week)) + ': ' +
            (row.total ? row.done + ' of ' + row.total + ' tasks completed' : 'no tasks logged')}>
          {row.percent === null ? '—' : row.percent + '%'}
        </button></td>
      </tr>)}</tbody>
    </table>
    <ul className="calendar-legend" aria-label="Completion colors">
      <li className="week-green">100%</li><li className="week-yellow">70–99%</li>
      <li className="week-red">Below 70%</li><li className="week-neutral">No tasks logged</li>
    </ul>
    <section className="calendar-week-detail">
      <h3>{shortDate.format(new Date(selectedWeek.week))} – {shortDate.format(new Date(selectedWeek.end))}</h3>
      {selectedWeek.tasks.length === 0 ? <p className="muted">No tasks logged for this week.</p>
        : <ul className="commitments">{selectedWeek.tasks.map((task, index) => <li key={index}>
          <span className={task.done ? 'task-status done' : 'task-status open'}>{task.done ? 'Done' : 'Open'}</span>
          <span>{task.text}</span>
        </li>)}</ul>}
    </section>
  </>
}
