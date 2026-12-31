import { floorRank } from '../../constants/courts'
import { naturalOrder } from '../../utils/text'

const byFloor = (a, b) => floorRank(a) - floorRank(b) || naturalOrder(a, b)
const uniq = list => [...new Set(list.filter(Boolean))]
const lower = v => String(v || '').toLowerCase()

export const buildingsAt = (rows, court, district) => uniq(rows.filter(r => r.court === court && (r.district || '') === district).map(r => r.building))
export const floorsAt = (rows, court, district, building) => uniq(rows.filter(r => r.court === court && (r.district || '') === district && lower(r.building) === lower(building)).map(r => r.floor)).sort(byFloor)
export const matching = (list, typed) => list.find(x => lower(x) === lower(typed.trim())) || typed.trim()

export function buildTree(rows) {
  const courts = new Map()
  rows.forEach(r => {
    if (!courts.has(r.court)) courts.set(r.court, { court: r.court, id: r.id, high: false, board: false, districts: new Map() })
    const c = courts.get(r.court)
    c.high ||= !!r.highCourt
    c.board ||= !!r.juvenileJusticeBoard
    const key = r.district || ''
    if (!c.districts.has(key)) c.districts.set(key, { district: key, id: r.id, groups: new Map(), count: 0 })
    const d = c.districts.get(key)
    const place = `${r.building || ''}|${r.floor || ''}`
    if (!d.groups.has(place)) d.groups.set(place, { building: r.building || '', floor: r.floor || '', empty: [], numbers: [] })
    const g = d.groups.get(place)
    if (r.courtNo) { g.numbers.push(r); d.count += 1 } else g.empty.push(r.id)
  })
  return [...courts.values()].map(c => {
    const districts = [...c.districts.values()]
      .filter(d => c.high || d.district || d.count || [...d.groups.values()].some(g => g.building || g.floor))
      .sort((a, b) => (a.district === '') - (b.district === ''))
      .map(d => {
        const buildings = new Map()
        d.groups.forEach(g => { if (!buildings.has(g.building)) buildings.set(g.building, []); if (g.building || g.floor || g.numbers.length) buildings.get(g.building).push(g) })
        return { ...d, buildings: [...buildings].filter(([, groups]) => groups.length).map(([building, groups]) => ({ building, groups: groups.sort((a, b) => (a.floor ? 1 : 0) - (b.floor ? 1 : 0) || byFloor(a.floor, b.floor)) })).sort((a, b) => (a.building ? 1 : 0) - (b.building ? 1 : 0)) }
      })
    return { ...c, districts, count: districts.reduce((n, d) => n + d.count, 0) }
  })
}
