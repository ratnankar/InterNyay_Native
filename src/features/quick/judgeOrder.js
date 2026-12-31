import { floorRank, getCourtNames, getDistricts } from '../../constants/courts'
import { naturalOrder } from '../../utils/text'

const rank = (list, value) => { const i = list.indexOf(value); return i < 0 ? 9999 : i }

export const courtKey = j => j.court || ''
export const districtKey = j => `${courtKey(j)}|${j.district || ''}`
export const placeKey = j => `${districtKey(j)}|${(j.building || '').trim()}`

export function sortByPlace(list) {
  const courts = getCourtNames()
  return [...list].sort((a, b) => {
    const x = (a.building || '').trim()
    const y = (b.building || '').trim()
    return rank(courts, a.court) - rank(courts, b.court) || naturalOrder(a.court || '', b.court || '')
      || rank(getDistricts(a.court), a.district) - rank(getDistricts(b.court), b.district) || naturalOrder(a.district || '', b.district || '')
      || (!x !== !y ? (x ? -1 : 1) : 0) || naturalOrder(x, y) || floorRank(a.floor) - floorRank(b.floor)
      || naturalOrder(a.courtRoomNo || '~', b.courtRoomNo || '~') || naturalOrder(a.name || '', b.name || '')
  })
}
