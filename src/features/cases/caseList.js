import { caseCourtLabel } from '../../constants/courts'
import { caseClientNames } from '../../utils/caseClients'
import { formatDate } from '../../utils/dateUtils'

export const STATUSES = ['All', 'Pending', 'On Hold', 'Decided', 'Withdrawn']
export const SORTS = [['courtNo', 'Case No.'], ['fileNo', 'File No.'], ['hearing', 'Next Hearing'], ['updated', 'Recently Updated'], ['newest', 'Newest First'], ['oldest', 'Oldest First']]
export const VIEWS = [['cards', 'Cards', 'grid'], ['compact', 'Compact', 'grid-small'], ['list', 'List', 'list']]
export const PRESETS = [['today', 'Today'], ['week', 'This Week'], ['next7', 'Next 7 Days']]

export function presetRange(key) {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  if (key === 'week') {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
    end.setTime(start.getTime())
    end.setDate(start.getDate() + 6)
  } else if (key === 'next7') end.setDate(start.getDate() + 6)
  return [formatDate(start), formatDate(end)]
}

const blankLast = compare => (x, y) => (!x && !y ? 0 : !x ? 1 : !y ? -1 : compare(x, y))
const text = blankLast((x, y) => x.localeCompare(y))
const natural = blankLast((x, y) => x.localeCompare(y, undefined, { numeric: true, sensitivity: 'base' }))
const filed = c => c.filingDate || String(c.createdAt || '').slice(0, 10) || ''
const hearing = (a, b) => text(a.nextHearing, b.nextHearing)

const COMPARE = {
  courtNo: (a, b) => natural(String(a.courtNo || '').trim(), String(b.courtNo || '').trim()),
  fileNo: (a, b) => natural(String(a.fileNo || '').trim(), String(b.fileNo || '').trim()),
  updated: (a, b) => blankLast((x, y) => y.localeCompare(x))(String(a.updatedAt || ''), String(b.updatedAt || '')),
  newest: (a, b) => blankLast((x, y) => y.localeCompare(x))(filed(a), filed(b)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
  oldest: (a, b) => text(filed(a), filed(b)) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')),
}

export const sortCases = (list, by) => [...list].sort((a, b) => (COMPARE[by]?.(a, b) || 0) || hearing(a, b))

export function matchesCase(c, q, clients) {
  return [c.title, c.caseNo, c.fileNo, c.cnrNo, c.opposingParty, c.judgeName, c.chequeNo, caseCourtLabel(c), ...caseClientNames(c, clients), ...(c.nonClients || []).map(n => n.name)]
    .some(v => String(v || '').toLowerCase().includes(q))
}
