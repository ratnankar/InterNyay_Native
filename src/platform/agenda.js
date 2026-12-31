import { courtDistrictLabel } from '../constants/courts'
import { isClosedCase } from '../constants/data'
import { formatDate } from '../utils/dateUtils'

const KEY = 'internyay_agenda'
const DAYS = 14

function dayAfter(n) {
  const d = new Date()
  return formatDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n))
}

export function agendaOf(cases) {
  const until = dayAfter(DAYS)
  return cases.filter(c => c.nextHearing && !isClosedCase(c) && c.nextHearing >= dayAfter(0) && c.nextHearing <= until)
    .map(c => ({ id: c.id, date: c.nextHearing, title: c.title || 'Case', place: [courtDistrictLabel(c.court, c.district), c.courtNo && `Court No. ${c.courtNo}`].filter(Boolean).join(', ') }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.place.localeCompare(b.place, undefined, { numeric: true }))
}

export function byDate(agenda) {
  const days = new Map()
  agenda.forEach(h => days.set(h.date, [...(days.get(h.date) || []), h]))
  return days
}

export function readAgenda() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') || [] } catch { return [] }
}

export const saveAgenda = agenda => localStorage.setItem(KEY, JSON.stringify(agenda))
export const dropAgenda = () => localStorage.removeItem(KEY)
