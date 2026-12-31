import { useState } from 'react'
import { useCourts } from '../../constants/courts'
import usePoliceDirectory, { setPoliceDirectory } from '../../hooks/usePoliceDirectory'
import usePersistedState from '../../hooks/usePersistedState'
import useSessionState from '../../hooks/useSessionState'
import api from '../../services/api'
import { confirmDialog } from '../../utils/confirmDialog'
import { plural } from '../../utils/text'
import { Button, Card, Chips, Input, Notice, Select, Skeleton, Text } from '../../ui'
import { Actions, Editor, Record, Records, Toolbar, useDraft, useTask } from './kit'

const VIEWS = [['stations', 'Police stations'], ['subs', 'Sub-divisions'], ['districts', 'Districts'], ['notes', 'CAW HQ & notes']].map(([value, label]) => ({ value, label }))
const CONTACT = [['phone', 'Phone', { keyboardType: 'phone-pad' }], ['email', 'E-mail', { keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false }], ['address', 'Address', { multiline: true, rows: 2 }]]
const text = v => (v == null ? '' : String(v))
const trimmed = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]))
const office = (o, post = '') => ({ post: text(o?.post) || post, address: text(o?.address), email: text(o?.email), phone: text(o?.phone) })

function useSave(onDone) {
  const [busy, run] = useTask()
  return [!!busy, async (work, done) => { if (await run('save', async () => setPoliceDirectory(await work()), { done, problem: 'Save failed' })) onDone?.() }]
}

const Contact = ({ value, onChange }) => CONTACT.map(([key, label, props]) => <Input key={key} label={label} value={value[key]} onChange={v => onChange({ [key]: v })} {...props} />)

function StationEditor({ row, districts, startAt, onClose }) {
  const first = districts.find(d => String(d.id) === String(row?.districtId ?? startAt)) || districts.find(d => d.subDivisions?.length) || districts[0]
  const { form: f, patch, dirty } = useDraft({ districtId: first?.id ?? '', subDivisionId: row?.subId ?? first?.subDivisions?.[0]?.id ?? '', name: text(row?.name), phone: text(row?.phone), email: text(row?.email), address: text(row?.address), pin: text(row?.pin) })
  const [errors, setErrors] = useState({})
  const [busy, save] = useSave(onClose)
  const subs = districts.find(d => d.id === f.districtId)?.subDivisions || []
  function submit() {
    const found = { ...(!f.name.trim() ? { name: 'Police station name is required' } : {}), ...(!f.subDivisionId ? { sub: 'Pick a sub-division (add one under “Sub-divisions” first if the district has none)' } : {}) }
    setErrors(found)
    if (Object.keys(found).length) return
    const { districtId, ...rest } = f
    const body = trimmed({ ...rest, subDivisionId: Number(f.subDivisionId) })
    save(() => (row ? api.police.stations.update(row.id, body) : api.police.stations.create(body)), row ? 'Police station updated' : 'Police station added')
  }
  return (
    <Editor title={row ? 'Edit police station' : 'Add police station'} dirty={dirty} busy={busy} onSave={submit} onClose={onClose}>
      <Input label="Police station name" required value={f.name} onChange={name => patch({ name })} error={errors.name} />
      <Select label="District" required value={f.districtId} options={districts.map(d => ({ value: d.id, label: d.name }))} onChange={id => patch({ districtId: id, subDivisionId: districts.find(d => d.id === id)?.subDivisions?.[0]?.id ?? '' })} />
      <Select label="Sub-division (ACP)" required value={f.subDivisionId} options={subs.map(x => ({ value: x.id, label: x.acp }))} onChange={subDivisionId => patch({ subDivisionId })} error={errors.sub} placeholder={subs.length ? 'Select' : 'None in this district'} />
      <Input label="PIN code" value={f.pin} onChange={pin => patch({ pin })} maxLength={10} keyboardType="number-pad" />
      <Contact value={f} onChange={patch} />
    </Editor>
  )
}

function SubEditor({ row, districts, startAt, onClose }) {
  const { form: f, patch, dirty } = useDraft({ districtId: row?.districtId ?? (startAt ? Number(startAt) : districts[0]?.id ?? ''), acp: text(row?.acp), address: text(row?.address), email: text(row?.email), phone: text(row?.phone) })
  const [error, setError] = useState('')
  const [busy, save] = useSave(onClose)
  function submit() {
    if (!f.acp.trim()) { setError('ACP post is required (e.g. “ACP / Hauz Khas”)'); return }
    const body = trimmed({ ...f, districtId: Number(f.districtId) })
    save(() => (row ? api.police.subDivisions.update(row.id, body) : api.police.subDivisions.create(body)), row ? 'Sub-division updated' : 'Sub-division added')
  }
  return (
    <Editor title={row ? 'Edit sub-division' : 'Add sub-division'} dirty={dirty} busy={busy} disabled={!f.districtId} onSave={submit} onClose={onClose}>
      <Select label="District" required value={f.districtId} options={districts.map(d => ({ value: d.id, label: d.name }))} onChange={districtId => patch({ districtId })} />
      <Input label="ACP post" required value={f.acp} onChange={acp => { patch({ acp }); setError('') }} error={error} placeholder="ACP / Hauz Khas" />
      <Contact value={f} onChange={patch} />
    </Editor>
  )
}

