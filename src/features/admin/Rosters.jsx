import { useState } from 'react'
import { getCourtNames, useCourts } from '../../constants/courts'
import { useApp } from '../../context/AppContext'
import useSessionState from '../../hooks/useSessionState'
import { UploadForm } from '../../platform/multipart'
import api from '../../services/api'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDate, formatDay } from '../../utils/dateUtils'
import { nameSearchMatches } from '../../utils/judgeMatch'
import { parseDateList, serializeDateList, validityError } from '../../utils/rosterUtils'
import { DateField, Empty, Notice, Skeleton, Text } from '../../ui'
import ArchiveTree from '../documents/ArchiveTree'
import { BailCard, DutyCard } from '../quick/Rosters'
import { Actions, Editor, Toolbar, useDraft, useRecords, useTask } from './kit'
import { CourtDistrict, DateList, DistrictPdfs, firstDistrict, JudgeSelect, judgeSub, ValidityFields } from './pickers'
import { StationNames } from './stations'

const issued = r => r.issuedOn
const place = r => (r.district === r.court ? r.court : `${r.district} · ${r.court}`)
const period = row => ({ issuedOn: row?.issuedOn || formatDate(new Date()), fromDate: row?.fromDate || '', tillDate: row?.tillDate || '', furtherOrder: !!row?.furtherOrder })

function appendPeriod(body, f) {
  body.append('issuedOn', f.issuedOn)
  if (f.fromDate) body.append('fromDate', f.fromDate)
  if (!f.furtherOrder && f.tillDate) body.append('tillDate', f.tillDate)
  body.append('furtherOrder', String(f.furtherOrder))
}

function useEditor(row, initial, validate, source, onSaved) {
  const { addToast } = useApp()
  const draft = useDraft(initial)
  const [errors, setErrors] = useState({})
  const [busy, run] = useTask()
  async function save(build) {
    const found = validate(draft.form)
    if (!draft.form.issuedOn) found.issuedOn = 'Enter the date this roster came'
    const validity = validityError(draft.form)
    if (validity) found.validity = validity
    setErrors(found)
    if (Object.keys(found).length) { addToast('Fix the highlighted fields before saving', 'error'); return }
    const body = new UploadForm()
    build(body, draft.form)
    appendPeriod(body, draft.form)
    if (await run('save', () => (row ? source.update(row.id, body) : source.create(body)), { done: 'Saved', problem: 'Save failed' })) onSaved()
  }
  const change = patch => { draft.patch(patch); setErrors({}) }
  return { ...draft, change, errors, busy: !!busy, save }
}

const IssuedOn = ({ e }) => <DateField label="Date this roster came" required value={e.form.issuedOn} onChange={issuedOn => e.change({ issuedOn })} error={e.errors.issuedOn} hint="The roster comes once a month. It is filed under this date's month." />

const linkHint = j => (j && !j.virtualCourtLink ? `${j.name} has no virtual court hearing link in the Judges List yet. Add it there and it shows up here automatically.` : '')

function BailEditor({ row, onSaved, onClose }) {
  useCourts()
  const court = row?.court ?? getCourtNames()[0] ?? ''
  const e = useEditor(row, () => ({ ...period(row), court, district: row?.district ?? firstDistrict(court), officer: row?.judicialOfficers?.[0] || null, others: row?.judicialOfficers?.slice(1) || [], linkOne: row?.linkOneJudge || null, linkTwo: row?.linkTwoJudge || null, stations: row?.policeStationAgencies || '' }), f => ({
    ...(!f.officer && !f.others.length && !f.linkOne && !f.linkTwo ? { officer: 'Search and add at least one judicial officer from the Judges List' } : {}),
    ...(f.linkOne && f.linkTwo && f.linkOne.id === f.linkTwo.id ? { linkTwo: 'Link 1 and Link 2 must be two different judicial officers' } : {}),
  }), api.bailRoster, onSaved)
  const { form: f } = e
  const save = () => e.save((body, v) => {
    body.append('court', v.court)
    body.append('district', v.district)
    ;[v.officer, ...v.others].filter(Boolean).forEach(j => body.append('judicialOfficerIds', j.id))
    if (v.linkOne) body.append('linkOneJudgeId', v.linkOne.id)
    if (v.linkTwo) body.append('linkTwoJudgeId', v.linkTwo.id)
    body.append('policeStationAgencies', v.stations.trim())
  })
  return (
    <Editor title={row ? 'Edit bail roster entry' : 'Add bail roster entry'} tall dirty={e.dirty} busy={e.busy} onSave={save} onClose={onClose}>
      <CourtDistrict court={f.court} district={f.district} onChange={e.change} />
      <JudgeSelect label="Name of judicial officer" required value={f.officer} district={f.district} error={e.errors.officer} onChange={officer => e.change({ officer })} />
      {f.others.map(j => <JudgeSelect key={j.id} label="Also named on this entry" value={j} onChange={() => e.change({ others: f.others.filter(x => x.id !== j.id) })} />)}
      <JudgeSelect label="Link 1 judicial officer" value={f.linkOne} district={f.district} hint={linkHint(f.linkOne)} onChange={linkOne => e.change({ linkOne })} />
      <JudgeSelect label="Link 2 judicial officer" value={f.linkTwo} district={f.district} error={e.errors.linkTwo} hint={linkHint(f.linkTwo)} onChange={linkTwo => e.change({ linkTwo })} />
      <StationNames label="Police stations & investigation agencies" value={f.stations} onChange={stations => e.change({ stations })} hint="A name that isn't in the directory (e.g. CBI, ED) can still be added as typed." />
      <IssuedOn e={e} />
      <ValidityFields form={f} error={e.errors.validity} onChange={e.change} />
    </Editor>
  )
}

