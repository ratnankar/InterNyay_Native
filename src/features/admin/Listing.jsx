import { useEffect, useMemo, useRef, useState } from 'react'
import { View } from 'react-native'
import { courtDistrictLabel, getCourtNames, hasNamedDistricts, useCourts } from '../../constants/courts'
import { useApp } from '../../context/AppContext'
import usePersistedState from '../../hooks/usePersistedState'
import useSessionState from '../../hooks/useSessionState'
import { UploadForm } from '../../platform/multipart'
import api from '../../services/api'
import { copyText } from '../../utils/clipboard'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDay } from '../../utils/dateUtils'
import { nameSearchMatches } from '../../utils/judgeMatch'
import { emailError, indianPhoneError } from '../../utils/validators'
import { Badge, Button, Card, Check, DateField, Divider, Empty, Input, Notice, Row, Section, Segmented, Select, Skeleton, Text } from '../../ui'
import JudgeCard from '../quick/JudgeCard'
import { JudgeGroups } from '../quick/JudgesList'
import { sortByPlace } from '../quick/judgeOrder'
import ChangeJudge from './ChangeJudge'
import { PhotoField, ProfilePick } from './JudgeBits'
import { Actions, Editor, Toolbar, useDraft, useRecords, useTask } from './kit'
import { CourtDistrict, CourtPlace, DistrictPdfs, firstDistrict } from './pickers'
import { StationNames } from './stations'
import { PeriodEditor } from './Successors'

const FIELDS = [
  ['designation', 'Designation'], ['courtCode', 'Court code'], ['vcMeetingId', 'VC meeting ID'], ['courtEmail', 'Court email ID', { keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false }],
  ['virtualCourtLink', 'Virtual court hearing link', { keyboardType: 'url', autoCapitalize: 'none', autoCorrect: false }], ['courtReaderName', 'Court reader name'], ['courtReaderPhone', 'Court reader mobile number', { keyboardType: 'phone-pad', maxLength: 16 }],
]
const PLACE = ['court', 'district', 'building', 'floor', 'courtRoomNo']
const placeOf = (r, court, district) => [r.court || court, (r.court ? r.district : district) !== (r.court || court) && (r.court ? r.district : district), r.building && `Building ${r.building}`, r.floor && `Floor ${r.floor}`].filter(Boolean).join(' › ')

function History({ row, onChanged }) {
  const [records, setRecords] = useState(row.courtNoHistory || [])
  const [open, setOpen] = useState(null)
  const [busy, run] = useTask()
  const current = records.find(r => r.current)
  const apply = next => { setOpen(null); if (Array.isArray(next)) setRecords(next); onChanged() }
  async function remove(r) {
    if (!(await confirmDialog(`Delete Court No. ${r.courtRoomNo} from the history?`))) return
    const next = await run(r.id, () => api.judgesList.removeCourtNo(row.id, r.id), { problem: 'Could not delete the court number period' })
    if (next) apply(next)
  }
  return (
    <Section icon="calendar" title="Court history" summary={current ? `Court No. ${current.courtRoomNo} now · ${records.length} in all` : `${records.length} recorded`}>
      {records.length === 0 && <Text variant="small">No court number recorded yet</Text>}
      {[...records].sort((a, b) => Number(!!b.current) - Number(!!a.current)).map(r => (
        <View key={r.id} style={{ gap: 5 }}>
          <Row wrap gap={8}><Text variant="strong">Court No. {r.courtRoomNo}</Text>{!!r.current && <Badge label="Current" color="#0F6E56" />}</Row>
          <Text variant="small">{placeOf(r, row.court, row.district)}</Text>
          <Text variant="small">{formatDay(r.fromDate)} – {r.current ? 'present' : formatDay(r.tillDate)}</Text>
          {!r.current && <Actions busy={busy} onEdit={() => setOpen({ period: { ...r, court: r.court || row.court, district: r.court ? r.district : row.district } })} onDelete={() => remove(r)} />}
          <Divider />
        </View>
      ))}
      <Button small icon="plus" title="Add earlier court number" onPress={() => setOpen({ defaults: { court: row.court, district: row.district } })} />
      <Text variant="small">To move the judge to a new court or court number, change the court fields above and set the date it takes effect; the old one then stays here as a past period.</Text>
      {open && <PeriodEditor {...open} judge={{ id: row.id, name: row.name }} onSaved={apply} onClose={() => setOpen(null)} />}
    </Section>
  )
}

