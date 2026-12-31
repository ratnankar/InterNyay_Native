import { useEffect, useRef, useState } from 'react'
import { APPLICATION_CHOICES, isValidCnr, isMiscCaseNo, resolveApplicationType, splitApplicationType } from '../../components/misc/miscUtils'
import { hasNamedDistricts, useDefaultCourt } from '../../constants/courts'
import { MISC_TYPE_MANUAL } from '../../constants/data'
import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { hasCorporatePanelClient } from '../../utils/caseClients'
import { cnrCaseTitle, cnrDetailToForm } from '../../utils/cnrPrefill'
import { formatDate } from '../../utils/dateUtils'
import { getErrorMessage } from '../../utils/errorMessages'
import { cleanCnr } from '../../utils/text'
import { Button, Choices, DateField, HearingDateField, InfoGrid, Input, Select, Sheet } from '../../ui'
import AddModeSheet from '../cases/CnrLookup'
import CourtFields from '../cases/CourtFields'
import { FileField } from './FileSection'
import { CasePick, ClientPick } from './RecordPick'

const blank = () => ({
  mode: 'EXISTING', caseId: null, linkedCaseId: null, clientId: null, caseTitle: '', caseNo: '', cnrNo: '', court: '', district: '', courtNo: '', building: '', floor: '',
  applicationChoice: '', applicationCustom: '', fileNo: null, filingDate: formatDate(new Date()), hearingDate: '',
})

function fetchedFields(detail, cnr, token) {
  const d = cnrDetailToForm(detail)
  const at = key => (d.court ? d[key] || '' : '')
  return {
    cnr: cleanCnr(cnr), token: detail.decisionDate || /dispos/i.test(detail.status || '') ? '' : token || '', caseTitle: cnrCaseTitle(detail) || '', caseNo: detail.caseNo || '',
    court: d.court || '', district: at('district'), courtNo: at('courtNo'), building: at('building'), floor: at('floor'), filingDate: detail.filingDate || '', hearingDate: detail.nextHearing || '',
  }
}

function formFields(next, f) {
  const { court, district, courtNo, building, floor } = next
  return { caseTitle: next.caseTitle || f.caseTitle, caseNo: next.caseNo || f.caseNo, filingDate: next.filingDate || f.filingDate, hearingDate: next.hearingDate || f.hearingDate, ...(court ? { court, district, courtNo, building, floor } : {}) }
}

function openingForm(initial) {
  const form = blank()
  if (!initial) return form
  const { detail } = initial
  const type = isMiscCaseNo(detail.caseNo) ? String(detail.caseType || '').trim() : ''
  const { choice, custom } = type ? splitApplicationType(type) : { choice: '', custom: '' }
  return { ...form, ...formFields(fetchedFields(detail, detail.cnr, ''), form), mode: 'NEW', cnrNo: detail.cnr, applicationChoice: choice, applicationCustom: custom }
}

