import { useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'
import useSeeMore from '../../hooks/useSeeMore'
import { pickDocuments } from '../../platform/pick'
import api from '../../services/api'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDay } from '../../utils/dateUtils'
import { getErrorMessage } from '../../utils/errorMessages'
import { plural } from '../../utils/text'
import { Badge, Button, ButtonRow, Card, Check, Chips, Columns, Divider, Empty, IconButton, Input, Notice, PageHeader, Row, Screen, SearchBar, Section, SeeMore, Select, Sheet, Skeleton, Stat, Stats, Text, Toolbar } from '../../ui'

const SHEETS = ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel', 'text/csv', 'text/comma-separated-values', 'application/octet-stream']

function AddAdvocate({ onDone, onClose }) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', barNo: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = key => value => setForm(f => ({ ...f, [key]: value }))
  const ready = form.name.trim() && form.email.trim() && form.password
  async function create() {
    setBusy(true)
    setError('')
    try {
      const row = await api.corporate.createAdvocate(form)
      onDone(`Account created for ${row.name}. Share the email and password with the advocate.`)
    } catch (e) {
      setError(getErrorMessage(e, 'Could not create the account'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet title="Add an advocate" onClose={onClose} onSave={create} dirty={!!form.name || !!form.email} footer={<><Button fill title="Cancel" onPress={onClose} /><Button fill kind="gold" title="Create account" busy={busy} disabled={!ready} onPress={create} /></>}>
      {!!error && <Notice tone="error">{error}</Notice>}
      <Input label="Name" required value={form.name} onChange={set('name')} />
      <Input label="Email" required value={form.email} onChange={set('email')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
      <Input label="Phone" value={form.phone} onChange={set('phone')} keyboardType="phone-pad" />
      <Input label="Bar registration no." value={form.barNo} onChange={set('barNo')} />
      <Input label="Password" required secret value={form.password} onChange={set('password')} autoComplete="new-password" />
    </Sheet>
  )
}

function ResetPassword({ advocate, onDone, onClose }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save() {
    setBusy(true)
    try { await api.corporate.resetPassword(advocate.id, password); onDone(`Password changed for ${advocate.name}.`) } catch (e) { setError(getErrorMessage(e, 'Could not change the password')) } finally { setBusy(false) }
  }
  return (
    <Sheet title="Reset password" subtitle={advocate.name} onClose={onClose} footer={<><Button fill title="Cancel" onPress={onClose} /><Button fill kind="gold" title="Change password" busy={busy} disabled={!password} onPress={save} /></>}>
      <Input label="New password" secret autoFocus value={password} onChange={v => { setPassword(v); setError('') }} error={error} autoComplete="new-password" />
    </Sheet>
  )
}

function Advocates({ advocates, loaded, reload }) {
  const [open, setOpen] = useState(null)
  const [note, setNote] = useState({ tone: 'success', text: '' })
  const done = text => { setOpen(null); setNote({ tone: 'success', text }); reload() }
  async function toggle(a) {
    const ok = await confirmDialog({ message: a.active ? `Deactivate ${a.name}? They will not be able to sign in until you activate the account again.` : `Activate ${a.name}?`, confirmLabel: a.active ? 'Deactivate' : 'Activate', danger: a.active })
    if (!ok) return
    try { await api.corporate.setActive(a.id, !a.active); await reload() } catch (e) { setNote({ tone: 'error', text: getErrorMessage(e, 'Could not change the account') }) }
  }
  return (
    <>
      <Button kind="gold" icon="plus" title="Add an advocate" onPress={() => setOpen('add')} />
      {!!note.text && <Notice tone={note.tone}>{note.text}</Notice>}
      <Text variant="title">Your advocates ({advocates.length})</Text>
      {!loaded && <Skeleton count={2} />}
      {loaded && advocates.length === 0 && <Empty icon="user" title="No advocate accounts yet" note="Add one above." />}
      <Columns>
        {advocates.map(a => (
          <Card key={a.id}>
            <Row style={{ alignItems: 'flex-start' }}><View style={{ flex: 1 }}><Text variant="subheading">{a.name}</Text><Text variant="small">{a.email}</Text>{!!(a.phone || a.barNo) && <Text variant="small">{[a.phone, a.barNo].filter(Boolean).join(' • ')}</Text>}</View><Badge label={a.active ? 'Active' : 'Deactivated'} color={a.active ? '#0F6E56' : '#A32D2D'} /></Row>
            <Text variant="smallStrong">{a.allotted} allotted</Text>
            <ButtonRow style={{ flexGrow: 1, alignItems: 'flex-end' }}><Button fill small title="Reset password" onPress={() => setOpen(a)} /><Button fill small kind={a.active ? 'danger' : 'outline'} title={a.active ? 'Deactivate' : 'Activate'} onPress={() => toggle(a)} /></ButtonRow>
          </Card>
        ))}
      </Columns>
      {open === 'add' && <AddAdvocate onClose={() => setOpen(null)} onDone={done} />}
      {open && open !== 'add' && <ResetPassword advocate={open} onClose={() => setOpen(null)} onDone={done} />}
    </>
  )
}

function AllotResult({ result: r }) {
  return (
    <>
      <Stats>{[[r.allotted, 'newly allotted'], [r.moved, 'moved from another advocate'], [r.unchanged, `already with ${r.advocateName}`], [r.duplicates, 'repeated CNR in the sheet'], [r.skipped + r.failedFiles, 'not allotted']].map(([value, label]) => <Stat key={label} value={value} label={label} />)}</Stats>
      {r.files.map((f, i) => (
        <Card key={`${f.fileName}-${i}`}>
          <Text variant="subheading">{f.fileName}</Text>
          {f.error ? <Notice tone="error">{f.error}</Notice> : (
            <>
              <Text>{plural(f.rows, 'case row')} read from {f.sheets.join(', ')}: {f.allotted} new, {f.moved} moved, {f.unchanged} already allotted, {f.duplicates} repeated, {f.skipped} not allotted</Text>
              {f.movedExamples.length > 0 && <Text variant="small">Moved, for example: {f.movedExamples.join(', ')}</Text>}
              {f.skips.map(k => <Section key={k.reason} title={`${k.count} • ${k.reason}`}>{k.examples.map(x => <Text key={x} variant="small">{x}</Text>)}{k.count > k.examples.length && <Text variant="small">…and {k.count - k.examples.length} more</Text>}</Section>)}
            </>
          )}
        </Card>
      ))}
    </>
  )
}

function Allot({ advocates, onDone }) {
  const active = advocates.filter(a => a.active)
  const [advocateId, setAdvocateId] = useState('')
  const [files, setFiles] = useState([])
  const [skipClosed, setSkipClosed] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  async function add() {
    try {
      const picked = (await pickDocuments({ type: SHEETS, multiple: true })).filter(f => /\.(xlsx|xls|csv)$/i.test(f.name))
      setFiles(prev => { const seen = new Set(prev.map(f => `${f.name}:${f.size}`)); return [...prev, ...picked.filter(f => !seen.has(`${f.name}:${f.size}`))] })
    } catch (e) {
      setError(e?.message || 'Could not open the spreadsheet')
    }
  }
  async function submit() {
    setBusy(true)
    setError('')
    setResult(null)
    try { setResult(await api.corporate.allot(advocateId, files, skipClosed)); setFiles([]); onDone() } catch (e) { setError(getErrorMessage(e, 'Could not allot the cases')) } finally { setBusy(false) }
  }
  return (
    <>
      <Card>
        <Text variant="heading">Allot cases from your MIS spreadsheets</Text>
        <Text variant="small">Every sheet with a CNR column (CNR NO, CNRNO, CRN NO, CRN NUMBER) is read, and each case in it is given to the advocate you choose. Rows without a CNR number are listed in the result, because a case is added by its CNR number.</Text>
        <Select label="Allot to" required value={advocateId} onChange={setAdvocateId} options={active.map(a => ({ value: a.id, label: a.name, note: a.email }))} placeholder="Select an advocate" hint={advocates.length > 0 && active.length === 0 ? 'All your advocate accounts are deactivated.' : ''} />
        {files.map(f => <Row key={`${f.name}:${f.size}`}><View style={{ flex: 1 }}><Text variant="strong">{f.name}</Text>{!!f.size && <Text variant="small">{(f.size / 1048576).toFixed(1)} MB</Text>}</View><IconButton small icon="close" label={`Remove ${f.name}`} onPress={() => setFiles(prev => prev.filter(x => x !== f))} /></Row>)}
        <Button icon="upload" title={files.length ? 'Add more sheets' : 'Choose .xlsx MIS sheets'} onPress={add} />
        <Check checked={skipClosed} onChange={setSkipClosed} label="Leave out disposed and withdrawn cases" />
        <Button kind="gold" busy={busy} title={busy ? 'Reading the sheets and allotting…' : `Allot ${plural(files.length, 'spreadsheet')}`} disabled={!advocateId || files.length === 0} onPress={submit} />
      </Card>
      {!!error && <Notice tone="error">{error}</Notice>}
      {result && <AllotResult result={result} />}
    </>
  )
}

function Allotments({ advocates }) {
  const [rows, setRows] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [advocateId, setAdvocateId] = useState('')
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const load = useCallback(() => {
    const params = {}
    if (advocateId) params.advocateId = advocateId
    if (search.trim()) params.search = search.trim()
    return api.corporate.allotments(params).then(r => { setRows(r || []); setError('') }).catch(e => setError(getErrorMessage(e, 'Could not load the allotments'))).finally(() => setLoaded(true))
  }, [advocateId, search])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [load])
  const { visible, remaining, showMore } = useSeeMore(rows, `${advocateId}|${search}`, 30)
  async function run(work, problem) { try { await work() } catch (e) { setError(getErrorMessage(e, problem)) } }
  const move = (r, id) => { if (id && Number(id) !== r.advocateId) run(async () => { await api.corporate.reassign(r.id, Number(id)); await load() }, 'Could not move the case') }
  async function remove(r) {
    if (await confirmDialog({ message: `Remove ${r.cnrNo} from ${r.advocateName}? A case the advocate already added stays in their list.` })) run(async () => { await api.corporate.remove(r.id); await load() }, 'Could not remove the allotment')
  }
  return (
    <>
      <Text variant="title">Allotments ({rows.length})</Text>
      <Toolbar><SearchBar value={search} onChange={setSearch} placeholder="Search CNR, CC no., accused, court or advocate" /></Toolbar>
      <Select title="Advocate" value={advocateId} onChange={setAdvocateId} options={[{ value: '', label: 'All advocates' }, ...advocates.map(a => ({ value: a.id, label: a.name }))]} placeholder="All advocates" />
      {rows.length > 0 && <Text variant="small">{rows.filter(r => r.added).length} of {rows.length} already added by the advocates</Text>}
      {!!error && <Notice tone="error">{error}</Notice>}
      {!loaded && <Skeleton count={3} />}
      {loaded && rows.length === 0 && !error && <Empty icon="folder" title="No allotted cases found." />}
      <Columns>
        {visible.map(r => (
          <Card key={r.id}>
            <Row><Text variant="subheading" selectable style={{ flex: 1 }}>{r.cnrNo}</Text><Badge label={r.added ? 'Added by advocate' : 'Not added yet'} color={r.added ? '#0F6E56' : '#B7791F'} /></Row>
            <Text variant="small">{[r.ccNo && `CC ${r.ccNo}`, r.courtName, r.accused].filter(Boolean).join(' • ') || `Allotted ${r.allottedOn}`}</Text>
            {!!r.nextDate && <Text variant="small">Next hearing {formatDay(r.nextDate)}</Text>}
            <Select compact title={`Advocate for ${r.cnrNo}`} icon="user" value={r.advocateId} onChange={id => move(r, id)} options={advocates.filter(a => a.active || a.id === r.advocateId).map(a => ({ value: a.id, label: a.name }))} />
            <Divider />
            <Row gap={8}>{!!r.sheetId && <Button small icon="sheet" title="Sheet" onPress={() => run(() => api.corporate.downloadSheet(r.sheetId, r.sheetName || 'mis.xlsx'), 'Could not download the spreadsheet')} />}<Button small kind="danger" title="Remove" onPress={() => remove(r)} /></Row>
          </Card>
        ))}
      </Columns>
      <SeeMore remaining={remaining} onPress={showMore} />
    </>
  )
}

export default function CorporateHub() {
  const [tab, setTab] = useState('advocates')
  const [advocates, setAdvocates] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const load = useCallback(() => api.corporate.advocates().then(r => { setAdvocates(r || []); setError('') }).catch(e => setError(getErrorMessage(e, 'Could not load the advocates'))).finally(() => setLoaded(true)), [])
  useEffect(() => { load() }, [load])
  return (
    <Screen form onRefresh={load}>
      <PageHeader title="Corporate Hub" subtitle="Create accounts for your hired advocates and allot cases to them in bulk from your MIS spreadsheets" />
      <Chips filter options={[{ value: 'advocates', label: 'Advocates' }, { value: 'allot', label: 'Allot cases' }, { value: 'allotments', label: 'Allotments' }]} value={tab} onChange={setTab} />
      {!!error && tab === 'advocates' && <Notice tone="error" action="Try again" onAction={load}>{error}</Notice>}
      {tab === 'advocates' && <Advocates advocates={advocates} loaded={loaded} reload={load} />}
      {tab === 'allot' && <Allot advocates={advocates} onDone={load} />}
      {tab === 'allotments' && <Allotments advocates={advocates} />}
    </Screen>
  )
}
