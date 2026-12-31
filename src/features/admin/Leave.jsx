import { useState } from 'react'
import { courtDistrictLabel, getCourtNames, useCourts } from '../../constants/courts'
import usePersistedState from '../../hooks/usePersistedState'
import useSessionState from '../../hooks/useSessionState'
import api from '../../services/api'
import { useBusy } from '../../utils/busyStore'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDisplayDate } from '../../utils/dateUtils'
import { nameSearchMatches } from '../../utils/judgeMatch'
import { Badge, Button, DateField, Empty, Input, Notice, Row, Segmented, Select, Skeleton, Text } from '../../ui'
import ArchiveTree from '../documents/ArchiveTree'
import { Actions, Editor, Record, Records, Toolbar, useDraft, useRecords, useTask } from './kit'
import { CourtDistrict, firstDistrict } from './pickers'

const STATUS = { CURRENT: ['On leave now', '#A32D2D'], UPCOMING: ['Upcoming', '#2B6CB0'], PAST: ['Ended', '#6b7385'] }
const day = v => String(v || '').slice(0, 10)
const shown = v => (v ? formatDisplayDate(day(v)) : '—')
const started = r => r.leaveFrom

function LeaveEditor({ row, onSaved, onClose }) {
  const court = row?.court ?? getCourtNames()[0] ?? ''
  const { form: f, patch, dirty } = useDraft(() => ({ court, district: row?.district ?? firstDistrict(court), name: row?.name || '', leaveFrom: day(row?.leaveFrom), leaveTo: day(row?.leaveTo), reason: row?.reason || '' }))
  const [errors, setErrors] = useState({})
  const [busy, run] = useTask()
  const change = p => { patch(p); setErrors({}) }
  async function save() {
    const found = {}
    if (!f.name.trim()) found.name = 'Judge name is required'
    if (!f.leaveFrom) found.leaveFrom = 'Start date is required'
    if (!f.leaveTo) found.leaveTo = 'End date is required'
    else if (f.leaveFrom && f.leaveTo < f.leaveFrom) found.leaveTo = 'End date cannot be before the start date'
    setErrors(found)
    if (Object.keys(found).length) return
    const body = { ...f, name: f.name.trim(), reason: f.reason.trim() }
    if (await run('save', () => (row ? api.admin.judgesOnLeave.update(row.id, body) : api.admin.judgesOnLeave.create(body)), { done: row ? 'Saved' : 'Leave added', problem: 'Save failed' })) onSaved()
  }
  return (
    <Editor title={row ? 'Edit leave' : 'Add leave'} dirty={dirty} busy={!!busy} onSave={save} onClose={onClose}>
      <CourtDistrict court={f.court} district={f.district} onChange={change} />
      <Input label="Judge name" required value={f.name} onChange={name => change({ name })} error={errors.name} />
      <DateField label="On leave from" required value={f.leaveFrom} onChange={leaveFrom => change({ leaveFrom })} error={errors.leaveFrom} />
      <DateField label="On leave till" required value={f.leaveTo} min={f.leaveFrom || undefined} onChange={leaveTo => change({ leaveTo })} error={errors.leaveTo} />
      <Input label="Nature of leave" value={f.reason} onChange={reason => change({ reason })} placeholder="e.g. Casual Leave" />
    </Editor>
  )
}

