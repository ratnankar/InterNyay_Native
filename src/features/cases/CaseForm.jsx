import { useEffect, useMemo, useRef, useState } from 'react'
import { View } from 'react-native'
import { isMiscCaseNo } from '../../components/misc/miscUtils'
import { CASE_NATURES, caseTypeOptions, composeCaseTitle, isNiAct138Complaint, isPoliceChallan, PARTY_SIDES, reliefOptions, sideSubType } from '../../constants/caseCatalog'
import { isJuvenileBoard, useCourts, useDefaultCourt } from '../../constants/courts'
import { CASE_STATUS_OPTIONS, CHEQUE_BOUNCE_REASONS, DISPOSAL_OUTCOMES, STATUS_COLORS, WITHDRAWN_STATUS } from '../../constants/data'
import { useApp } from '../../context/AppContext'
import usePoliceDirectory from '../../hooks/usePoliceDirectory'
import { hasCorporatePanelClient } from '../../utils/caseClients'
import { partySubText, toFormParty } from '../../utils/caseParties'
import { relationText } from '../../utils/clientMatch'
import { cnrCaseTitle, cnrDetailToForm } from '../../utils/cnrPrefill'
import { buildStationIndex } from '../../utils/policeDirectory'
import { plural } from '../../utils/text'
import { indianPhoneError } from '../../utils/validators'
import { Badge, Button, ButtonRow, Card, Chips, DateField, Field, HearingDateField, Input, Loading, Notice, readable, Row, SearchBar, Segmented, Select, Sheet, Text, useColors } from '../../ui'
import CaseFees, { Money } from './CaseFees'
import AddModeSheet from './CnrLookup'
import CourtFields from './CourtFields'
import { FileNumberField } from './FileNumbers'

function PoliceStationField({ value, onChange }) {
  const { directory, error } = usePoliceDirectory()
  const options = useMemo(() => buildStationIndex(directory).map(e => ({ value: e.station, label: `PS ${e.station}`, note: `${e.district} District · ${e.subDivision} Sub-Division` })), [directory])
  return <Select label="Police Station" value={value} onChange={onChange} options={options} allowCustom clearable placeholder="Choose or type a station" hint={error && !directory ? 'The police directory could not be loaded — type the station name.' : ''} />
}

function PartySheet({ title, partyLabel, note, initial, onSave, onClose }) {
  const [v, setV] = useState({ name: initial?.name || '', fatherName: initial?.fatherName || '', address: initial?.address || '', phone: initial?.phone || '' })
  const [error, setError] = useState('')
  const set = key => value => { setV(p => ({ ...p, [key]: value })); setError('') }
  function save() {
    if (!v.name.trim()) { setError(`Enter the name of the ${partyLabel || 'party'}`); return }
    const problem = indianPhoneError(v.phone, { label: 'phone number' })
    if (problem) { setError(problem); return }
    onSave(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()])))
  }
  return (
    <Sheet title={title} subtitle={partyLabel} onClose={onClose} footer={<><Button fill title="Cancel" onPress={onClose} /><Button fill kind="gold" title="Save Details" onPress={save} /></>}>
      {!!note && <Text variant="small">{note}</Text>}
      <Input label="Name" required value={v.name} onChange={set('name')} maxLength={200} placeholder="Full name" autoFocus={!initial} />
      <Input label="Father's Name" value={v.fatherName} onChange={set('fatherName')} maxLength={255} placeholder="Father's full name" />
      <Input label="Address" multiline value={v.address} onChange={set('address')} maxLength={500} placeholder="Full address" />
      <Input label="Phone Number" value={v.phone} onChange={set('phone')} maxLength={16} keyboardType="phone-pad" placeholder="+91 XXXXX XXXXX" />
      {!!error && <Notice tone="error">{error}</Notice>}
    </Sheet>
  )
}

