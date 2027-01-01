import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { buildingWithFloor, getCourtNames, getDistricts, useCourts, courtOptionsByState } from '../../constants/courts'
import useSessionState from '../../hooks/useSessionState'
import useSeeMore from '../../hooks/useSeeMore'
import api from '../../services/api'
import { formatDay } from '../../utils/dateUtils'
import { Badge, Button, Card, Columns, Divider, Empty, Notice, Row, SeeMore, Select, Sheet, Skeleton, Text } from '../../ui'
import { useLoader } from './shared'

const NONE = '__none'
const EMPTY = { court: '', district: '', building: '', floor: '', courtNo: '' }
const byNumber = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true })
const inOrder = order => (a, b) => { const x = order.indexOf(a); const y = order.indexOf(b); return x !== -1 || y !== -1 ? (x === -1 ? 99 : x) - (y === -1 ? 99 : y) : a.localeCompare(b) }
const uniq = list => [...new Set(list.filter(Boolean))]
const same = (value, picked) => !picked || (value || '') === (picked === NONE ? '' : picked)

function buildNodes(entries) {
  const nodes = new Map()
  entries.forEach(e => {
    const node = { court: e.court || 'Other', district: e.district || 'Other', building: e.building || '', floor: e.floor || '', no: e.courtRoomNo }
    const key = [node.court, node.district, node.building, node.floor, node.no].join('|')
    if (!nodes.has(key)) nodes.set(key, { ...node, key, rows: [] })
    nodes.get(key).rows.push(e)
  })
  const courts = inOrder(getCourtNames())
  return [...nodes.values()].sort((a, b) => courts(a.court, b.court) || inOrder(getDistricts(a.court))(a.district, b.district) || byNumber(a.building, b.building) || byNumber(a.floor, b.floor) || byNumber(a.no, b.no))
}

const placeOf = n => [n.court, n.district !== n.court && n.district, n.building && `Building ${buildingWithFloor(n.building, n.floor)}`].filter(Boolean).join(' › ')

