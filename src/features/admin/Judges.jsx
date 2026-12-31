import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { buildingWithFloor, courtDistrictLabel, useCourts } from '../../constants/courts'
import { useApp } from '../../context/AppContext'
import useSessionState from '../../hooks/useSessionState'
import { downloadFile, saveText } from '../../platform/files'
import api from '../../services/api'
import { sessionStore } from '../../utils/sessionStore'
import { naturalOrder } from '../../utils/text'
import { Button, Chips, Divider, Empty, Row, SearchBar, Section, Segmented, Select, SeeMore, Skeleton, Text } from '../../ui'
import { sortByPlace } from '../quick/judgeOrder'
import {  } from './courtTree'
import JudgeProfiles from './JudgeProfiles'
import { useRecords, useTask } from './kit'
import Listing from './Listing'
import { judgesWithGaps, LISTING_DETAILS, listingsWithGaps, roomsWithoutJudge } from './missingInfo'

const STAGES = [['court', 'court', 'All courts'], ['district', 'district', 'All districts'], ['building', 'building', 'All buildings'], ['courtRoomNo', 'courtNo', 'All court nos.']]
const ROOM = ['No listing', 'Listed as vacant', 'No court no. added']
const CHIPS = { rooms: ROOM, details: LISTING_DETAILS.map(d => d[1]), judges: ['Photo', 'Court listing'] }
const place = x => [x.courtRoomNo ? `Court No. ${x.courtRoomNo}` : 'No court no.', buildingWithFloor(x.building, x.floor)].filter(Boolean).join(' · ')
const under = (x, picked, depth = 4) => STAGES.slice(0, depth).every(([key], i) => !picked[i] || (x[key] || '') === picked[i])
const inPlace = (x, picked, depth) => (x.seats ? !picked.slice(0, depth).some(Boolean) || x.seats.some(s => under(s, picked, depth)) : under(x, picked, depth))
const cell = v => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`

function Missing({ onListing, onJudge, refreshKey }) {
  const { rows, loaded } = useCourts()
  const [busy, run] = useTask()
  const [view, setView] = useSessionState('admin_missing_view', 'rooms')
  const [picked, setPicked] = useSessionState('admin_missing_place', ['', '', '', ''])
  const [chosen, setChosen] = useSessionState('admin_missing_options', {})
  const [search, setSearch] = useSessionState('admin_missing_search', '')
  const [limit, setLimit] = useState(30)
  const { rows: found, loading } = useRecords(async () => [{ listings: await api.judgesList.list({ includeHistory: false }) || [], profiles: await api.judgeProfiles.list() || [] }], 'Could not load the Judges List', [refreshKey])
  const data = found[0]
  const q = search.trim().toLowerCase()
  const lists = useMemo(() => {
    if (!data || !loaded) return null
    const has = (...values) => !q || values.some(v => String(v || '').toLowerCase().includes(q))
    return {
      rooms: roomsWithoutJudge(rows, data.listings).filter(x => has(x.court, x.district, x.building, x.courtRoomNo)).map(x => ({ ...x, missing: [ROOM[x.empty ? 2 : x.listingId ? 1 : 0]] })),
      details: listingsWithGaps(data.listings).filter(x => has(x.name, x.court, x.district, x.building, x.courtRoomNo)),
      judges: judgesWithGaps(data.profiles).filter(p => has(p.name, ...(p.courts || []))),
    }
  }, [data, loaded, rows, q])
  if (!lists) return loading || !loaded ? <Skeleton count={4} /> : <Empty icon="scale" title="Could not load the Judges List" />
  const field = chosen[view] || ''
  const inView = lists[view].filter(x => inPlace(x, picked))
  const shown = inView.filter(x => !field || x.missing.includes(field))
  const items = view === 'judges' ? shown : sortByPlace(shown)
  const total = id => lists[id].filter(x => inPlace(x, picked)).length
  const pick = (i, value) => { setPicked(p => p.map((x, n) => (n < i ? x : n === i ? value : ''))); setLimit(30) }
  const optionsOf = i => {
    const table = rows.filter(r => under({ ...r, courtRoomNo: r.courtNo }, picked, i))
    const pool = lists[view].filter(x => !field || x.missing.includes(field))
    return [...new Set(table.map(r => r[STAGES[i][1]]).filter(Boolean))].sort(naturalOrder).map(value => ({ value, label: value, note: `${pool.filter(x => inPlace(x, [...picked.slice(0, i), value], i + 1)).length} found` }))
  }
  const download = () => run('csv', async () => {
    const at = x => [x.court, x.district, x.building, x.floor, x.courtRoomNo]
    const head = ['Court', 'District', 'Building', 'Floor', 'Court no.']
    const table = view === 'rooms' ? [[...head, 'Status'], ...items.map(x => [...at(x), x.missing[0]])] : view === 'details' ? [[...head, 'Judge', 'Missing'], ...items.map(x => [...at(x), x.name, x.missing.join('; ')])] : [['Judge', 'Courts', 'Missing'], ...items.map(p => [p.name, (p.courts || []).join('; '), p.missing.join('; ')])]
    const name = `missing-${view}.csv`
    await downloadFile(await saveText(`\ufeff${table.map(r => r.map(cell).join(',')).join('\r\n')}`, name, 'text/csv'), name)
  }, { problem: 'Could not save the file' })
  const line = (key, title, note, button, onPress) => <View key={key} style={{ gap: 10 }}><Row><View style={{ flex: 1 }}><Text variant="strong">{title}</Text><Text variant="small">{note}</Text></View><Button small title={button} onPress={onPress} /></Row><Divider /></View>
  const groups = new Map()
  if (view !== 'judges') items.forEach(x => { const title = courtDistrictLabel(x.court, x.district) || 'No court'; groups.set(title, [...(groups.get(title) || []), x]) })
  return (
    <>
      <Chips value={view} onChange={v => { setView(v); setLimit(30) }} options={[['rooms', 'Courts with no judge'], ['details', 'Missing details'], ['judges', 'Judges: photo or court']].map(([value, label]) => ({ value, label, count: total(value) }))} />
      <SearchBar value={search} onChange={setSearch} />
      {[[0, 1], [2, 3]].map(pair => <Row key={pair[0]} gap={8}>{pair.map(i => <View key={i} style={{ flex: 1 }}><Select compact clearable title={STAGES[i][2]} placeholder={STAGES[i][2]} value={picked[i]} onChange={v => pick(i, v)} options={optionsOf(i)} /></View>)}</Row>)}
      <Chips value={field} onChange={label => setChosen(all => ({ ...all, [view]: label }))} options={['', ...CHIPS[view]].map(label => ({ value: label, label: label || 'All', count: label ? inView.filter(x => x.missing.includes(label)).length : inView.length }))} />
      <Row><Text variant="small" style={{ flex: 1 }}>{items.length} found</Text><Button small icon="download" title="Download CSV" busy={busy === 'csv'} disabled={!items.length} onPress={download} /></Row>
      {items.length === 0 && <Empty icon="check" title="Nothing is missing here" />}
      {[...groups].map(([title, list]) => (
        <Section key={`${view}|${title}`} icon="court" title={title} summary={`${list.length} found`} defaultOpen={groups.size === 1}>
          {list.map((x, i) => (view === 'rooms' ? line(i, x.empty ? 'No court no. added' : place(x), x.listingId ? 'Listed as vacant' : 'No listing', x.listingId ? 'Open' : 'Add judge', () => onListing(x.listingId ? { id: x.listingId } : { place: x }))
            : line(x.id, x.name, `${place(x)}\nMissing: ${x.missing.join(', ')}`, 'Fill', () => onListing({ id: x.id }))))}
        </Section>
      ))}
      {view === 'judges' && <>{items.slice(0, limit).map(p => line(p.id, p.name, `Missing: ${p.missing.join(', ')}`, 'Open', () => onJudge(p.name)))}<SeeMore remaining={Math.max(0, items.length - limit)} onPress={() => setLimit(n => n + 30)} /></>}
    </>
  )
}

export default function Judges({ refreshKey }) {
  const { currentUser } = useApp()
  const [section, setSection] = useSessionState('admin_judges_section', 'listing')
  const [request, setRequest] = useState(null)
  return (
    <>
      <Segmented value={section} onChange={s => { setRequest(null); setSection(s) }} options={[{ value: 'listing', label: 'Listing' }, { value: 'judges', label: 'Judges' }, { value: 'missing', label: 'Missing info' }]} />
      {section === 'listing' && <Listing refreshKey={refreshKey} request={request} onFinished={() => { setRequest(null); setSection('missing') }} />}
      {section === 'judges' && <JudgeProfiles refreshKey={refreshKey} />}
      {section === 'missing' && <Missing refreshKey={refreshKey} onListing={r => { setRequest(r); setSection('listing') }} onJudge={name => { sessionStore.set(`${currentUser?.id ?? 'guest'}:admin_profiles_search`, name); setSection('judges') }} />}
    </>
  )
}
