import { pad2 } from '../../utils/text'

export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6]
export const INTERVALS = [5, 10, 15, 20, 30]
export const hourLabel = h => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`

const DAY_NAMES = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
const clock = (h, m) => `${h % 12 === 0 ? 12 : h % 12}:${pad2(m)} ${h < 12 ? 'AM' : 'PM'}`

function dayIndex(token) {
  const named = DAY_NAMES.indexOf(token)
  if (named >= 0) return named
  if (!/^[0-7]$/.test(token)) return null
  return (Number(token) + 6) % 7
}

function parseDays(field) {
  if (field === '*' || field === '?') return ALL_DAYS
  const days = new Set()
  for (const part of field.toUpperCase().split(',')) {
    const m = /^([A-Z0-9]+)(?:-([A-Z0-9]+))?$/.exec(part)
    if (!m) return null
    const from = dayIndex(m[1])
    const to = m[2] ? dayIndex(m[2]) : from
    if (from == null || to == null || from > to) return null
    for (let i = from; i <= to; i++) days.add(i)
  }
  return [...days].sort((a, b) => a - b)
}

export function parseCron(cron) {
  const base = { hour: 9, minute: 0, from: 0, to: 23, every: 15, days: ALL_DAYS, custom: cron || '' }
  const custom = { ...base, mode: 'CUSTOM' }
  const p = String(cron || '').trim().split(/\s+/)
  if (p.length !== 6 || p[0] !== '0' || p[3] !== '*' || p[4] !== '*') return custom
  const days = parseDays(p[5])
  if (!days?.length) return custom
  const single = /^\d+$/.test(p[2]) && Number(p[2]) <= 23 ? Number(p[2]) : null
  let from = single ?? 0
  let to = single ?? 23
  if (single == null && p[2] !== '*') {
    const r = /^(\d+)-(\d+)$/.exec(p[2])
    if (!r || Number(r[1]) > Number(r[2]) || Number(r[2]) > 23) return custom
    from = Number(r[1])
    to = Number(r[2])
  }
  if (/^\d+$/.test(p[1]) && Number(p[1]) <= 59) return single != null ? { ...base, mode: 'DAILY', hour: single, minute: Number(p[1]), days } : { ...base, mode: 'WINDOW', minute: Number(p[1]), from, to, days }
  const step = /^\*\/(\d+)$/.exec(p[1])
  return step && INTERVALS.includes(Number(step[1])) ? { ...base, mode: 'INTERVAL', every: Number(step[1]), from, to, days } : custom
}

export function buildCron(f) {
  if (f.mode === 'CUSTOM') return f.custom.trim().replace(/\s+/g, ' ')
  const days = f.days.length === 7 ? '*' : [...f.days].sort((a, b) => a - b).map(d => DAY_NAMES[d]).join(',')
  const hours = f.mode === 'DAILY' ? f.hour : f.from === 0 && f.to === 23 ? '*' : `${f.from}-${f.to}`
  return `0 ${f.mode === 'INTERVAL' ? `*/${f.every}` : f.minute} ${hours} * * ${days}`
}

function daysText(days) {
  if (days.length === 7) return 'every day'
  const sorted = [...days].sort((a, b) => a - b)
  if (sorted.length === 6 && sorted.every((d, i) => d === i)) return 'Monday to Saturday'
  return sorted.length === 1 && sorted[0] === 6 ? 'Sunday' : sorted.map(d => DAY_SHORT[d]).join(', ')
}

export function describe(f) {
  if (f.mode === 'CUSTOM') return 'Custom time'
  const allDay = f.from === 0 && f.to === 23
  const when = f.mode === 'DAILY' ? `At ${clock(f.hour, f.minute)}`
    : f.mode === 'INTERVAL' ? `Every ${f.every} minutes${allDay ? '' : ` from ${clock(f.from, 0)} to ${clock(f.to, 60 - f.every)}`}`
      : allDay ? `Every hour, at ${pad2(f.minute)} minutes past` : `Every hour from ${clock(f.from, f.minute)} to ${clock(f.to, f.minute)}`
  return `${when}, ${daysText(f.days)}`
}

export function timeProblem(f) {
  if (f.mode === 'CUSTOM') return f.custom.trim() ? '' : 'Enter the time'
  if (!f.days.length) return 'Pick at least one day of the week'
  if (f.mode !== 'DAILY' && f.from > f.to) return 'The first hour must not be after the last hour'
  return f.mode !== 'INTERVAL' && (!Number.isInteger(f.minute) || f.minute < 0 || f.minute > 59) ? 'Minutes must be between 0 and 59' : ''
}
