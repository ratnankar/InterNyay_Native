import { useState } from 'react'
import { View } from 'react-native'
import { formatDateTime, isDateReached, isMediationDisposed, mediationStatusText, validateUpdate } from '../../components/mediation/mediationUtils'
import { MEDIATION_OUTCOMES } from '../../constants/data'
import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDate, formatDisplayDate } from '../../utils/dateUtils'
import { getErrorMessage } from '../../utils/errorMessages'
import { Badge, Button, ButtonRow, Card, Chips, DateField, Divider, Field, InfoGrid, Input, Notice, Row, Section, Sheet, Text, TimeField } from '../../ui'
import { mediationTint } from './cards'
import FileSection, { FileField } from './FileSection'
import { CasePick } from './RecordPick'

export function AddMediation({ onClose, onCreated }) {
  const { cases, addToast } = useApp()
  const [step, setStep] = useState(0)
  const [form, setForm] = useState({ caseId: null, title: '', date: '', time: '' })
  const [saving, setSaving] = useState(false)
  const set = patch => setForm(f => ({ ...f, ...patch }))
  const chosen = cases.find(c => Number(c.id) === Number(form.caseId))
  async function save() {
    const issue = !form.title.trim() ? 'Enter the mediation title' : !form.date ? 'Choose the mediation date' : !form.time ? 'Choose the mediation time' : ''
    if (issue) { setStep(1); addToast(issue, 'error'); return }
    setSaving(true)
    try {
      const created = await api.mediations.create({ caseId: form.caseId, title: form.title.trim(), hearingDate: form.date, hearingTime: form.time })
      addToast('Mediation added')
      onCreated(created)
    } catch (e) {
      addToast(getErrorMessage(e, 'Could not add the mediation'), 'error')
    } finally {
      setSaving(false)
    }
  }
  const dirty = form.caseId != null || !!form.title.trim() || !!form.date || !!form.time
  if (step === 0) {
    return (
      <Sheet title="Add Mediation" onClose={onClose} onSave={save} dirty={dirty} footer={<><Button fill title="Skip" onPress={() => { set({ caseId: null }); setStep(1) }} /><Button fill kind="gold" title="Next" disabled={form.caseId == null} onPress={() => setStep(1)} /></>}>
        <Text>Is this mediation part of one of your cases? Select the case, or skip to add it without one.</Text>
        <CasePick value={form.caseId} onChange={caseId => set({ caseId })} />
      </Sheet>
    )
  }
  return (
    <Sheet title="Add Mediation" onClose={onClose} onSave={save} dirty={dirty} footer={<><Button fill title="Back" disabled={saving} onPress={() => setStep(0)} /><Button fill kind="gold" title="Add Mediation" busy={saving} onPress={save} /></>}>
      <Notice icon="folder" action="Change" onAction={() => setStep(0)}>{chosen ? [chosen.title, chosen.caseNo].filter(Boolean).join(' • ') : 'Not linked to a case'}</Notice>
      <Input label="Title" required value={form.title} onChange={title => set({ title })} maxLength={255} placeholder="e.g. Pre-litigation mediation" />
      <DateField label="Date" required value={form.date} onChange={date => set({ date })} />
      <TimeField label="Time" required value={form.time} onChange={time => set({ time })} />
    </Sheet>
  )
}

