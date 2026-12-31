import { useState } from 'react'
import { View } from 'react-native'
import { APPLICATION_CHOICES, isDisposed, isValidCnr, resolveApplicationType, splitApplicationType, statusText } from '../../components/misc/miscUtils'
import { hasNamedDistricts, useCourts } from '../../constants/courts'
import { MISC_OUTCOMES, MISC_TYPE_MANUAL } from '../../constants/data'
import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDate, formatDisplayDate } from '../../utils/dateUtils'
import { getErrorMessage } from '../../utils/errorMessages'
import { miscShareFields } from '../../utils/shareText'
import { Badge, Button, ButtonRow, Card, Chips, DateField, Field, InfoGrid, Input, Row, Select, Sheet, Text } from '../../ui'
import CourtFields from '../cases/CourtFields'
import ShareButton from '../cases/ShareSheet'
import { applicationTint } from './cards'
import FileSection, { FileField } from './FileSection'
import { MiscHearingPanel } from './MiscHearings'
import { CasePick, ClientPick } from './RecordPick'

const cnrOf = v => String(v || '').replace(/[\s-]/g, '').toUpperCase()

function EditForm({ app, busy, onSave, onClose }) {
  const own = !!app.caseCreatedHere
  const { choice, custom } = splitApplicationType(app.applicationType)
  const [d, setD] = useState({
    applicationChoice: choice, applicationCustom: custom, filingDate: app.filingDate || '', caseId: Number(app.caseId), clientId: app.clientId ? Number(app.clientId) : null, caseTitle: app.caseTitle || '', caseNo: app.caseNo || '', fileNo: app.fileNo || '',
    cnrNo: app.cnrNo || '', court: app.court || '', district: app.district || '', courtNo: app.courtNo || '', building: app.building || '', floor: app.floor || '',
  })
  const [start] = useState(() => JSON.stringify(d))
  const set = patch => setD(p => ({ ...p, ...patch }))
  return (
    <Sheet title="Edit application" tall onClose={onClose} onSave={() => onSave(d)} dirty={JSON.stringify(d) !== start} footer={<><Button fill title="Cancel" disabled={busy} onPress={onClose} /><Button fill kind="gold" title="Save changes" busy={busy} onPress={() => onSave(d)} /></>}>
      <Select label="Application" value={d.applicationChoice} onChange={applicationChoice => set({ applicationChoice })} options={APPLICATION_CHOICES} />
      {d.applicationChoice === MISC_TYPE_MANUAL && <Input label="Application name" value={d.applicationCustom} onChange={applicationCustom => set({ applicationCustom })} maxLength={255} />}
      <DateField label="Filing date" value={d.filingDate} onChange={filingDate => set({ filingDate })} />
      {!own && <CasePick required value={d.caseId} onChange={caseId => set({ caseId })} />}
      {own && (
        <>
          <ClientPick required value={d.clientId} onChange={clientId => set({ clientId })} />
          <Input label="Case title" required multiline rows={2} value={d.caseTitle} onChange={caseTitle => set({ caseTitle })} maxLength={500} />
          <Input label="Case number" value={d.caseNo} onChange={caseNo => set({ caseNo })} maxLength={255} placeholder="e.g. CC 1234/2026" />
          <Input label="File number" value={d.fileNo} onChange={fileNo => set({ fileNo })} maxLength={255} placeholder="No file number" />
          <Input label="CNR number" required={!!app.portalSynced} value={d.cnrNo} onChange={cnrNo => set({ cnrNo })} maxLength={24} placeholder="16-character CNR" autoCapitalize="characters" autoCorrect={false} />
          <CourtFields form={d} patch={set} />
        </>
      )}
    </Sheet>
  )
}

function DisposeSheet({ busy, onSave, onClose }) {
  const [outcome, setOutcome] = useState('')
  const [date, setDate] = useState(formatDate(new Date()))
  const [files, setFiles] = useState([])
  return (
    <Sheet title="Dispose off this application" onClose={onClose} footer={<><Button fill title="Cancel" disabled={busy} onPress={onClose} /><Button fill kind="gold" title="Dispose Off" busy={busy} disabled={!outcome} onPress={() => onSave(outcome, date, files[0])} /></>}>
      <Field label="How was the application disposed off?" required><Chips options={MISC_OUTCOMES} value={outcome} onChange={setOutcome} /></Field>
      <DateField label="Disposed off on" value={date} onChange={setDate} />
      <FileField label="Order (optional)" files={files} onChange={setFiles} hint="The order can also be uploaded later from this window." />
    </Sheet>
  )
}