function ClientSearchSheet({ onClose }) {
  const c = useColors()
  const { clients, caseClients, selectClient, setShowAddClient } = useApp()
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const chosen = new Set(caseClients.map(x => Number(x.id)))
  const matches = x => [x.name, x.relationName, x.email, ...(x.otherNames || [])].some(v => v?.toLowerCase().includes(q)) || x.whatsappPhone?.includes(q) || x.additionalPhone?.includes(q)
  const free = clients.filter(x => !chosen.has(Number(x.id))).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || Number(b.id) - Number(a.id))
  const list = q ? free.filter(matches).slice(0, 8) : free.slice(0, 5)
  const empty = q ? (clients.some(x => chosen.has(Number(x.id)) && matches(x)) ? 'This client is already added to the case.' : 'Client not found. Use Add Client to add them as a new client.')
    : clients.length ? 'All your clients are already added to this case. Use Add Client to add a new one.' : 'No clients yet. Use Add Client to add your first client.'
  const choose = x => { selectClient(x); onClose() }
  return (
    <Sheet title="Select Client" onClose={onClose} tall>
      <SearchBar value={query} onChange={setQuery} placeholder="Search by name, email or phone" autoFocus />
      <Button icon="plus" title="Add Client" onPress={() => { onClose(); setShowAddClient('fromCase') }} />
      {!q && list.length > 0 && <Text variant="label">Recently added clients</Text>}
      {list.length === 0 && <Text color={c.muted}>{empty}</Text>}
      {list.map(x => (
        <Card key={x.id} onPress={() => choose(x)} label={`Select ${x.name}`}>
          <Row><View style={{ flex: 1 }}><Text variant="strong">{x.name}</Text><Text variant="small">{[relationText(x), x.email].filter(Boolean).join(' · ')}</Text></View><Text variant="smallStrong" color={c.goldText}>Select</Text></Row>
        </Card>
      ))}
    </Sheet>
  )
}

function Person({ name, badge, note, actions }) {
  return (
    <Card>
      <Row wrap gap={8}><Text variant="strong">{name}</Text>{badge && <Badge label={badge} />}</Row>
      {!!note && <Text variant="small">{note}</Text>}
      <ButtonRow>{actions.filter(Boolean).map(([title, onPress, kind]) => <Button key={title} small title={title} kind={kind} onPress={onPress} />)}</ButtonRow>
    </Card>
  )
}

function OurSide({ label }) {
  const { caseClients, removeCaseClient, unmarkCaseClient, newCaseForm: form, setNewCaseForm: setForm, startMarkAsClient } = useApp()
  const [open, setOpen] = useState('')
  const others = form.nonClients
  const save = d => {
    setForm(f => ({ ...f, nonClients: open === 'new' ? [...f.nonClients, { ...toFormParty(d), subType: sideSubType(f.clientSide, f.caseNature) }] : f.nonClients.map(n => (n.key === open ? { ...n, ...d } : n)) }))
    setOpen('')
  }
  return (
    <>
      {caseClients.map(cl => (
        <Person key={cl.id} name={form.clientCaseNames?.[cl.id] || cl.name} note={[cl.email, form.clientCaseNames?.[cl.id] && `Saved as ${cl.name} in your clients`].filter(Boolean).join('\n')}
          actions={[form.markedParties?.[cl.id] && ['Not a client', () => unmarkCaseClient(cl.id)], ['Remove', () => removeCaseClient(cl.id), 'danger']]} />
      ))}
      {others.map(n => (
        <Person key={n.key} name={n.name} badge="Not a client" note={partySubText(n) || 'Not saved in your clients'}
          actions={[['Mark as client', () => startMarkAsClient(n)], ['Edit', () => setOpen(n.key)], ['Remove', () => setForm(f => ({ ...f, nonClients: f.nonClients.filter(x => x.key !== n.key) })), 'danger']]} />
      ))}
      <ButtonRow>
        <Button fill small icon="plus" title={caseClients.length ? 'Another client' : 'Client'} onPress={() => setOpen('client')} />
        <Button fill small icon="plus" title="Non-client" onPress={() => setOpen('new')} />
      </ButtonRow>
      <Text variant="small">A client is saved in your clients. A non-client is only on this case.</Text>
      {open === 'client' && <ClientSearchSheet onClose={() => setOpen('')} />}
      {!!open && open !== 'client' && <PartySheet title="Non-client Details" partyLabel={label} note="Not saved in your clients. You can mark them as a client later." initial={others.find(n => n.key === open)} onClose={() => setOpen('')} onSave={save} />}
    </>
  )
}

function TheirSide({ label }) {
  const { newCaseForm: form, setNewCaseForm: setForm } = useApp()
  const [open, setOpen] = useState('')
  const save = d => {
    setForm(f => ({ ...f, opponents: open === 'new' ? [...f.opponents, toFormParty(d)] : f.opponents.map(o => (o.key === open ? { ...o, ...d } : o)) }))
    setOpen('')
  }
  return (
    <>
      {form.opponents.map(o => (
        <Person key={o.key} name={o.name} note={partySubText(o) || 'No other details'} actions={[['Edit', () => setOpen(o.key)], ['Remove', () => setForm(f => ({ ...f, opponents: f.opponents.filter(x => x.key !== o.key) })), 'danger']]} />
      ))}
      <Button small icon="plus" title={form.opponents.length ? 'Add another opponent' : 'Add opposite party'} onPress={() => setOpen('new')} />
      {!!open && <PartySheet title="Opposite Party Details" partyLabel={label} initial={form.opponents.find(o => o.key === open)} onClose={() => setOpen('')} onSave={save} />}
    </>
  )
}