function HearingRow({ hearing: h, next, disabled, onSave, onDelete }) {
  const [d, setD] = useState(null)
  const set = patch => setD(p => ({ ...p, ...patch }))
  return (
    <View style={{ gap: 8 }}>
      <Row wrap gap={8}><Text variant="subheading">{formatDateTime(h.date, h.time)}</Text>{next && <Badge label="Next" color="#8a6b1c" />}</Row>
      {d ? (
        <>
          <DateField label="Hearing date" required value={d.date} onChange={date => set({ date })} />
          <TimeField label="Time" required value={d.time} onChange={time => set({ time })} />
          <Input label="Mediator name" value={d.mediatorName} onChange={mediatorName => set({ mediatorName })} maxLength={255} />
          <Input label="Note" multiline value={d.note} onChange={note => set({ note })} maxLength={2000} placeholder="Note for this hearing date…" />
          <Row><Button fill small title="Cancel" disabled={disabled} onPress={() => setD(null)} /><Button fill small kind="gold" title="Save" busy={disabled} disabled={!d.date || !d.time} onPress={async () => { if (await onSave(h, d)) setD(null) }} /></Row>
        </>
      ) : (
        <>
          {!!h.mediatorName && <Text>Mediator: {h.mediatorName}</Text>}
          <Text variant={h.note ? 'body' : 'small'}>{h.note || 'No note for this date'}</Text>
          <Row gap={8}><Button small icon="edit" title="Edit" disabled={disabled} onPress={() => setD({ date: h.date, time: h.time || '', mediatorName: h.mediatorName || '', note: h.note || '' })} /><Button small kind="danger" icon="trash" title="Delete" disabled={disabled} onPress={() => onDelete(h)} /></Row>
        </>
      )}
      <Divider />
    </View>
  )
}

function EditSheet({ mediation: m, busy, onSave, onClose }) {
  const [d, setD] = useState({ title: m.title || '', caseId: m.caseId ?? null })
  return (
    <Sheet title="Edit mediation" onClose={onClose} footer={<><Button fill title="Cancel" onPress={onClose} /><Button fill kind="gold" title="Save" busy={busy} onPress={() => onSave(d)} /></>}>
      <Input label="Title" required value={d.title} onChange={title => setD(p => ({ ...p, title }))} maxLength={255} />
      <CasePick value={d.caseId} onChange={caseId => setD(p => ({ ...p, caseId }))} />
    </Sheet>
  )
}

function UpdateSheet({ mediation: m, busy, onSave, onClose }) {
  const held = !!m.hearingDate
  const [u, setU] = useState({ mediatorName: m.mediatorName || '', nextDate: '', nextTime: '', note: '' })
  const set = patch => setU(p => ({ ...p, ...patch }))
  return (
    <Sheet title={held ? 'Update mediation' : 'Next mediation'} subtitle={held ? `Mediation on ${formatDateTime(m.hearingDate, m.hearingTime)}` : ''} onClose={onClose} onSave={() => onSave(u)} dirty={!!u.nextDate || !!u.nextTime || !!u.note.trim()}
      footer={<><Button fill title="Cancel" onPress={onClose} /><Button fill kind="gold" title="Save" busy={busy} onPress={() => onSave(u)} /></>}>
      {held && <Input label="Mediator name" value={u.mediatorName} onChange={mediatorName => set({ mediatorName })} maxLength={255} />}
      <DateField label="Next date" value={u.nextDate} onChange={nextDate => set({ nextDate })} />
      <TimeField label="Next time" value={u.nextTime} onChange={nextTime => set({ nextTime })} />
      {held && <Input label="Note" multiline value={u.note} onChange={note => set({ note })} maxLength={2000} placeholder="What happened at this mediation…" />}
    </Sheet>
  )
}

function DisposeSheet({ busy, onSave, onClose }) {
  const [outcome, setOutcome] = useState('')
  const [date, setDate] = useState(formatDate(new Date()))
  const [files, setFiles] = useState([])
  return (
    <Sheet title="Dispose off this mediation" onClose={onClose} footer={<><Button fill title="Cancel" disabled={busy} onPress={onClose} /><Button fill kind="gold" title="Dispose Off" busy={busy} disabled={!outcome} onPress={() => onSave(outcome, date, files)} /></>}>
      <Field label="Was the mediation settled or did it fail?" required><Chips options={MEDIATION_OUTCOMES} value={outcome} onChange={setOutcome} /></Field>
      <DateField label="Disposed off on" value={date} onChange={setDate} />
      <FileField label="Documents (optional)" multiple files={files} onChange={setFiles} hint="Documents can also be added later from this window." />
    </Sheet>
  )
}