export default function ApplicationSheet({ app, onChange, onDeleted, onClose }) {
  useCourts()
  const { addToast, bumpHearings, setCases } = useApp()
  const [busy, setBusy] = useState('')
  const [open, setOpen] = useState('')
  const [linking, setLinking] = useState(false)
  const disposed = isDisposed(app)
  const own = !!app.caseCreatedHere
  const portal = !!app.portalSynced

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
  async function refreshCase(updated) {
    try {
      const res = await api.cases.list({ search: updated.caseNo || updated.caseTitle, size: 10 })
      const found = (Array.isArray(res) ? res : res?.content || []).find(c => Number(c.id) === Number(updated.caseId))
      if (found) setCases(prev => prev.map(c => (Number(c.id) === Number(found.id) ? { ...found, documents: found.documents || c.documents || [] } : c)))
    } catch {}
  }
  async function fromEcourts(updated) {
    setBusy('ecourts')
    try {
      const res = await api.cases.refreshHearing(updated.caseId)
      onChange(await api.miscApplications.get(updated.id))
      bumpHearings(updated.caseId)
      addToast(res?.message || 'Hearing history updated from eCourts')
    } catch (e) {
      addToast(getErrorMessage(e, 'Could not read the hearing history from eCourts, use Refresh in the hearing history to try again'), 'error')
    } finally {
      setBusy('')
    }
  }
  async function saveEdit(d) {
    const applicationType = resolveApplicationType(d.applicationChoice, d.applicationCustom)
    const issue = !applicationType ? 'Choose or type the application'
      : !own ? (d.caseId ? '' : 'Choose the case the application is filed in')
        : !d.clientId ? 'Choose the client' : !d.caseTitle.trim() ? 'Enter the case title' : portal && !d.cnrNo.trim() ? 'Enter the 16-character CNR number'
          : d.cnrNo.trim() && !isValidCnr(d.cnrNo) ? 'The CNR number must be 16 characters' : !d.court ? 'Choose the court' : hasNamedDistricts(d.court) && !d.district ? 'Choose the district' : ''
    if (issue) { addToast(issue, 'error'); return }
    const updated = await run('save', () => api.miscApplications.update(app.id, {
      applicationType, filingDate: d.filingDate || null, hearingDate: app.hearingDate || null,
      ...(own ? { caseTitle: d.caseTitle.trim(), caseNo: d.caseNo.trim(), fileNo: d.fileNo.trim(), cnrNo: d.cnrNo.trim(), clientId: d.clientId, court: d.court, district: d.district, courtNo: d.courtNo || '', building: d.building || '', floor: d.floor || '' } : { caseId: d.caseId }),
    }), 'Could not save the changes')
    if (!updated) return
    setOpen('')
    if (own) await refreshCase(updated)
    if (Number(updated.caseId) !== Number(app.caseId) || own) bumpHearings(updated.caseId)
    addToast('Application updated')
    if (own && updated.portalSynced && (!portal || cnrOf(updated.cnrNo) !== cnrOf(app.cnrNo))) await fromEcourts(updated)
  }
  async function link(caseId) {
    const updated = await run('link', () => api.miscApplications.linkCase(app.id, caseId), 'Could not link the application')
    if (!updated) return
    setLinking(false)
    bumpHearings(caseId || app.linkedCaseId)
    addToast(caseId ? 'Linked to the case' : 'Link removed')
  }
  async function dispose(outcome, date, order) {
    const updated = await run('dispose', () => api.miscApplications.dispose(app.id, date, outcome), 'Could not mark the application as disposed off')
    if (!updated) return
    if (order) {
      const saved = await run('dispose', () => api.miscApplications.uploadDoc(app.id, order, 'ORDER'), 'Marked as disposed off, but the order could not be uploaded. Add it again from here.')
      if (saved) addToast(`Application ${outcome.toLowerCase()} and order saved`)
    } else addToast(`Application ${outcome.toLowerCase()}`)
    setOpen('')
  }
  async function reopen() {
    if (!(await confirmDialog({ message: 'Take this application back to pending?', confirmLabel: 'Reopen' }))) return
    if (await run('reopen', () => api.miscApplications.reopen(app.id), 'Could not reopen the application')) addToast('Application is pending again')
  }
  async function upload(files, role, done) {
    let ok = null
    for (const file of files) ok = (await run(`upload-${role}`, () => api.miscApplications.uploadDoc(app.id, file, role), 'Upload failed — document not saved')) || ok
    if (ok) addToast(done)
  }
  async function removeDoc(doc) {
    if (!(await confirmDialog(`Delete document "${doc.name}"?`))) return
    if (await run('remove', () => api.miscApplications.removeDoc(app.id, doc.id), 'Could not delete the document')) addToast('Document deleted')
  }
  async function remove() {
    if (!(await confirmDialog(`Delete the application "${app.applicationType}"? Its documents are deleted too. The case stays.`))) return
    setBusy('delete')
    try {
      await api.miscApplications.remove(app.id)
      bumpHearings(app.caseId)
      onDeleted(app.id)
      addToast('Application deleted')
    } catch (e) {
      addToast(getErrorMessage(e, 'Could not delete the application'), 'error')
      setBusy('')
    }
  }
  const date = v => (v ? formatDisplayDate(v) : '—')
  return (
    <Sheet title={app.applicationType} tall onClose={onClose} headerRight={<ShareButton title={app.caseTitle} getFields={() => miscShareFields(app)} />}>
      <View style={{ gap: 7 }}>
        <Badge dot label={statusText(app)} color={applicationTint(app)} />
        <Text variant="heading">{app.caseTitle}</Text>
        <Text variant="small">{[app.caseNo, app.clientName, [app.court, app.district].filter(Boolean).join(', ')].filter(Boolean).join(' • ')}</Text>
      </View>
      <Card>
        <InfoGrid rows={[
          { label: 'Filing date', value: date(app.filingDate) }, { label: 'Next hearing', value: date(app.hearingDate) }, { label: 'Case number', value: app.caseNo || '—' }, { label: 'File number', value: app.fileNo || '—' }, { label: 'Client', value: app.clientName || '—' },
          { label: 'Court', value: app.court || '—' }, { label: 'District', value: app.district || '—' },
          { label: 'CNR number', value: app.cnrNo || '—', wide: true, mono: true }, { label: 'Court No.', wide: true, value: app.courtNo ? [`Court No. ${app.courtNo}`, app.building, app.floor].filter(Boolean).join(', ') : '—' },
          { label: 'Disposed off on', value: disposed && app.disposedOn ? date(app.disposedOn) : '' }, { label: 'Cause list no.', value: portal && app.causeListNo != null && app.listingDate === app.hearingDate ? app.causeListNo : '' },
        ]} />
        <Button small icon="edit" title="Edit details" busy={busy === 'ecourts'} onPress={() => setOpen('edit')} />
      </Card>
      {!!(portal || own) && (
        <Card>
          <Text variant="heading">Linked case</Text>
          {app.linkedCaseId && !linking ? <View><Text variant="strong">{app.linkedCaseTitle}</Text><Text variant="small">{app.linkedCaseNo || '—'}</Text></View> : !linking && <Text variant="small">Not linked to a case yet.</Text>}
          {linking && <CasePick value={null} disabled={busy === 'link'} onChange={id => { if (id) link(id) }} />}
          <Row>
            {linking ? <Button small title="Cancel" onPress={() => setLinking(false)} /> : <Button small title={app.linkedCaseId ? 'Replace' : 'Add case'} onPress={() => setLinking(true)} />}
            {!!app.linkedCaseId && !linking && <Button small title="Unlink" busy={busy === 'link'} onPress={() => link(null)} />}
          </Row>
        </Card>
      )}
      {!disposed && <Button kind="gold" title="Mark as Disposed Off" onPress={() => setOpen('dispose')} />}
      <MiscHearingPanel app={app} onChange={onChange} />
      {disposed && <FileSection title="Order" docs={app.orderDocument ? [app.orderDocument] : []} empty="No order uploaded yet." upload={app.orderDocument ? 'Replace order' : 'Upload order'} busy={busy === 'upload-ORDER'} onPick={f => upload(f.slice(0, 1), 'ORDER', 'Order uploaded')} onDelete={removeDoc} />}
      <FileSection title="Application file" docs={app.applicationDocument ? [app.applicationDocument] : []} empty="No application file uploaded yet." upload={app.applicationDocument ? 'Replace file' : 'Upload application'} busy={busy === 'upload-APPLICATION'} onPick={f => upload(f.slice(0, 1), 'APPLICATION', 'Application uploaded')} onDelete={removeDoc} />
      <FileSection title="Additional documents" icon="folders" multiple docs={app.additionalDocuments || []} empty="No additional documents." upload="Add documents" busy={busy === 'upload-ADDITIONAL'} onPick={f => upload(f, 'ADDITIONAL', f.length === 1 ? 'Document uploaded' : 'Documents uploaded')} onDelete={removeDoc} />
      <ButtonRow>
        {disposed && <Button fill small title="Reopen (back to pending)" busy={busy === 'reopen'} onPress={reopen} />}
        <Button fill small kind="danger" icon="trash" title="Delete application" busy={busy === 'delete'} onPress={remove} />
      </ButtonRow>
      {open === 'edit' && <EditForm app={app} busy={busy === 'save'} onSave={saveEdit} onClose={() => setOpen('')} />}
      {open === 'dispose' && <DisposeSheet busy={busy === 'dispose'} onSave={dispose} onClose={() => setOpen('')} />}
    </Sheet>
  )
}