function Parties() {
  const { newCaseForm: form, setNewCaseForm: setForm, caseClients, changeClientSide, editingCaseId, cases } = useApp()
  const byCnr = form.addMode === 'CNR'
  const optional = (!editingCaseId && byCnr) || (!!editingCaseId && cases.find(c => c.id === editingCaseId)?.clientId == null)
  const courtTitle = byCnr ? cnrCaseTitle(form.cnrDetail) : ''
  const auto = courtTitle || composeCaseTitle({
    clientSide: form.clientSide,
    ourNames: [...caseClients.map(c => c.name), ...form.nonClients.map(n => n.name)],
    opposingNames: form.opponents.map(o => o.name),
    withState: isPoliceChallan(form.reliefSought),
  })
  const edited = !!form.titleEdited
  const title = edited ? form.title : auto
  return (
    <>
      <Segmented label="Our client is the" options={PARTY_SIDES} value={form.clientSide} onChange={changeClientSide} />
      {PARTY_SIDES.map((p, i) => {
        const ours = form.clientSide === p.value
        return (
          <View key={p.value} style={{ gap: 10 }}>
            {i === 1 && <Text variant="heading" center>v.</Text>}
            <Field label={p.label} required={!optional} side={`${ours ? 'our client' : 'opposite parties'}${optional ? ', optional' : ''}`}>
              {ours ? <OurSide label={p.label} /> : <TheirSide label={p.label} />}
            </Field>
          </View>
        )
      })}
      <Input label="Case title" multiline rows={2} maxLength={500} value={title} placeholder="Case title"
        hint={edited ? 'Edited by you' : courtTitle ? 'Taken from eCourts, you can edit it' : 'Made from the names above, you can edit it'}
        onChange={v => setForm(f => ({ ...f, title: v, titleEdited: true }))}
        onBlur={() => { if (edited && !title.trim()) setForm(f => ({ ...f, title: '', titleEdited: false })) }} />
      {edited && <Button small title={courtTitle ? 'Use eCourts title' : 'Use auto title'} onPress={() => setForm(f => ({ ...f, title: '', titleEdited: false }))} />}
    </>
  )
}

function CnrSummary({ form }) {
  const d = form.cnrDetail
  if (form.addMode !== 'CNR' || !d) return <Text variant="small">Fill in the case details. The hearing dates and orders of a case added by hand are not brought in; add the case by CNR to get them from eCourts.</Text>
  const side = (names, advocates) => `${names.join(', ') || '—'}${advocates.length ? ` (Advocate: ${advocates.join(', ')})` : ''}`
  return (
    <>
      <Notice tone="success">{`Details taken from eCourts for CNR ${form.cnrNo}. Check them; adding a client is optional. ${plural(d.hearingCount, 'hearing date', 'hearing dates')} and ${plural(d.orderCount, 'order', 'orders')} are added when you save the case; the order PDFs are downloaded in the background.`}</Notice>
      {(d.petitioners.length > 0 || d.respondents.length > 0) && <Text variant="small">Petitioner: {side(d.petitioners, d.petitionerAdvocates)}{'\n'}Respondent: {side(d.respondents, d.respondentAdvocates)}</Text>}
      {!!isMiscCaseNo(d.caseNo) && <Notice>This is a misc. application with its own CNR. It will be added to Misc. Applications, not to Cases, and updates from eCourts like a case.</Notice>}
      {d.status !== 'Pending' && <Notice tone="warn">{`eCourts shows this case as ${d.status}; it is added with that status.`}</Notice>}
    </>
  )
}