function DutyEditor({ row, onSaved, onClose }) {
  const dates = value => { const list = parseDateList(value).dates; return list.length ? list : [''] }
  const e = useEditor(row, () => ({ ...period(row), judge: row?.judgeId ? { id: row.judgeId, name: row.judgeName, designation: row.designation, court: row.court, district: row.district, courtRoomNo: row.courtRoomNo } : null, working: dates(row?.workingDay), holidays: dates(row?.holiday) }), f => {
    const clash = [...new Set(f.holidays.filter(d => d && f.working.includes(d)))]
    return { ...(!f.judge ? { judge: 'Search and select the duty magistrate from the Judges List' } : {}), ...(clash.length ? { holidays: `${clash.map(formatDay).join(', ')} ${clash.length === 1 ? 'is' : 'are'} also picked as a working day` } : {}) }
  }, api.dutyMagistrate, onSaved)
  const { form: f } = e
  const save = () => e.save((body, v) => { body.append('judgeId', v.judge.id); body.append('workingDay', serializeDateList(v.working)); body.append('holiday', serializeDateList(v.holidays)) })
  return (
    <Editor title={row ? 'Edit duty magistrate entry' : 'Add duty magistrate entry'} tall dirty={e.dirty} busy={e.busy} onSave={save} onClose={onClose}>
      <JudgeSelect label="Duty magistrate" required value={f.judge} error={e.errors.judge} onChange={judge => e.change({ judge })} hint={f.judge ? `${judgeSub(f.judge)}. These come from the Judges List and update automatically when that judge is edited.` : ''} />
      <IssuedOn e={e} />
      <ValidityFields form={f} error={e.errors.validity} onChange={e.change} />
      <DateList label="Working days" addLabel="Add one more working day" dates={f.working} onChange={working => e.change({ working })} />
      <DateList label="Holidays" addLabel="Add one more holiday" dates={f.holidays} error={e.errors.holidays} onChange={holidays => e.change({ holidays })} />
    </Editor>
  )
}

function RosterAdmin({ section, source, refreshKey, stateKey, problem, empty, texts, names, Card, Edit, question }) {
  const data = useRecords(() => source.list(), problem, [refreshKey])
  const [search, setSearch] = useSessionState(`admin_${stateKey}_search`, '')
  const [editing, setEditing] = useState(null)
  const [busy, run] = useTask()
  const q = search.trim().toLowerCase()
  const visible = q ? data.rows.filter(r => [...texts(r), ...names(r)].some(v => String(v || '').toLowerCase().includes(q)) || names(r).some(n => n && nameSearchMatches(search, n))) : data.rows
  async function remove(r) { if (await confirmDialog(question(r)) && await run(r.id, () => source.remove(r.id), { done: 'Deleted', problem: 'Delete failed' })) data.load(true) }
  return (
    <>
      <DistrictPdfs section={section} />
      <Toolbar add="Add entry" onAdd={() => setEditing({})} search={search} onSearch={setSearch} />
      {data.loading && !data.rows.length ? <Skeleton count={3} height={120} /> : data.error && !data.rows.length ? <Notice tone="error" action="Try again" onAction={() => data.load()}>{data.error}</Notice>
        : visible.length === 0 ? <Empty icon="gavel" title={q ? 'No entries match your search' : empty} />
          : <ArchiveTree stateKey={`admin_${stateKey}`} items={visible} getDate={issued} forceOpen={!!q} renderItems={rows => rows.map(r => (
            <Card key={r.id} entry={r} actions={<><Text variant="small">{place(r)}{r.issuedOn ? ` · came on ${formatDay(r.issuedOn)}` : ''}</Text><Actions busy={busy} onEdit={() => setEditing({ row: r })} onDelete={() => remove(r)} /></>} />
          ))} />}
      {editing && <Edit row={editing.row} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); data.load(true) }} />}
    </>
  )
}

export const BailAdmin = ({ refreshKey }) => (
  <RosterAdmin refreshKey={refreshKey} section="BAIL_ROSTER" source={api.bailRoster} stateKey="bail" problem="Could not load the bail roster" empty="No bail roster entries added yet" Card={BailCard} Edit={BailEditor} question={() => 'Delete this bail roster entry?'}
    texts={r => [r.policeStationAgencies, r.court, r.district, r.judicialOfficersText]} names={r => [...(r.judicialOfficers || []).map(j => j.name), r.linkOneJudge?.name, r.linkTwoJudge?.name]} />
)
export const DutyAdmin = ({ refreshKey }) => (
  <RosterAdmin refreshKey={refreshKey} section="DUTY_MAGISTRATE" source={api.dutyMagistrate} stateKey="duty" problem="Could not load the duty magistrate roster" empty="No duty magistrate entries added yet" Card={DutyCard} Edit={DutyEditor} question={r => `Delete the duty magistrate entry for "${r.judgeName}"?`}
    texts={r => [r.designation, r.courtRoomNo, r.court, r.district]} names={r => [r.judgeName]} />
)
