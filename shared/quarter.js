const DAY = 86_400_000

export function localDay(now = new Date()) {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10)
}

export function shiftDay(day, days) {
  return new Date(Date.parse(day + 'T00:00:00Z') + days * DAY).toISOString().slice(0, 10)
}

export function quarterOf(day) {
  const number = Math.ceil(Number(day.slice(5, 7)) / 3)
  return day.slice(0, 4) + '-Q' + number
}

export function quarterDates(key) {
  if (typeof key !== 'string' || !/^[1-9]\d{3}-Q[1-4]$/.test(key)) return null
  const year = Number(key.slice(0, 4))
  const number = Number(key.at(-1))
  const start = new Date(Date.UTC(year, (number - 1) * 3, 1)).toISOString().slice(0, 10)
  const end = new Date(Date.UTC(year, number * 3, 0)).toISOString().slice(0, 10)
  const finalWeek = shiftDay(end, -(new Date(end).getUTCDay() + 6) % 7)
  return { year, number, start, end, finalWeek }
}

export function daysBetween(start, end) {
  return (Date.parse(end) - Date.parse(start)) / DAY
}

export function goalsForQuarter(member, quarter) {
  return member.quarterGoals?.[quarter] ?? []
}
