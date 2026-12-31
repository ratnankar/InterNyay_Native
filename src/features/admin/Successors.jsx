import { useState } from 'react'
import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDay } from '../../utils/dateUtils'
import { DateField, Text } from '../../ui'
import Successor from '../quick/Successor'
import { Editor, useDraft, useTask } from './kit'
import { CourtDistrict, CourtPlace, JudgeSelect } from './pickers'

export function PeriodEditor({ judge: fixed, period, defaults = {}, onSaved, onClose }) {
  const { addToast } = useApp()
  const from = period || defaults
  const { form: f, patch, dirty } = useDraft(() => ({ judge: null, court: from.court || '', district: from.district || '', building: from.building || '', floor: from.floor || '', courtRoomNo: from.courtRoomNo || '', fromDate: period?.fromDate || '', tillDate: period?.tillDate || '' }))
  const [busy, run] = useTask()
  const current = !!period?.id && !period.tillDate
  const judgeId = fixed?.id ?? period?.judgeId ?? f.judge?.id
  async function save() {
    const issue = !judgeId ? 'Pick the judge this court number belongs to' : !f.court || !f.courtRoomNo || !f.fromDate || (!current && !f.tillDate) ? (current ? 'Court, court number and from date are required' : 'Court, court number, from date and till date are required')
      : !current && f.tillDate < f.fromDate ? 'Till date cannot be before the from date' : ''
    if (issue) { addToast(issue, 'error'); return }
    const body = { court: f.court, district: f.district, building: f.building, floor: f.floor, courtRoomNo: f.courtRoomNo, fromDate: f.fromDate, ...(current ? {} : { tillDate: f.tillDate }) }
    const saved = await run('save', () => (period?.id ? api.judgesList.updateCourtNo(judgeId, period.id, body) : api.judgesList.addCourtNo(judgeId, body)), { done: 'Saved', problem: 'Could not save the court number period' })
    if (saved) onSaved(saved)
  }
  return (
    <Editor title={current ? 'Edit current court number' : period?.id ? 'Edit court number period' : 'Add court number period'} subtitle={fixed?.name || period?.judgeName} dirty={dirty} busy={!!busy} saveLabel="Save period" onSave={save} onClose={onClose}>
      {!fixed && !period?.id && <JudgeSelect label="Judge" required value={f.judge} onChange={judge => patch({ judge })} />}
      <CourtDistrict court={f.court} district={f.district} onChange={p => patch({ ...p, building: '', floor: '', courtRoomNo: '' })} />
      <CourtPlace court={f.court} district={f.district} building={f.building} floor={f.floor} courtNo={f.courtRoomNo} onChange={patch} />
      <DateField label="From" required value={f.fromDate} onChange={fromDate => patch({ fromDate })} />
      {!current && <DateField label="Till" required value={f.tillDate} min={f.fromDate || undefined} onChange={tillDate => patch({ tillDate })} />}
      {current && <Text variant="small">This is the judge's current court number. Saving also updates the judge's court, district, building, floor and court number in Judges List.</Text>}
    </Editor>
  )
}

export default function Successors({ refreshKey }) {
  const [version, setVersion] = useState(0)
  const [open, setOpen] = useState(null)
  const [, run] = useTask()
  const reload = () => { setOpen(null); setVersion(v => v + 1) }
  async function remove(r) {
    const message = r.current ? `Delete ${r.judgeName}'s current period in Court No. ${r.courtRoomNo}? The judge will have no court number until you set one again in Judges List.`
      : `Delete ${r.judgeName}'s period in Court No. ${r.courtRoomNo} (${formatDay(r.fromDate)} – ${formatDay(r.tillDate)})?`
    if (await confirmDialog(message) && await run('rm', () => api.judgesList.removeCourtNo(r.judgeId, r.id), { done: 'Deleted', problem: 'Could not delete the court number period' })) reload()
  }
  return (
    <>
      <Successor version={`${refreshKey}|${version}`} onAdd={defaults => setOpen({ defaults })} onEdit={period => setOpen({ period })} onDelete={remove} />
      {open && <PeriodEditor {...open} onSaved={reload} onClose={() => setOpen(null)} />}
    </>
  )
}
