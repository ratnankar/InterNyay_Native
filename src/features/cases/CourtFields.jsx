import { useEffect, useMemo, useState } from 'react'
import { buildingWithFloor, caseRoom, getCourtNosByBuilding, getDistricts, hasNamedDistricts, isHighCourt, useCourts, useDefaultCourt, courtsInState, firstCourtIn, highCourtsIn, stateOf } from '../../constants/courts'
import api from '../../services/api'
import { judgesForRoom } from '../../utils/courtMatch'
import { Select, Text } from '../../ui'

const SEP = '\u0001'
const roomKey = (building, floor, no) => [building || '', floor || '', no || ''].join(SEP)

function useCourtOptions(state) {
  const { courtNames, highCourts } = useCourts()
  return useMemo(() => [
    ...courtsInState(courtNames, state).map(v => ({ value: v, label: v, group: 'District Courts' })),
    ...highCourtsIn(state).map(v => ({ value: v, label: v, group: 'High Courts' })),
  ], [courtNames, highCourts, state])
}

function useRooms(form, patch, fillRoom, onAuto) {
  const { rows } = useCourts()
  const [numbers, setNumbers] = useState([])
  const [loading, setLoading] = useState(false)
  const { court, district, courtNo, building, floor } = form
  useEffect(() => {
    if (!court || (hasNamedDistricts(court) && !district)) { setNumbers([]); setLoading(false); return undefined }
    let live = true
    setLoading(true)
    api.judgesList.courtNumbers({ court, district }).then(r => { if (live) setNumbers(Array.isArray(r) ? r : []) }).catch(() => { if (live) setNumbers([]) }).finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [court, district])
  const groups = useMemo(() => {
    const list = getCourtNosByBuilding(court, district).map(g => ({ ...g, rooms: [...g.rooms] }))
    const no = String(courtNo || '').trim()
    if (!no) return list
    const room = caseRoom({ court, district, courtNo: no, building, floor })
    if (list.some(g => g.building === room.building && g.rooms.some(r => r.courtNo === no && r.floor === room.floor))) return list
    let g = list.find(x => x.building === room.building)
    if (!g) { g = { building: room.building, rooms: [] }; list.push(g) }
    g.rooms.push({ courtNo: no, floor: room.floor })
    return list
  }, [rows, numbers, court, district, courtNo, building, floor])
  useEffect(() => {
    const no = String(courtNo || '').trim()
    if (!fillRoom || !no || !court || (building && floor)) return
    const room = caseRoom({ court, district, courtNo: no, building, floor })
    if (room.building && (room.building !== building || room.floor !== floor)) {
      onAuto?.()
      patch({ building: room.building, floor: room.floor })
    }
  }, [rows, court, district, courtNo, building, floor])
  const options = useMemo(() => groups.flatMap(g => [...new Set(g.rooms.map(r => r.floor))].flatMap(fl => g.rooms.filter(r => r.floor === fl).map(r => {
    const names = [...new Set(judgesForRoom(numbers, { courtNo: r.courtNo, building: g.building, floor: r.floor }).map(j => (j.judgeName || '').trim()).filter(Boolean))]
    return { value: roomKey(g.building, r.floor, r.courtNo), label: `Court No. ${r.courtNo}`, note: names.join(' / '), group: g.building ? buildingWithFloor(g.building, fl) : null }
  }))), [groups, numbers])
  return { options, loading }
}

export default function CourtFields({ form, patch, fillRoom = false, onAuto }) {
  const { states } = useCourts()
  const state = stateOf(form.court)
  const options = useCourtOptions(state)
  const preferred = useDefaultCourt()
  const rooms = useRooms(form, patch, fillRoom, onAuto)
  const named = hasNamedDistricts(form.court)
  const room = form.courtNo ? roomKey(form.building, form.floor, form.courtNo) : ''
  const known = rooms.options.some(o => o.value === room)
  const changeCourt = court => patch({ court, district: preferred.districtOf(court) || getDistricts(court)[0] || '', courtNo: '', building: '', floor: '' })
  const changeState = next => {
    const court = firstCourtIn(next, preferred.courts)
    if (court) changeCourt(court)
  }
  return (
    <>
      {states.length > 1 && <Select label="State" value={state} placeholder="Select State" options={states} onChange={changeState} />}
      <Select label="Court" required value={form.court} placeholder="Select Court" options={options} onChange={changeCourt} />
      {named ? <Select label="District" required value={form.district} options={getDistricts(form.court)} onChange={district => patch({ district, courtNo: '', building: '', floor: '' })} />
        : !!form.court && <Text variant="small">{isHighCourt(form.court) ? 'District: not applicable for a High Court.' : `No district — filed at ${form.court}.`}</Text>}
      <Select label="Court No. / Judge" disabled={!form.court} searchable clearable value={room} options={!room || known ? rooms.options : [{ value: room, label: `Court No. ${form.courtNo}` }, ...rooms.options]}
        placeholder={!form.court ? 'Select a court first' : rooms.loading ? 'Loading court nos. and judges…' : 'Select Court No. / Judge'}
        onChange={v => { const [building = '', floor = '', courtNo = ''] = String(v).split(SEP); patch({ courtNo, building, floor }) }} />
    </>
  )
}
