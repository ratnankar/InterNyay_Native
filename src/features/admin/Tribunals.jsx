import { useState } from 'react'
import { useConsumerJurisdiction, useDrtJurisdiction } from '../../hooks/useJurisdictionDirectory'
import useSessionState from '../../hooks/useSessionState'
import api from '../../services/api'
import { confirmDialog } from '../../utils/confirmDialog'
import { Badge, Input, Notice, Select, Skeleton } from '../../ui'
import { Actions, Editor, Record, Records, Toolbar, useDraft, useTask } from './kit'
import { StationLinks } from './stations'

const TYPES = {
  consumer: {
    hook: useConsumerJurisdiction, source: api.jurisdiction.consumer, list: 'commissions', noun: 'commission', key: 'admin_consumer', local: 'DISTRICT', place: 'Address',
    kinds: [['DISTRICT', 'District Commission'], ['STATE', 'State Commission'], ['NATIONAL', 'National Commission']], hint: 'Stations come from the Police Directory. A station may appear under more than one commission.', fields: () => [],
  },
  drt: {
    hook: useDrtJurisdiction, source: api.jurisdiction.drt, list: 'tribunals', noun: 'tribunal', key: 'admin_drt', local: 'BENCH', place: 'Location',
    kinds: [['BENCH', 'Bench (territorial)'], ['HIGH_VALUE', 'High-value bench (₹100 crore+)'], ['APPELLATE', 'Appellate tribunal']], hint: 'Stations come from the Police Directory. A police station can belong to only one bench.',
    fields: kind => [['phone', 'Phone', { keyboardType: 'phone-pad' }], ...(kind !== 'APPELLATE' ? [['amountLabel', 'Amount of debt', { placeholder: 'e.g. Less than one hundred crore rupees.' }]] : []), ...(kind === 'BENCH' ? [['districtsLabel', 'Districts covered']] : []), ...(kind === 'HIGH_VALUE' ? [['note', 'Note shown with the result', { multiline: true }]] : [])],
  },
}
const EXTRA = ['phone', 'districtsLabel', 'amountLabel', 'jurisdictionText', 'note']

function PlaceEditor({ type, row, rows, onClose }) {
  const t = TYPES[type]
  const { form: f, patch, dirty } = useDraft(() => ({ kind: row?.kind || t.local, name: row?.name || '', location: row?.location || '', stationIds: row?.stationIds || [], ...(type === 'drt' ? Object.fromEntries(EXTRA.map(k => [k, row?.[k] || ''])) : {}) }))
  const [error, setError] = useState('')
  const [busy, run] = useTask()
  const taken = new Set(rows.filter(r => r.kind !== t.local && r.id !== row?.id).map(r => r.kind))
  async function save() {
    if (!f.name.trim()) { setError('Name is required'); return }
    const body = Object.fromEntries(Object.entries({ ...f, stationIds: f.kind === t.local ? f.stationIds : [] }).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]))
    const next = await run('save', () => (row ? t.source.update(row.id, body) : t.source.create(body)), { done: 'Saved', problem: 'Save failed' })
    if (next) { t.hook.publish(next); onClose() }
  }
  return (
    <Editor title={`${row ? 'Edit' : 'Add'} ${t.noun}`} dirty={dirty} busy={!!busy} onSave={save} onClose={onClose}>
      <Select label="Type" disabled={!!row} value={f.kind} onChange={kind => patch({ kind })} options={t.kinds.map(([value, label]) => ({ value, label, disabled: taken.has(value) }))} />
      <Input label="Name" required value={f.name} onChange={name => { patch({ name }); setError('') }} error={error} />
      <Input label={t.place} value={f.location} onChange={location => patch({ location })} />
      {t.fields(f.kind).map(([key, label, props]) => <Input key={key} label={label} value={f[key]} onChange={v => patch({ [key]: v })} {...props} />)}
      {f.kind === t.local && <StationLinks value={f.stationIds} onChange={stationIds => patch({ stationIds })} hint={t.hint} />}
    </Editor>
  )
}

function Places({ type }) {
  const t = TYPES[type]
  const { directory, loading, error, reload } = t.hook()
  const [search, setSearch] = useSessionState(`${t.key}_search`, '')
  const [editing, setEditing] = useState(null)
  const [busy, run] = useTask()
  if (!directory) return error ? <Notice tone="error" action="Retry" onAction={reload}>{error}</Notice> : loading ? <Skeleton count={4} /> : null
  const rows = directory[t.list] || []
  const q = search.trim().toLowerCase()
  const visible = q ? rows.filter(r => [r.name, r.location, r.phone, r.districtsLabel, ...(r.stations || [])].some(v => String(v || '').toLowerCase().includes(q))) : rows
  async function remove(r) {
    if (!(await confirmDialog(`Delete ${r.name}?${r.kind === t.local ? ' Its police station list is deleted with it.' : ''}`))) return
    const next = await run(r.id, () => t.source.remove(r.id), { done: 'Deleted', problem: 'Delete failed' })
    if (next) t.hook.publish(next)
  }
  return (
    <>
      <Toolbar add={`Add ${t.noun}`} onAdd={() => setEditing({})} search={search} onSearch={setSearch} placeholder={`Search ${t.noun}s or police stations`} />
      <Records data={{ rows, loading: false }} items={visible} noun={t.noun} empty={q ? `No ${t.noun} matches your search` : `No ${t.noun}s added yet`} resetKey={search} renderItem={r => (
        <Record key={r.id} title={r.name} badges={<Badge label={t.kinds.find(k => k[0] === r.kind)?.[1] || r.kind} />} rows={[{ label: t.place, value: r.location, wide: true }, { label: 'Phone', value: r.phone }, { label: 'Stations', value: r.kind === t.local ? (r.stations || []).length : '' }, { label: 'Amount of debt', value: r.amountLabel, wide: true }]}>
          <Actions busy={busy} onEdit={() => setEditing({ row: r })} onDelete={() => remove(r)} />
        </Record>
      )} />
      {editing && <PlaceEditor type={type} row={editing.row} rows={rows} onClose={() => setEditing(null)} />}
    </>
  )
}

export const ConsumerAdmin = () => <Places type="consumer" />
export const DrtAdmin = () => <Places type="drt" />