const Office = ({ title, value, onChange, children }) => <Card><Text variant="heading">{title}</Text><Input label="Post" value={value.post} onChange={post => onChange({ ...value, post })} /><Contact value={value} onChange={p => onChange({ ...value, ...p })} />{children}</Card>

function DistrictEditor({ row, onClose }) {
  const { courtNames } = useCourts()
  const { form: f, patch, dirty } = useDraft(() => ({ name: text(row?.name), range: text(row?.range), court: text(row?.court), defaultType: text(row?.defaultType || 'Territorial'), hq: text(row?.hq), dcp: office(row?.dcp), caw: office(row?.caw), addlDcp: (row?.addlDcp || []).map(o => office(o)) }))
  const [error, setError] = useState('')
  const [busy, save] = useSave(onClose)
  const setExtra = (i, value) => patch({ addlDcp: value ? f.addlDcp.map((x, n) => (n === i ? value : x)) : f.addlDcp.filter((_, n) => n !== i) })
  function submit() {
    if (!f.name.trim()) { setError('District name is required'); return }
    const body = { ...trimmed(f), dcp: trimmed(f.dcp), caw: trimmed(f.caw), addlDcp: f.addlDcp.map(trimmed) }
    save(() => (row ? api.police.districts.update(row.id, body) : api.police.districts.create(body)), row ? 'District updated' : 'District added')
  }
  return (
    <Editor title={row ? 'Edit district' : 'Add district'} tall dirty={dirty} busy={busy} onSave={submit} onClose={onClose}>
      <Input label="District name" required value={f.name} onChange={name => { patch({ name }); setError('') }} error={error} />
      <Input label="Police range" value={f.range} onChange={range => patch({ range })} placeholder="Southern Range" />
      <Select label="Court" clearable value={f.court} options={f.court && !courtNames.includes(f.court) ? [...courtNames, { value: f.court, label: `${f.court} (not in court table)` }] : courtNames} onChange={court => patch({ court })} placeholder="No court" />
      <Input label="Type" value={f.defaultType} onChange={defaultType => patch({ defaultType })} />
      <Input label="District headquarters" value={f.hq} onChange={hq => patch({ hq })} />
      <Office title="DCP" value={f.dcp} onChange={dcp => patch({ dcp })} />
      <Office title="Crime Against Women (CAW) cell" value={f.caw} onChange={caw => patch({ caw })} />
      {f.addlDcp.map((a, i) => <Office key={i} title={`Additional DCP ${i + 1}`} value={a} onChange={v => setExtra(i, v)}><Button small kind="danger" title="Remove this Additional DCP" onPress={() => setExtra(i)} /></Office>)}
      <Button icon="plus" title="Add additional DCP" onPress={() => patch({ addlDcp: [...f.addlDcp, office(null, `Additional DCP-${f.addlDcp.length + 1}`)] })} />
    </Editor>
  )
}

function Notes({ directory }) {
  const { form: f, patch, dirty } = useDraft({ cawHqPost: text(directory.cawHeadquarter?.post), cawHqAddress: text(directory.cawHeadquarter?.address), cawHqNote: text(directory.cawHeadquarter?.note), sourceNote: text(directory.sourceNote) })
  const [busy, save] = useSave()
  return (
    <Card>
      <Text variant="small">Shown at the bottom of every police station in the Police Directory. The counts are worked out automatically from the data.</Text>
      <Input label="CAW headquarters — name" value={f.cawHqPost} onChange={cawHqPost => patch({ cawHqPost })} />
      <Input label="CAW headquarters — address" value={f.cawHqAddress} onChange={cawHqAddress => patch({ cawHqAddress })} />
      <Input label="CAW headquarters — note" multiline value={f.cawHqNote} onChange={cawHqNote => patch({ cawHqNote })} />
      <Input label="Directory footnote (source, disclaimer)" multiline value={f.sourceNote} onChange={sourceNote => patch({ sourceNote })} />
      <Button kind="gold" title="Save" busy={busy} disabled={!dirty} onPress={() => save(() => api.police.updateSettings(trimmed(f)), 'Notes saved')} />
    </Card>
  )
}