function ListingEditor({ row, at, profiles, onSaved, onChanged, onClose }) {
  const { addToast } = useApp()
  useCourts()
  const first = at?.court || getCourtNames()[0] || ''
  const saved = useRef(row ? Object.fromEntries(PLACE.map(k => [k, row[k] || ''])) : null).current
  const { form: f, patch, dirty } = useDraft(() => ({
    ...Object.fromEntries(FIELDS.map(([k]) => [k, row?.[k] || ''])), jurisdiction: row?.jurisdiction || '', courtNoFrom: '',
    ...(saved || { court: first, district: at ? at.district : firstDistrict(first), building: at?.building || '', floor: at?.floor || '', courtRoomNo: at?.courtRoomNo || '' }),
    correction: false, mode: 'existing', picked: null, newName: '', newPhoto: '',
  }))
  const [errors, setErrors] = useState({})
  const [busy, run] = useTask()
  const change = p => { patch(p); setErrors({}) }
  const differs = !!saved && PLACE.some(k => f[k].trim() !== saved[k].trim())
  const onlyDistrict = !!saved && !saved.district && !!f.district && PLACE.every(k => k === 'district' || f[k].trim() === saved[k].trim())
  const moved = differs && !onlyDistrict
  async function save() {
    const found = {}
    if (!f.designation.trim()) found.designation = 'Designation is required'
    if (emailError(f.courtEmail)) found.courtEmail = 'Enter a valid email address'
    if (f.virtualCourtLink.trim() && !/^https?:\/\/\S+$/.test(f.virtualCourtLink.trim())) found.virtualCourtLink = 'Link must start with http:// or https://'
    const phone = indianPhoneError(f.courtReaderPhone)
    if (phone) found.courtReaderPhone = phone
    setErrors(found)
    const issue = Object.keys(found).length ? 'Fix the highlighted fields before saving' : row ? '' : !f.court ? 'Choose the court of this listing' : hasNamedDistricts(f.court) && !f.district ? 'Choose the district of this listing'
      : f.mode === 'existing' && !f.picked ? 'Choose the judge of this listing' : f.mode === 'new' && !f.newName.trim() ? 'Enter the name of the new judge' : ''
    if (issue) { addToast(issue, 'error'); return }
    const body = new UploadForm()
    ;[...PLACE, ...FIELDS.map(x => x[0]), 'jurisdiction'].forEach(k => body.append(k, f[k].trim()))
    if (moved && !f.correction && f.courtNoFrom) body.append('courtNoFrom', f.courtNoFrom)
    if (moved && f.correction) body.append('courtNoCorrection', 'true')
    if (!row && f.mode === 'existing') body.append('judgeId', f.picked.id)
    if (!row && f.mode === 'new') { body.append('newJudgeName', f.newName.trim()); if (f.newPhoto) body.append('newJudgePhoto', f.newPhoto) }
    if (await run('save', () => (row ? api.judgesList.update(row.id, body) : api.judgesList.create(body)), { done: 'Saved', problem: 'Save failed' })) onSaved()
  }
  return (
    <Editor title={row ? 'Edit listing' : 'Add listing'} tall dirty={dirty} busy={!!busy} onSave={save} onClose={onClose}>
      {row ? <Text><Text variant="strong">{row.vacant ? 'Vacant court' : row.name}</Text>. To put a different judge in this listing, close this and use {row.vacant ? 'Assign judge' : 'Change judge'}, so the history stays right.</Text> : (
        <>
          <Segmented value={f.mode} onChange={mode => change({ mode })} options={[{ value: 'existing', label: 'Existing judge' }, { value: 'new', label: 'New judge' }]} />
          {f.mode === 'existing' ? <ProfilePick judges={profiles} value={f.picked} onChange={picked => change({ picked })} /> : <><Input label="Name of the new judge" required value={f.newName} onChange={newName => change({ newName })} /><PhotoField value={f.newPhoto} name={f.newName} onChange={newPhoto => change({ newPhoto })} hint="The new judge is also added to the Judges section." /></>}
        </>
      )}
      <CourtDistrict court={f.court} district={f.district} allowNoDistrict={!!row} onChange={p => change({ ...p, building: '', floor: '', courtRoomNo: '' })} />
      <CourtPlace court={f.court} district={f.district} building={f.building} floor={f.floor} courtNo={f.courtRoomNo} onChange={change} />
      {!!moved && (
        <Card>
          <Check checked={f.correction} onChange={correction => change({ correction })} label="This is a correction (it was saved wrongly), do not keep the old one in the history" />
          {!f.correction && <DateField label="Court number effective from" value={f.courtNoFrom} onChange={courtNoFrom => change({ courtNoFrom })} hint="Leave empty to start today. The previous court number is closed the day before and stays in the history." />}
        </Card>
      )}
      {FIELDS.map(([key, label, props]) => <Input key={key} label={label} required={key === 'designation'} value={f[key]} onChange={v => change({ [key]: v })} error={errors[key]} hint={key === 'courtCode' ? "The eCourts portal value (like 1^4). The cause list relay uses it to pick this court on the portal; without it the court is guessed from the judge's name." : ''} {...props} />)}
      {!!f.virtualCourtLink.trim() && <Button small icon="copy" title="Copy hearing link" style={{ alignSelf: 'flex-start' }} onPress={async () => addToast(await copyText(f.virtualCourtLink.trim()) ? 'Link copied' : 'Could not copy the link')} />}
      <StationNames value={f.jurisdiction} onChange={jurisdiction => change({ jurisdiction })} hint="Pick a police district to add all its stations at once." />
      {row && <History row={row} onChanged={onChanged} />}
      <Text variant="small">Each district has its own Judges List PDF. Upload it under “Judges List PDFs” above the list.</Text>
    </Editor>
  )
}

