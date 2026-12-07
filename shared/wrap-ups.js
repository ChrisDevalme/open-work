import { quarterDates } from './quarter.js'

export function wrapUpPeriod(key) {
  const quarter = quarterDates(key)
  if (quarter) return { ...quarter, opens: quarter.finalWeek }
  if (!/^[1-9]\d{3}$/.test(key)) return null
  return { start: key + '-01-01', end: key + '-12-31', opens: key + '-12-01', annual: true }
}

export function wrapUpIsOpen(period, day) {
  return day >= period.opens && (!period.annual || day <= period.end)
}