function Form({ stage }) {
  const colors = useColors()
  const {
    setShowAddCase, newCaseForm: form, setNewCaseForm: setForm, remapClientSubTypes, handleSaveCase,
    editingCaseId, resetCaseModal, isAssociate, caseClients,
  } = useApp()
  useCourts()
  const preferred = useDefaultCourt()
  const auto = useRef(false)
  const filled = useRef(false)
  const [saving, setSaving] = useState(false)
  const editing = !!editingCaseId
  const set = key => value => setForm(f => ({ ...f, [key]: value }))

  const { fileSeq: _, ...rest } = form
  const signature = JSON.stringify({ form: rest, clients: caseClients.map(c => c.id) })
  const baseline = useRef(signature)
  useEffect(() => { baseline.current = signature }, [editingCaseId, stage])
  useEffect(() => { if (auto.current) { auto.current = false; baseline.current = signature } }, [signature])

  useEffect(() => {
    if (filled.current || editing || !preferred.ready || !preferred.court) return
    filled.current = true
    if (form.court) return
    auto.current = true
    setForm(f => (f.court ? f : { ...f, court: preferred.court, district: preferred.district }))
  }, [editing, preferred.ready, preferred.court, preferred.district])

  const close = () => { setShowAddCase(false); resetCaseModal() }
  async function save() { setSaving(true); try { await handleSaveCase() } finally { setSaving(false) } }
  const board = isJuvenileBoard(form.court)
  const challan = isPoliceChallan(form.reliefSought)
  const types = caseTypeOptions(form.caseNature, form.reliefSought)

  function changeNature(caseNature) {
    if (caseNature === form.caseNature) return
    setForm(f => ({ ...f, caseNature, reliefSought: '', caseType: '', firNo: '', firSection: '', policeStation: '' }))
    remapClientSubTypes(form.clientSide, caseNature)
  }
  const changeRelief = reliefSought => setForm(f => {
    const next = caseTypeOptions(f.caseNature, reliefSought)
    return {
      ...f, reliefSought, caseType: next.length === 1 ? next[0] : '',
      ...(isPoliceChallan(reliefSought)
        ? (f.firSection ? (f.actsSections ? {} : { actsSections: f.firSection }) : { firSection: (f.actsSections || '').slice(0, 1000) })
        : { firNo: '', firSection: '', policeStation: '' }),
    }
  })

  return (
    <Sheet title={editing ? 'Edit Case' : 'Add New Case'} tall onClose={close} onSave={save} dirty={signature !== baseline.current}
      footer={<><Button fill title="Cancel" onPress={close} /><Button fill kind="gold" busy={saving} title={editing ? 'Save Changes' : 'Add Case'} onPress={save} /></>}>
      {editing ? (
        <>
          <Segmented label="Status" options={[...new Set([form.status || 'Pending', ...CASE_STATUS_OPTIONS])].sort((a, b) => CASE_STATUS_OPTIONS.indexOf(a) - CASE_STATUS_OPTIONS.indexOf(b)).map(v => ({ value: v, label: v, color: readable(STATUS_COLORS[v], colors) }))} value={form.status || 'Pending'} onChange={set('status')} />
          {form.status === WITHDRAWN_STATUS && <Notice tone="warn">Withdrawn: the hearing date is taken off the calendar (kept in the hearing history) and the file number is released when you save.</Notice>}
        </>
      ) : <CnrSummary form={form} />}

      <Segmented label="Case Nature" options={CASE_NATURES} value={form.caseNature} onChange={changeNature} />
      <Select label="Relief Sought" value={form.reliefSought} onChange={changeRelief} disabled={!form.caseNature} options={reliefOptions(form.caseNature)} placeholder="Select Relief Sought" clearable />
      <Select label="Case Type" value={form.caseType} onChange={set('caseType')} disabled={types.length === 0} options={types} placeholder={!form.reliefSought ? 'Select relief sought first' : types.length === 0 ? 'Not applicable for this relief' : 'Select Case Type'} clearable />

      {challan && (
        <Card>
          <Text variant="heading">Police Challan Details</Text>
          <Input label="FIR No." placeholder="e.g. 123/2024" maxLength={100} value={form.firNo} onChange={set('firNo')} />
          <Input label="Section" placeholder="e.g. 303(2) BNS" maxLength={255} value={form.firSection} onChange={v => setForm(f => ({ ...f, firSection: v, actsSections: v }))} />
          <PoliceStationField value={form.policeStation} onChange={set('policeStation')} />
        </Card>
      )}
      {!!isNiAct138Complaint(form.caseType) && (
        <Card>
          <Text variant="heading">Cheque Dishonour Details (Sec 138 NI Act)</Text>
          <Input label="Cheque Number" placeholder="e.g. 004512" maxLength={50} value={form.chequeNo} onChange={set('chequeNo')} />
          <DateField label="Cheque Date" value={form.chequeDate} onChange={set('chequeDate')} />
          <DateField label="Memo Date" value={form.memoDate} onChange={set('memoDate')} />
          <Select label="Bouncing Reason" allowCustom clearable value={form.bouncingReason} onChange={set('bouncingReason')} options={CHEQUE_BOUNCE_REASONS} placeholder="Choose or type a reason" />
          <Money label="Claim Amount" placeholder="e.g. 500000" value={form.claimAmount} onChange={set('claimAmount')} />
          <DateField label="Notice Date" value={form.noticeDate} onChange={set('noticeDate')} />
        </Card>
      )}

      <CourtFields form={form} patch={p => setForm(f => ({ ...f, ...p }))} fillRoom onAuto={() => { auto.current = true }} />
      <Input label="Case Number" required={!board} placeholder="e.g. W.P.(C) 1234/2024" value={form.caseNo} onChange={set('caseNo')} />
      {board ? <Notice>A CNR number is not needed for a Juvenile Justice Board. The cause list number and orders are not fetched from eCourts for this case.</Notice>
        : <Input label="CNR Number" required placeholder="e.g. DLHC010012342024" autoCapitalize="characters" autoCorrect={false} disabled={!editing && form.addMode === 'CNR'} value={form.cnrNo} onChange={set('cnrNo')} />}
      <DateField label="Filing Date" value={form.filingDate} onChange={set('filingDate')} />
      <DateField label="Registration Date" value={form.registrationDate} onChange={set('registrationDate')} />
      <DateField label="First Hearing Date" value={form.firstHearingDate} onChange={set('firstHearingDate')} />
      <Input label="Case Stage" placeholder="e.g. Arguments" maxLength={255} value={form.caseStage} onChange={set('caseStage')} />
      <Input label="Acts & Sections" multiline rows={2} placeholder="e.g. Negotiable Instruments Act - Section 138" maxLength={challan ? 255 : 1000} value={form.actsSections} onChange={v => setForm(f => ({ ...f, actsSections: v, ...(challan ? { firSection: v.slice(0, 1000) } : {}) }))} />
      {(form.status === 'Decided' || !!form.decisionDate || !!form.disposalNature) && (
        <>
          <DateField label="Decision Date" value={form.decisionDate} onChange={set('decisionDate')} />
          <Input label="Nature of Disposal" placeholder="As eCourts gives it" maxLength={255} value={form.disposalNature} onChange={set('disposalNature')} />
          <Chips options={DISPOSAL_OUTCOMES} value={form.disposalNature} onChange={set('disposalNature')} />
        </>
      )}
      <Parties />
      <FileNumberField />
      {!editing && <HearingDateField label="Next Hearing" value={form.nextHearing} onChange={set('nextHearing')} />}
      <Input label="Description" multiline placeholder="Brief description of the case…" value={form.description} onChange={set('description')} />
      {!isAssociate && <CaseFees corporatePanel={hasCorporatePanelClient(caseClients)} hasClient={caseClients.length > 0} hideHearingFees={!editing} />}
    </Sheet>
  )
}