export default function Leave({ refreshKey }) {
  const { courtNames } = useCourts()
  const [court, setCourt] = usePersistedState('admin_leave_court', '')
  const [view, setView] = useSessionState('admin_judge_leave_view', 'current')
  const [search, setSearch] = useSessionState('admin_leave_search', '')
  const [editing, setEditing] = useState(null)
  const [checked, setChecked] = useState(null)
  const [busy, run] = useTask()
  const reading = useBusy('POST', '/admin/judges-on-leave/refresh') || busy === 'refresh'
  const data = useRecords(() => api.admin.judgesOnLeave.list({ status: 'ALL', court }), 'Could not load judges on leave', [court, refreshKey])
  const q = search.trim().toLowerCase()
  const visible = q ? data.rows.filter(r => [r.name, r.reason, r.court, r.district].some(v => String(v || '').toLowerCase().includes(q)) || nameSearchMatches(search, r.name)) : data.rows
  const current = visible.filter(r => r.status !== 'PAST').sort((a, b) => (a.status === b.status ? String(a.leaveFrom).localeCompare(String(b.leaveFrom)) : a.status === 'CURRENT' ? -1 : 1))
  const past = visible.filter(r => r.status === 'PAST')
  const issues = (checked || []).filter(r => r.error || r.skipped > 0)
  async function remove(r) { if (await confirmDialog(`Delete the leave entry for ${r.name}?`) && await run(r.id, () => api.admin.judgesOnLeave.remove(r.id), { done: 'Deleted', problem: 'Delete failed' })) data.load(true) }
  async function hide(r) {
    const next = await run(r.id, () => api.admin.judgesOnLeave.setHidden(r.id, !r.hidden), { done: x => (x.hidden ? 'Hidden from users' : 'Visible to users again'), problem: 'Could not update' })
    if (next) data.setRows(rows => rows.map(x => (x.id === r.id ? next : x)))
  }
  async function refresh() {
    const results = await run('refresh', () => api.admin.judgesOnLeave.refresh(), { done: 'Court websites checked', problem: 'Refresh failed' })
    if (results) { setChecked(Array.isArray(results) ? results : []); data.load(true) }
  }
  const card = r => {
    const [label, color] = STATUS[r.status] || [r.status]
    const manual = r.source === 'MANUAL'
    return (
      <Record key={r.id} title={r.name} note={courtDistrictLabel(r.court, r.district)} badges={<Badge label={label} color={color} />} rows={[{ label: 'Leave', value: `${shown(r.leaveFrom)} – ${shown(r.leaveTo)}`, wide: true }, { label: 'Reason', value: r.reason, wide: true }]}>
        <Row gap={6}><Badge label={manual ? 'Manual' : 'Auto'} />{!!r.hidden && <Badge label="Hidden" color="#D4A017" />}</Row>
        {manual ? <Actions busy={busy} onEdit={() => setEditing({ row: r })} onDelete={() => remove(r)} /> : <Row><Button small icon={r.hidden ? 'eye' : 'eye-off'} title={r.hidden ? 'Show' : 'Hide'} busy={busy === String(r.id)} onPress={() => hide(r)} /></Row>}
      </Record>
    )
  }
  return (
    <>
      <Text variant="small">Leave is collected automatically from each district's “Judges on Leave” page every day at 6:00 AM and whenever the server starts. Add leave by hand for anything the websites miss; rows collected automatically can be hidden.</Text>
      <Toolbar add="Add leave" onAdd={() => setEditing({})} search={search} onSearch={setSearch} placeholder="Search judge, reason…">
        <Select compact clearable title="Court" value={court} onChange={setCourt} options={courtNames} placeholder="All courts" />
        <Button icon="refresh" title={reading ? 'Checking websites…' : 'Refresh from court websites'} busy={reading} onPress={refresh} />
      </Toolbar>
      {checked && <Notice tone={issues.length ? 'warn' : 'success'}>{`Checked ${checked.length} district page${checked.length === 1 ? '' : 's'}, ${checked.reduce((n, r) => n + (r.saved || 0), 0)} leave entries read.${issues.length ? ` Needs attention: ${issues.map(r => `${r.court} / ${r.district} (${r.error ? 'could not be read' : `${r.skipped} row${r.skipped === 1 ? '' : 's'} skipped`})`).join('; ')}.` : ''}`}</Notice>}
      <Segmented value={view} onChange={setView} options={[{ value: 'current', label: `Current & Upcoming (${current.length})` }, { value: 'archive', label: `Archive (${past.length})` }]} />
      {view === 'current' ? <Records data={data} items={current} noun="entry" empty="No current or upcoming leave" resetKey={`${search}|${court}`} renderItem={card} />
        : data.loading && !data.rows.length ? <Skeleton count={3} /> : past.length === 0 ? <Empty icon="beach" title="No ended leave in the archive" />
          : <ArchiveTree stateKey="admin_leave" items={past} getDate={started} forceOpen={!!q} renderItems={rows => rows.map(card)} />}
      {editing && <LeaveEditor row={editing.row} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); data.load(true) }} />}
    </>
  )
}