export default function MediationSheet({ mediation: m, onChange, onDeleted, onClose }) {
  const { addToast } = useApp()
  const [busy, setBusy] = useState('')
  const [open, setOpen] = useState('')
  const disposed = isMediationDisposed(m)
  const held = !!m.hearingDate
  const reached = isDateReached(m.hearingDate, formatDate(new Date()))
  const hearings = m.hearings || []
  async function run(key, work, failure) {
    setBusy(key)
    try {
      const updated = await work()
      if (updated) onChange(updated)
      return updated
    } catch (e) {
      addToast(getErrorMessage(e, failure), 'error')
      return null
    } finally {
      setBusy('')
    }
  }
  async function uploadAll(files) {
    setBusy('upload')
    let latest = null
    let failed = 0
    for (const f of files) { try { latest = await api.mediations.uploadDoc(m.id, f) } catch { failed += 1 } }
    if (latest) onChange(latest)
    setBusy('')
    return { latest, failed }
  }
  async function saveEdit(d) {
    if (!d.title.trim()) { addToast('Enter the mediation title', 'error'); return }
    if (await run('edit', () => api.mediations.update(m.id, { title: d.title.trim(), caseId: d.caseId }), 'Could not save the changes')) { setOpen(''); addToast('Mediation updated') }
  }
  async function saveUpdate(u) {
    const issue = validateUpdate({ hasHeld: held, ...u }, m.hearingDate)
    if (issue) { addToast(issue, 'error'); return }
    const done = await run('update', () => api.mediations.proceed(m.id, { mediatorName: held ? u.mediatorName.trim() : null, nextDate: u.nextDate || null, nextTime: u.nextTime || null, note: held ? u.note.trim() : null }), 'Could not save the update')
    if (done) { setOpen(''); addToast('Mediation updated') }
  }
  async function saveHearing(h, d) {
    const done = await run('hearing', () => api.mediations.updateHearing(m.id, h.id, { date: d.date, time: d.time, mediatorName: d.mediatorName.trim(), note: d.note.trim() }), 'Could not update the hearing')
    if (done) addToast('Hearing updated')
    return !!done
  }
  async function removeHearing(h) {
    const next = !disposed && h.date === m.hearingDate ? ' It is the next mediation date, so the mediation will have no next date.' : ''
    if (!(await confirmDialog({ message: `Delete the hearing on ${formatDisplayDate(h.date)}?${next}`, confirmLabel: 'Delete' }))) return
    if (await run('hearing', () => api.mediations.removeHearing(m.id, h.id), 'Could not delete the hearing')) addToast('Hearing deleted')
  }
  async function dispose(outcome, date, files) {
    if (!(await run('dispose', () => api.mediations.dispose(m.id, outcome, date), 'Could not mark the mediation as disposed off'))) return
    const word = outcome.toLowerCase()
    const failed = files.length ? (await uploadAll(files)).failed : 0
    setOpen('')
    addToast(failed ? `Mediation ${word}, but ${failed} document${failed === 1 ? '' : 's'} could not be uploaded. Add ${failed === 1 ? 'it' : 'them'} again from here.` : `Mediation ${word}${files.length ? ' and documents saved' : ''}`, failed ? 'error' : undefined)
  }
  async function reopen() {
    if (!(await confirmDialog({ message: 'Take this mediation back to pending?', confirmLabel: 'Reopen' }))) return
    if (await run('reopen', () => api.mediations.reopen(m.id), 'Could not reopen the mediation')) addToast('Mediation is pending again')
  }
  async function upload(files) {
    const { latest, failed } = await uploadAll(files)
    if (failed) addToast(`${failed} document${failed === 1 ? '' : 's'} could not be uploaded`, 'error')
    else if (latest) addToast(files.length === 1 ? 'Document uploaded' : 'Documents uploaded')
  }
  async function removeDoc(doc) {
    if (!(await confirmDialog(`Delete document "${doc.name}"?`))) return
    if (await run('remove', () => api.mediations.removeDoc(m.id, doc.id), 'Could not delete the document')) addToast('Document deleted')
  }
  async function remove() {
    if (!(await confirmDialog(`Delete the mediation "${m.title}"? Its hearings and documents are deleted too. The case stays.`))) return
    setBusy('delete')
    try {
      await api.mediations.remove(m.id)
      onDeleted(m.id)
      addToast('Mediation deleted')
    } catch (e) {
      addToast(getErrorMessage(e, 'Could not delete the mediation'), 'error')
      setBusy('')
    }
  }
  return (
    <Sheet title={m.title} tall onClose={onClose}>
      <View style={{ gap: 7 }}>
        <Badge dot label={mediationStatusText(m)} color={mediationTint(m)} />
        <Text variant="heading">{m.caseTitle || 'Not linked to a case'}</Text>
        <Text variant="small">{[m.caseNo, m.clientName, [m.court, m.district].filter(Boolean).join(', ')].filter(Boolean).join(' • ')}</Text>
      </View>
      <Card>
        <InfoGrid rows={[
          { label: 'Next mediation', value: !disposed && held ? formatDateTime(m.hearingDate, m.hearingTime) : '—' }, { label: 'Mediator', value: m.mediatorName || '—' }, { label: 'Case number', value: m.caseNo || '—' }, { label: 'Client', value: m.clientName || '—' },
          { label: 'Court', value: m.court || '—' }, { label: 'District', value: m.district || '—' }, { label: 'Disposed off on', value: disposed && m.disposedOn ? formatDisplayDate(m.disposedOn) : '' },
        ]} />
        <ButtonRow>
          <Button fill small icon="edit" title="Edit details" disabled={!!busy} onPress={() => setOpen('edit')} />
          {!disposed && reached && <Button fill small kind="gold" icon="calendar" title={held ? 'Update' : 'Add date'} disabled={!!busy} onPress={() => setOpen('update')} />}
        </ButtonRow>
        {!disposed && !reached && <Text variant="small">You can update this after the mediation date.</Text>}
      </Card>
      {!disposed && <Button kind="gold" title="Mark as Disposed Off" disabled={!!busy} onPress={() => setOpen('dispose')} />}
      <Section icon="calendar" title="Hearing History" summary={`${hearings.length} hearing${hearings.length === 1 ? '' : 's'}`}>
        {hearings.length === 0 && <Text variant="small">No hearing dates recorded yet.</Text>}
        {hearings.map(h => <HearingRow key={h.id} hearing={h} next={!disposed && h.date === m.hearingDate} disabled={!!busy} onSave={saveHearing} onDelete={removeHearing} />)}
      </Section>
      <FileSection title="Documents" multiple docs={m.documents || []} empty="No documents uploaded yet." upload="Add documents" busy={busy === 'upload'} disabled={!!busy} onPick={upload} onDelete={removeDoc} />
      <ButtonRow>
        {disposed && <Button fill small title="Reopen (back to pending)" busy={busy === 'reopen'} onPress={reopen} />}
        <Button fill small kind="danger" icon="trash" title="Delete mediation" busy={busy === 'delete'} onPress={remove} />
      </ButtonRow>
      {open === 'edit' && <EditSheet mediation={m} busy={busy === 'edit'} onSave={saveEdit} onClose={() => setOpen('')} />}
      {open === 'update' && <UpdateSheet mediation={m} busy={busy === 'update'} onSave={saveUpdate} onClose={() => setOpen('')} />}
      {open === 'dispose' && <DisposeSheet busy={busy === 'dispose' || busy === 'upload'} onSave={dispose} onClose={() => setOpen('')} />}
    </Sheet>
  )
}