export default function Successor({ onAdd, onEdit, onDelete, version = 0 }) {
  useCourts()
  const { data: entries, loading, error, load } = useLoader(() => api.judgesList.courtNoLog({}), [version], true, "We couldn't load the successor courts. Please try again.")
  const [pick, setPick] = useSessionState('qa_successor_pick', EMPTY)
  const [openKey, setOpenKey] = useState('')
  const choose = patch => setPick(p => ({ ...p, ...patch }))
  const inCourt = entries.filter(e => !pick.court || e.court === pick.court)
  const inDistrict = inCourt.filter(e => !pick.district || e.district === pick.district)
  const inBuilding = inDistrict.filter(e => same(e.building, pick.building))
  const inFloor = inBuilding.filter(e => same(e.floor, pick.floor))
  const found = inFloor.filter(e => !pick.courtNo || e.courtRoomNo === pick.courtNo)
  const nodes = useMemo(() => buildNodes(found), [entries, pick])
  const { visible, remaining, showMore } = useSeeMore(nodes, JSON.stringify(pick), 24)
  const all = (label, list, none) => [{ value: '', label }, ...list.map(v => ({ value: v, label: v })), ...(none ? [{ value: NONE, label: none }] : [])]
  const courts = uniq(entries.map(e => e.court)).sort(inOrder(getCourtNames()))
  const districts = pick.court ? uniq(inCourt.map(e => e.district)).sort(inOrder(getDistricts(pick.court))) : []
  const buildings = pick.court ? uniq(inDistrict.map(e => e.building)).sort(byNumber) : []
  const floors = pick.building ? uniq(inBuilding.map(e => e.floor)).sort(byNumber) : []
  const numbers = pick.building ? uniq(inFloor.map(e => e.courtRoomNo)).sort(byNumber) : []
  const searching = Object.values(pick).some(Boolean)
  const node = openKey && buildNodes(entries).find(n => n.key === openKey)
  const start = n => (n ? { court: n.court, district: n.district, building: n.building, floor: n.floor, courtRoomNo: n.no } : { court: pick.court, district: pick.district, building: pick.building === NONE ? '' : pick.building, floor: pick.floor === NONE ? '' : pick.floor, courtRoomNo: pick.courtNo })
  let place = ''
  return (
    <>
      <Card>
        <Text variant="heading">Find a court number</Text>
        <Select title="Court" value={pick.court} options={[...all('All courts', []), ...courtOptionsByState(courts)]} onChange={court => setPick({ ...EMPTY, court })} placeholder="All courts" />
        {districts.length > 0 && <Select title="District" value={pick.district} options={all('All districts', districts)} onChange={district => choose({ district, building: '', floor: '', courtNo: '' })} placeholder="All districts" />}
        {!!pick.court && <Select title="Building" value={pick.building} options={all('All buildings', buildings, inDistrict.some(e => !e.building) && 'No building')} onChange={building => choose({ building, floor: '', courtNo: '' })} placeholder="All buildings" />}
        {floors.length > 0 && <Select title="Floor" value={pick.floor} options={all('All floors', floors, inBuilding.some(e => !e.floor) && 'No floor')} onChange={floor => choose({ floor, courtNo: '' })} placeholder="All floors" />}
        {numbers.length > 0 && <Select title="Court no." value={pick.courtNo} options={all('All court numbers', numbers)} onChange={courtNo => choose({ courtNo })} placeholder="All court numbers" />}
        <Row wrap gap={8}>{searching && <Button small title="Start Over" onPress={() => setPick(EMPTY)} />}{onAdd && <Button small kind="gold" icon="plus" title="Add court number period" onPress={() => onAdd(start())} />}</Row>
      </Card>
      {!loading && !error && searching && <Text variant="small">{nodes.length} court {nodes.length === 1 ? 'number' : 'numbers'} found</Text>}
      {loading ? <Skeleton count={5} /> : error ? <Notice tone="error" action="Try again" onAction={() => load()}>{error}</Notice> : nodes.length === 0 && <Empty icon="bank" title={searching ? 'No courts found.' : 'No court history recorded yet.'} />}
      {visible.reduce((groups, n) => {
        if (placeOf(n) !== place) { place = placeOf(n); groups.push({ place, items: [] }) }
        groups[groups.length - 1].items.push(n)
        return groups
      }, []).map(g => (
        <View key={g.place} style={{ gap: 10 }}>
          <Text variant="heading">{g.place}</Text>
          <Columns>{g.items.map(n => { const now = n.rows.find(r => r.current); return <Card key={n.key} onPress={() => setOpenKey(n.key)} label={`Court No. ${n.no}`}><Text variant="subheading">Court No. {n.no}</Text><Text variant="small">{now ? now.judgeName : 'No current judge'}</Text></Card> })}</Columns>
        </View>
      ))}
      <SeeMore remaining={remaining} onPress={showMore} />
      {!!node && (
        <Sheet title={`Court No. ${node.no} — history`} subtitle={placeOf(node)} onClose={() => setOpenKey('')}>
          {onAdd && <Button small kind="gold" icon="plus" title="Add period" onPress={() => onAdd(start(node))} />}
          {node.rows.map((r, i) => (
            <View key={`${r.id ?? r.judgeId}-${r.fromDate}-${i}`} style={{ gap: 5 }}>
              <Row wrap gap={8}><Text variant="subheading">{r.judgeName}</Text>{!!r.current && <Badge label="Current" color="#0F6E56" />}</Row>
              {!!r.designation && <Text variant="small">{r.designation}</Text>}
              <Text>{formatDay(r.fromDate)} – {r.tillDate ? formatDay(r.tillDate) : 'Present'}</Text>
              {onEdit && <Row gap={8}><Button small icon="edit" title="Edit" onPress={() => onEdit(r)} /><Button small kind="danger" icon="trash" title="Delete" onPress={() => onDelete(r)} /></Row>}
              <Divider />
            </View>
          ))}
        </Sheet>
      )}
    </>
  )
}