export default function AddApplication({ initial, onClose, onCreated }) {
  const { cases, clients, setCases, bumpHearings, addToast, setShowAddClient } = useApp()
  const preferred = useDefaultCourt()
  const [form, setForm] = useState(() => openingForm(initial))
  const [files, setFiles] = useState([])
  const [saving, setSaving] = useState(false)
  const [looking, setLooking] = useState('')
  const [fetched, setFetched] = useState(() => (initial ? fetchedFields(initial.detail, initial.detail.cnr, initial.token) : null))
  const [nextFileNo, setNextFileNo] = useState('')
  const start = useRef(JSON.stringify(form))
  const asked = useRef(initial ? cleanCnr(initial.detail.cnr) : '')
  const prefilled = useRef(false)
  const waiting = useRef(null)
  const set = patch => setForm(f => ({ ...f, ...patch }))
  const isNew = form.mode === 'NEW'
  const chosenCase = cases.find(c => Number(c.id) === Number(form.caseId))
  const panelClient = hasCorporatePanelClient(clients.filter(c => Number(c.id) === Number(form.clientId)))
  const fileNo = form.fileNo ?? (panelClient ? '' : nextFileNo)

  useEffect(() => {
    let alive = true
    api.cases.fileNumbers().then(res => { if (alive && res?.nextNumber) setNextFileNo(String(res.nextNumber)) }).catch(() => {})
    return () => { alive = false }
  }, [])
  const type = resolveApplicationType(form.applicationChoice, form.applicationCustom)

  useEffect(() => {
    if (prefilled.current || !preferred.ready || !preferred.court) return
    prefilled.current = true
    if (form.court) return
    const filled = { ...form, court: preferred.court, district: preferred.district }
    start.current = JSON.stringify(filled)
    setForm(filled)
  }, [preferred.ready, preferred.court, preferred.district])
  useEffect(() => {
    if (!waiting.current) return
    const fresh = clients.find(c => !waiting.current.has(Number(c.id)))
    if (fresh) { waiting.current = null; set({ clientId: Number(fresh.id) }) }
  }, [clients])

  function addClient() {
    waiting.current = new Set(clients.map(c => Number(c.id)))
    setShowAddClient('fromMisc')
  }
  function changeCnr(value) {
    const next = cleanCnr(value)
    setForm(f => {
      const patch = { cnrNo: value }
      if (fetched && next !== fetched.cnr) {
        if (f.caseTitle === fetched.caseTitle) patch.caseTitle = ''
        if (f.caseNo === fetched.caseNo) patch.caseNo = ''
        if (fetched.filingDate && f.filingDate === fetched.filingDate) patch.filingDate = formatDate(new Date())
        if (f.hearingDate === fetched.hearingDate) patch.hearingDate = ''
        if (fetched.court && f.court === fetched.court && f.district === fetched.district) Object.assign(patch, { court: preferred.court || '', district: preferred.court ? preferred.district : '', courtNo: '', building: '', floor: '' })
      }
      return { ...f, ...patch }
    })
    if (fetched && next !== fetched.cnr) setFetched(null)
    if (next !== asked.current) asked.current = ''
    if (isValidCnr(next) && next !== asked.current && next !== fetched?.cnr) { asked.current = next; setLooking(next) }
  }
  function onFetched(detail, token) {
    const next = fetchedFields(detail, looking, token)
    setForm(f => ({ ...f, ...formFields(next, f) }))
    setFetched(next)
    setLooking('')
  }
  function problem() {
    if (!isNew && !form.caseId) return 'Choose the case the application is filed in'
    if (isNew) {
      if (!form.clientId) return 'Choose the client or add a new one'
      if (!form.caseTitle.trim()) return 'Enter the case title'
      if (form.cnrNo.trim() && !isValidCnr(form.cnrNo)) return 'The CNR number must be 16 characters'
      if (!form.court) return 'Choose the court'
      if (hasNamedDistricts(form.court) && !form.district) return 'Choose the district'
    }
    if (!form.applicationChoice) return 'Choose the application, or pick "Other" and write its name'
    return type ? '' : 'Type the name of the application'
  }
  async function addNewCase(app) {
    try {
      const res = await api.cases.list({ search: form.caseNo.trim() || form.caseTitle.trim(), size: 10 })
      const found = (Array.isArray(res) ? res : res?.content || []).find(c => Number(c.id) === Number(app.caseId))
      if (found) setCases(prev => (prev.some(c => Number(c.id) === Number(found.id)) ? prev : [...prev, { ...found, documents: found.documents || [] }]))
    } catch {}
  }
  async function save() {
    const issue = problem()
    if (issue) { addToast(issue, 'error'); return }
    setSaving(true)
    const lookupToken = isNew && fetched?.cnr === cleanCnr(form.cnrNo) ? fetched.token : ''
    let app
    try {
      const own = value => (isNew ? value : null)
      app = await api.miscApplications.create({
        caseMode: form.mode, caseId: isNew ? null : form.caseId, clientId: own(form.clientId), caseTitle: own(form.caseTitle.trim()), caseNo: own(form.caseNo.trim() || null), cnrNo: own(form.cnrNo.trim() || null), fileNo: own(fileNo.trim() || null), lookupToken: lookupToken || null,
        court: own(form.court), district: own(form.district), courtNo: own(form.courtNo || null), building: own(form.building || null), floor: own(form.floor || null), linkedCaseId: own(form.linkedCaseId),
        applicationType: type, filingDate: form.filingDate || null, hearingDate: form.hearingDate || null,
      })
    } catch (e) {
      setSaving(false)
      addToast(getErrorMessage(e, 'Could not add the application'), 'error')
      return
    }
    let note = ''
    if (files.length) {
      try { app = await api.miscApplications.uploadDoc(app.id, files[0], 'APPLICATION') } catch { note = 'Application added, but the file could not be uploaded. Open it to add it again.' }
    }
    if (isNew) await addNewCase(app)
    if (form.hearingDate || lookupToken) bumpHearings(app.caseId)
    if (isNew && app.portalSynced && !(lookupToken && app.hearings?.length)) {
      try {
        await api.cases.refreshHearing(app.caseId)
        app = await api.miscApplications.get(app.id)
        bumpHearings(app.caseId)
      } catch {
        note = note || 'Application added, but eCourts could not be read now. Use Refresh in its hearing history to try again.'
      }
    }
    setSaving(false)
    onCreated(app)
    addToast(note || 'Application added', note ? 'error' : undefined)
  }

  return (
    <Sheet title="Add Application" tall onClose={onClose} onSave={save} dirty={JSON.stringify(form) !== start.current || files.length > 0}
      footer={<><Button fill title="Cancel" disabled={saving} onPress={onClose} /><Button fill kind="gold" title="Add Application" busy={saving} onPress={save} /></>}>
      <Choices options={[{ value: 'EXISTING', label: 'Existing case' }, { value: 'NEW', label: 'New application' }]} value={form.mode} onChange={mode => set({ mode })} />
      {!isNew && <CasePick required value={form.caseId} onChange={caseId => set({ caseId, hearingDate: '' })} hint={cases.length ? '' : 'You have no cases yet. Use New application to add the application with its case.'} />}
      {!isNew && !!chosenCase && <InfoGrid rows={[{ label: 'File number', value: chosenCase.fileNo || '—', wide: true }]} />}
      {isNew && (
        <>
          <ClientPick required value={form.clientId} onChange={clientId => set({ clientId })} />
          <Button small icon="plus" title="Add Client" onPress={addClient} />
          <Input label="CNR number" value={form.cnrNo} onChange={changeCnr} maxLength={24} placeholder="16-character CNR" autoCapitalize="characters" autoCorrect={false} hint={fetched ? 'Details taken from eCourts. Check them before adding.' : 'The case details are read from eCourts once the CNR is complete.'} />
          <Input label="Case title" required multiline rows={2} value={form.caseTitle} onChange={caseTitle => set({ caseTitle })} maxLength={500} placeholder="e.g. Ramesh Kumar vs State" />
          <Input label="Case number" value={form.caseNo} onChange={caseNo => set({ caseNo })} maxLength={255} placeholder="e.g. CC 1234/2026" />
          <Input label="File number" value={fileNo} onChange={v => set({ fileNo: v })} maxLength={255} placeholder="No file number" hint={panelClient ? 'Type the file number of this client.' : 'Next free number. Change it, or leave it empty for none.'} />
          <CasePick label="Linked case (optional)" value={form.linkedCaseId} onChange={linkedCaseId => set({ linkedCaseId })} />
          <CourtFields form={form} patch={set} />
        </>
      )}
      <Select label="Application" required value={form.applicationChoice} onChange={applicationChoice => set({ applicationChoice })} options={APPLICATION_CHOICES} placeholder="Select application" />
      {form.applicationChoice === MISC_TYPE_MANUAL && <Input label="Application name" required value={form.applicationCustom} onChange={applicationCustom => set({ applicationCustom })} maxLength={255} placeholder="Type the application name…" />}
      <DateField label="Filing date" value={form.filingDate} onChange={filingDate => set({ filingDate })} />
      <HearingDateField label="Next hearing date" value={form.hearingDate} caseId={isNew ? null : form.caseId} onChange={hearingDate => set({ hearingDate })} />
      <FileField label="Application file" files={files} onChange={setFiles} />
      {!!looking && (
        <AddModeSheet key={looking} initialCnr={looking} hasCnr={cnr => cases.some(c => cleanCnr(c.cnrNo) === cnr)} onFetched={onFetched} onManual={() => setLooking('')} onClose={() => setLooking('')}
          onFailed={(_, message) => { addToast(`${message || 'Could not fetch the case from eCourts'}. Fill in the case details manually.`, 'error'); setLooking('') }} />
      )}
    </Sheet>
  )
}