export default function CaseFormHost() {
  const { showAddCase, setShowAddCase, scanCnr, setScanCnr, fetchedCnr, setFetchedCnr, setNewCaseForm, editingCaseId, resetCaseModal, addToast, currentUser, cases } = useApp()
  const [stage, setStage] = useState(0)
  useEffect(() => { if (!showAddCase) { setStage(0); setScanCnr('') } }, [showAddCase])
  const fetched = (detail, token) => {
    setNewCaseForm(f => ({ ...f, ...cnrDetailToForm(detail, { advocateName: currentUser?.name }), addMode: 'CNR', lookupToken: token }))
    setStage(1)
  }
  useEffect(() => {
    if (!showAddCase || !fetchedCnr) return
    fetched(fetchedCnr.detail, fetchedCnr.token)
    setFetchedCnr(null)
  }, [showAddCase, fetchedCnr])
  if (!showAddCase) return null
  if (fetchedCnr) return <Sheet title="New Case" onClose={() => setFetchedCnr(null)}><Loading /></Sheet>
  if (editingCaseId || stage > 0) return <Form stage={stage} />
  return (
    <AddModeSheet initialCnr={scanCnr} hasCnr={cnr => (cases || []).some(c => String(c.cnrNo || '').toUpperCase().replace(/[\s-]/g, '') === cnr)}
      onClose={() => { setShowAddCase(false); resetCaseModal() }}
      onManual={() => { setNewCaseForm(f => ({ ...f, addMode: 'MANUAL' })); setStage(1) }}
      onFetched={fetched}
      onFailed={(cnr, message) => {
        addToast(`${message || 'Could not fetch the case from eCourts'}. Fill in the case details manually.`, 'error')
        setNewCaseForm(f => ({ ...f, cnrNo: cnr, addMode: 'MANUAL', cnrDetail: null, lookupToken: '' }))
        setStage(1)
      }} />
  )
}