export default function Listing({ request, onFinished, refreshKey }) {
  useCourts()
  const profiles = useRecords(() => api.judgeProfiles.list(), 'Could not load judges', [refreshKey])
  const data = useRecords(() => api.judgesList.list({ includeHistory: true }), 'Could not load listings', [refreshKey])
  const [court, setCourt] = usePersistedState('admin_listing_court', '')
  const [view, setView] = useSessionState('admin_listing_view', 'all')
  const [search, setSearch] = useSessionState('admin_listing_search', '')
  const [open, setOpen] = useState(null)
  const [busy, run] = useTask()
  const asked = useRef(null)
  const reload = () => { data.load(true); profiles.load(true) }
  const close = () => { setOpen(null); if (asked.current) { asked.current = null; onFinished() } }
  const done = () => { reload(); close() }
  useEffect(() => {
    if (!request || asked.current === request) return
    const row = request.id && data.rows.find(j => j.id === request.id)
    if (request.id && !row) return
    asked.current = request
    setOpen({ kind: 'edit', row, at: request.place })
  }, [request, data.rows])
  const q = search.trim().toLowerCase()
  const visible = useMemo(() => sortByPlace(data.rows.filter(j => (!court || j.court === court) && (view !== 'multi' || j.courtCount > 1) && (view !== 'vacant' || j.vacant)
    && (!q || [j.name, j.designation, j.courtRoomNo, ...(j.courtNoHistory || []).map(r => r.courtRoomNo), j.building, j.floor, j.court, j.district, j.jurisdiction, j.courtReaderName, j.courtCode].some(v => String(v || '').toLowerCase().includes(q)) || (!j.vacant && nameSearchMatches(search, j.name))))), [data.rows, court, view, q])
  const courts = useMemo(() => [...new Set(data.rows.map(j => j.court).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [data.rows])
  async function remove(j) {
    const where = `${courtDistrictLabel(j.court, j.district)}${j.courtRoomNo ? `, Court No. ${j.courtRoomNo}` : ''}`
    const message = j.vacant ? `Remove the vacant listing (${where})? Its court history is kept.` : `Remove the listing of "${j.name}" (${where})? Its court history is kept, and ${j.name} stays in the Judges list.`
    if (await confirmDialog(message) && await run(j.id, () => api.judgesList.remove(j.id), { done: 'Listing removed', problem: 'Remove failed' })) reload()
  }
  return (
    <>
      <DistrictPdfs section="JUDGES_LIST" />
      <Toolbar add="Add listing" onAdd={() => setOpen({ kind: 'edit' })} search={search} onSearch={setSearch} placeholder="Search name, court no., station…">
        <Row gap={8} style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}><Select compact clearable title="Court" value={court} onChange={setCourt} options={courts} placeholder="All courts" /></View>
          <View style={{ flex: 1 }}><Select compact title="Show" value={view} onChange={setView} options={[{ value: 'all', label: 'All listings' }, { value: 'multi', label: 'Holds more than one court' }, { value: 'vacant', label: 'Vacant courts' }]} /></View>
        </Row>
      </Toolbar>
      {data.loading && !data.rows.length ? <Skeleton count={3} height={150} /> : data.error && !data.rows.length ? <Notice tone="error" action="Try again" onAction={reload}>{data.error}</Notice>
        : visible.length === 0 ? <Empty icon="scale" title={view === 'multi' ? 'No judge holds more than one court' : view === 'vacant' ? 'No court is vacant' : 'No listings found'} /> : (
          <>
            <Text variant="small">{visible.length} listing{visible.length === 1 ? '' : 's'}</Text>
            <JudgeGroups judges={visible} courtLevel={!court} districtLevel searching={!!q} stateKey="admin_listing_closed" resetKey={`${search}|${court}|${view}`} renderCard={j => (
              <JudgeCard key={j.id} judge={j} tags={j.courtCount > 1 && <Badge label={`Holds ${j.courtCount} courts`} color="#2B6CB0" />} note={j.courtCount > 1 ? `Also sits in: ${(j.otherCourts || []).join('; ')}` : ''}
                actions={<Row wrap gap={8}><Button small icon="edit" title="Edit" onPress={() => setOpen({ kind: 'edit', row: j })} /><Button small title={j.vacant ? 'Assign judge' : 'Change judge'} onPress={() => setOpen({ kind: 'change', row: j })} /><Button small kind="danger" title="Remove" busy={busy === String(j.id)} onPress={() => remove(j)} /></Row>} />
            )} />
          </>
        )}
      {open?.kind === 'edit' && <ListingEditor key={open.row?.id || 'new'} row={open.row} at={open.at} profiles={profiles.rows} onSaved={done} onChanged={reload} onClose={close} />}
      {open?.kind === 'change' && <ChangeJudge listing={open.row} judges={profiles.rows} listings={data.rows} onDone={done} onClose={close} />}
    </>
  )
}