const KINDS = {
  stations: { noun: 'police station', add: 'Add police station', keys: ['name', 'pin', 'phone', 'email', 'address', 'acp', 'district'], Edit: StationEditor, source: api.police.stations, title: r => `PS ${r.name}`, note: r => [r.acp, r.district].filter(Boolean).join(' · '), ask: r => `Delete Police Station ${r.name}?`, info: r => [{ label: 'Phone', value: r.phone }, { label: 'PIN', value: r.pin }, { label: 'E-mail', value: r.email, wide: true }] },
  subs: { noun: 'sub-division', add: 'Add sub-division', keys: ['acp', 'address', 'email', 'phone', 'district'], Edit: SubEditor, source: api.police.subDivisions, title: r => r.acp, note: r => `${r.district} · ${plural(r.stations, 'station')}`, ask: r => `Delete sub-division "${r.acp}"?${r.stations ? ` Its ${plural(r.stations, 'police station')} will be deleted with it.` : ''}`, info: r => [{ label: 'Phone', value: r.phone }, { label: 'E-mail', value: r.email, wide: true }] },
  districts: { noun: 'district', add: 'Add district', keys: ['name', 'range', 'court'], Edit: DistrictEditor, source: api.police.districts, title: r => r.name, note: r => [r.range, r.court].filter(Boolean).join(' · '), ask: r => `Delete the ${r.name} district? Its ${plural(r.subs, 'sub-division')} and ${plural(r.stations, 'police station')} will be deleted with it.`, info: r => [{ label: 'DCP phone', value: r.dcp?.phone }, { label: 'Additional DCPs', value: (r.addlDcp || []).length }, { label: 'Sub-divisions', value: r.subs }, { label: 'Stations', value: r.stations }] },
}

function rowsOf(view, districts) {
  const subs = districts.flatMap(d => (d.subDivisions || []).map(x => ({ ...x, districtId: d.id, district: d.name, list: x.stations || [], stations: (x.stations || []).length })))
  if (view === 'subs') return subs
  if (view === 'districts') return districts.map(d => ({ ...d, subs: (d.subDivisions || []).length, stations: (d.subDivisions || []).reduce((n, x) => n + (x.stations || []).length, 0) }))
  return subs.flatMap(x => x.list.map(p => ({ ...p, subId: x.id, acp: x.acp, districtId: x.districtId, district: x.district }))).sort((a, b) => a.name.localeCompare(b.name))
}

function Directory({ view, directory }) {
  const kind = KINDS[view]
  const { districts } = directory
  const [search, setSearch] = useSessionState(`admin_police_${view}_search`, '')
  const [district, setDistrict] = usePersistedState(`admin_police_${view}_district`, '')
  const [editing, setEditing] = useState(null)
  const [busy, save] = useSave()
  const rows = rowsOf(view, districts)
  const q = search.trim().toLowerCase()
  const visible = rows.filter(r => (view === 'districts' || !district || String(r.districtId) === String(district)) && (!q || kind.keys.some(k => text(r[k]).toLowerCase().includes(q))))
  return (
    <>
      <Toolbar add={kind.add} onAdd={() => setEditing({})} search={search} onSearch={setSearch}>
        {view !== 'districts' && <Select compact clearable title="District" value={district} onChange={setDistrict} options={districts.map(d => ({ value: String(d.id), label: d.name }))} placeholder="All districts" />}
      </Toolbar>
      <Records data={{ rows, loading: false }} items={visible} noun={kind.noun} empty={`No ${kind.noun}s`} resetKey={`${view}|${search}|${district}`} renderItem={r => (
        <Record key={r.id} title={kind.title(r)} note={kind.note(r)} rows={kind.info(r)}><Actions busy={busy} onEdit={() => setEditing({ row: r })} onDelete={async () => { if (await confirmDialog(kind.ask(r))) save(() => kind.source.remove(r.id), 'Deleted') }} /></Record>
      )} />
      {editing && <kind.Edit row={editing.row} districts={districts} startAt={district} onClose={() => setEditing(null)} />}
    </>
  )
}

export default function Police() {
  const { directory, loading, error, reload } = usePoliceDirectory()
  const [view, setView] = useSessionState('admin_police_view', 'stations')
  if (!directory) return error ? <Notice tone="error" action="Retry" onAction={reload}>{error}</Notice> : loading ? <Skeleton count={4} /> : null
  return (
    <>
      <Chips filter options={VIEWS} value={view} onChange={setView} />
      {directory.districts.length === 0 && <Notice>The Police Directory is empty. Add every district, sub-division and police station here one by one, starting with a district.</Notice>}
      {view === 'notes' ? <Notes directory={directory} /> : <Directory key={view} view={view} directory={directory} />}
    </>
  )
}
