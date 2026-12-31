import { useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'
import { isClosedCase } from '../../constants/data'
import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { hasCorporatePanelClient } from '../../utils/caseClients'
import { getErrorMessage } from '../../utils/errorMessages'
import { Button, ButtonRow, Card, Input, Loading, Notice, Row, Sheet, Stat, Text } from '../../ui'

export const lacksFileNumber = c => !String(c.fileNo || '').trim() && !isClosedCase(c)
const wholeNumber = text => (/^[1-9]\d{0,8}$/.test(String(text || '').trim()) ? Number(String(text).trim()) : undefined)
const topNumber = holders => holders.reduce((m, h) => Math.max(m, h.number), 0) + 1

function FileNumbersSheet({ onClose, onPick, selected }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { api.cases.fileNumbers().then(setData).catch(e => setError(getErrorMessage(e, 'Could not load the file numbers'))) }, [])
  const released = data?.released || []
  return (
    <Sheet title="File Numbers" onClose={onClose}>
      {!data && !error && <Loading />}
      {!!error && <Notice tone="error">{error}</Notice>}
      {data && (
        <>
          <Row style={{ alignItems: 'stretch' }}>
            <Stat label="Next automatic number" value={data.nextNumber} />
            <Stat label="Highest number in use" value={data.maxOccupied || '—'} />
          </Row>
          <Text variant="small">{data.occupiedCount} open {data.occupiedCount === 1 ? 'case holds' : 'cases hold'} a number</Text>
          {onPick && <Button kind="gold" disabled={selected === data.nextNumber} title={selected === data.nextNumber ? 'Selected' : `Use ${data.nextNumber}`} onPress={() => onPick(data.nextNumber)} />}
          <Text variant="heading">Released numbers{released.length ? ` (${released.length})` : ''}</Text>
          <Text variant="small">A number is released when its case is decided, withdrawn or deleted, and can be used again.</Text>
          {released.length === 0 && <Text>No released numbers yet.</Text>}
          {released.map(r => (
            <Card key={r.number}>
              <Row>
                <Text variant="title" style={{ minWidth: 44 }}>{r.number}</Text>
                <View style={{ flex: 1 }}><Text variant="strong">{r.caseTitle || 'Case deleted'}</Text>{!!r.caseTitle && !!r.caseNo && <Text variant="small">{r.caseNo} · decided</Text>}</View>
                {onPick && <Button small title={selected === r.number ? 'Selected' : 'Use'} disabled={selected === r.number} onPress={() => onPick(r.number)} />}
              </Row>
            </Card>
          ))}
        </>
      )}
    </Sheet>
  )
}

function ChangeHolderNumber({ holder, suggested, onChanged }) {
  const { setCases, addToast } = useApp()
  const [value, setValue] = useState(null)
  const [busy, setBusy] = useState(false)
  async function apply() {
    const number = wholeNumber(value)
    if (!number) { addToast('Enter a whole number for the file number', 'error'); return }
    setBusy(true)
    try {
      const updated = await api.cases.changeFileNumber(holder.caseId, number)
      setCases(prev => prev.map(c => (c.id === updated.id ? { ...c, ...updated } : c)))
      setValue(null)
      addToast(`File number of "${holder.caseTitle}" changed to ${number}`)
      onChanged?.(updated)
    } catch (e) {
      addToast(getErrorMessage(e, 'Could not change the file number'), 'error')
    } finally {
      setBusy(false)
    }
  }
  if (value === null) return <Button small title="Change that case's number" onPress={() => setValue(String(suggested))} />
  return (
    <View style={{ gap: 8, width: '100%' }}>
      <Input label={`New number for ${holder.caseTitle}`} value={value} onChange={setValue} keyboardType="number-pad" maxLength={9} autoFocus />
      <Row><Button small fill title="Cancel" disabled={busy} onPress={() => setValue(null)} /><Button small fill kind="gold" title="Apply" busy={busy} disabled={!value.trim()} onPress={apply} /></Row>
    </View>
  )
}

export function NoFileNumberSheet({ onClose, onOpenCase }) {
  const { cases, setCases, handleUpdateCase } = useApp()
  const missing = cases.filter(lacksFileNumber)
  const [drafts, setDrafts] = useState({})
  const [savingId, setSavingId] = useState(null)
  const [pickFor, setPickFor] = useState(null)
  const [next, setNext] = useState(null)
  const [holders, setHolders] = useState([])
  const [error, setError] = useState('')
  const load = useCallback(() => api.cases.fileNumbers().then(res => { setNext(res?.nextNumber ?? null); setHolders(res?.occupied || []) }).catch(e => setError(getErrorMessage(e, 'Could not load the next file number'))), [])
  useEffect(() => { load() }, [load])
  const setDraft = (id, value) => setDrafts(d => ({ ...d, [id]: value }))
  const heldBy = value => holders.find(h => String(h.number) === String(value || '').trim())
  const handOver = topNumber(holders)
  function nextFree() {
    const used = new Set(Object.values(drafts).map(v => String(v || '').trim()))
    let n = next
    while (used.has(String(n))) n += 1
    return String(n)
  }
  async function save(c) {
    const value = String(drafts[c.id] || '').trim()
    if (!value || savingId) return
    const holder = heldBy(value)
    setSavingId(c.id)
    const ok = await handleUpdateCase(c.id, holder ? { fileNo: value, exchangeFileNo: true } : { fileNo: value })
    if (ok && holder) setCases(prev => prev.map(x => (x.id === holder.caseId ? { ...x, fileNo: String(handOver), fileSeq: handOver } : x)))
    setSavingId(null)
    if (ok) { setDrafts(({ [c.id]: _, ...rest }) => rest); load() }
  }
  return (
    <Sheet title={`Cases without a File Number${missing.length ? ` (${missing.length})` : ''}`} onClose={onClose}>
      <Text>Open cases that have no file number. Type one, use the next free number, or pick a released number, then save.{next != null ? ` Next automatic number: ${next}.` : ''}</Text>
      {!!error && <Notice tone="error">{error}</Notice>}
      {missing.length === 0 && <Notice tone="success">Every open case has a file number.</Notice>}
      {missing.map(c => {
        const value = drafts[c.id] || ''
        const held = heldBy(value)
        return (
          <Card key={c.id}>
            <Row style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}><Text variant="subheading">{c.title}</Text>{!!c.caseNo && <Text variant="small">{c.caseNo}</Text>}</View>
              <Button small title="Open" onPress={() => onOpenCase(c)} />
            </Row>
            <Input placeholder="File No." value={value} onChange={v => setDraft(c.id, v)} accessibilityLabel={`File number for ${c.title}`} />
            {held && <Notice tone="warn">{`${held.number} is held by ${held.caseTitle}${held.caseNo ? ` (${held.caseNo})` : ''}. Exchange gives it to this case and moves that case to ${handOver}.`}</Notice>}
            {held && <ChangeHolderNumber holder={{ caseId: held.caseId, caseTitle: held.caseTitle }} suggested={handOver} onChanged={load} />}
            <ButtonRow>
              <Button small fill title="Next" disabled={next == null} onPress={() => setDraft(c.id, nextFree())} />
              <Button small fill title="Released" onPress={() => setPickFor(c.id)} />
              <Button small fill kind="gold" title={held ? 'Exchange' : 'Save'} busy={savingId === c.id} disabled={!value.trim()} onPress={() => save(c)} />
            </ButtonRow>
          </Card>
        )
      })}
      {pickFor != null && <FileNumbersSheet selected={wholeNumber(drafts[pickFor])} onClose={() => setPickFor(null)} onPick={n => { setDraft(pickFor, String(n)); setPickFor(null) }} />}
    </Sheet>
  )
}

export function FileNumberField() {
  const { newCaseForm: form, setNewCaseForm: setForm, caseClients, editingCaseId, cases, setCases, addToast } = useApp()
  const [open, setOpen] = useState(false)
  const [holders, setHolders] = useState([])
  const [swapping, setSwapping] = useState(false)
  const panel = hasCorporatePanelClient(caseClients)
  const kept = !panel && (form.fileNoOrigin === 'auto' || form.fileNoOrigin === 'legacy')
  const numbered = !panel && !kept
  const typed = !panel && !!form.fileNoManual
  const none = !panel && !!form.noFileNo
  const loadHolders = () => api.cases.fileNumbers().then(res => setHolders(res.occupied || [])).catch(() => {})
  useEffect(() => {
    if (panel) return undefined
    let live = true
    api.cases.fileNumbers().then(res => {
      if (!live) return
      setHolders(res.occupied || [])
      if (numbered) setForm(f => (f.fileSeq ? f : { ...f, fileSeq: res.nextNumber }))
    }).catch(() => {})
    return () => { live = false }
  }, [panel, numbered, setForm, editingCaseId])

  if (panel) return <Input label="File Number" side="Corporate Panel, type manually" value={form.fileNo} maxLength={255} placeholder="e.g. FILE/2024/045" onChange={fileNo => setForm(f => ({ ...f, fileNo }))} />

  const shown = none ? '' : typed || kept ? form.fileNo : form.fileSeq ?? ''
  const typedNumber = wholeNumber(form.fileNo)
  const selected = none ? undefined : typed || kept ? typedNumber : form.fileSeq
  const hint = none ? 'Optional, saved without a file number' : typed ? 'Changed by you' : kept ? 'Type to change, empty for none' : 'Suggested, type to change, empty for none'
  const editing = editingCaseId ? cases.find(c => c.id === editingCaseId) : null
  const closed = !!editing && /^(decided|withdrawn)$/i.test((editing.status || '').trim())
  const own = !!editing && editing.fileSeq != null
  const heldBy = typedNumber != null && (form.exchangeFileNo || selected === typedNumber) ? holders.find(h => h.number === typedNumber && h.caseId !== editingCaseId) : undefined
  const handOver = own ? editing.fileSeq : topNumber(holders)

  function pick(number) {
    setForm(f => (numbered && number === f.fileSeq
      ? { ...f, fileNo: '', fileNoManual: false, noFileNo: false, exchangeFileNo: false }
      : { ...f, fileNo: String(number), fileNoManual: true, noFileNo: false, exchangeFileNo: false }))
    setOpen(false)
  }
  async function exchange() {
    if (!own) { setForm(f => ({ ...f, exchangeFileNo: !f.exchangeFileNo })); return }
    setSwapping(true)
    try {
      const updated = await api.cases.exchangeFileNumber(editingCaseId, heldBy.number)
      setCases(prev => prev.map(c => updated.find(u => u.id === c.id) || c))
      const mine = updated.find(u => u.id === editingCaseId)
      setForm(f => ({ ...f, fileNo: String(mine.fileSeq), fileSeq: mine.fileSeq, fileNoOrigin: 'auto', fileNoManual: false, noFileNo: false, exchangeFileNo: false }))
      loadHolders()
      addToast(`File number ${heldBy.number} exchanged`)
    } catch (e) {
      addToast(getErrorMessage(e, 'Could not exchange the file number'), 'error')
    } finally {
      setSwapping(false)
    }
  }
  const who = heldBy && `${heldBy.caseTitle}${heldBy.caseNo ? ` (${heldBy.caseNo})` : ''}`
  return (
    <>
      <Input label="File Number" hint={hint} value={shown} maxLength={255} placeholder={none ? 'No file number' : 'e.g. 25 or FILE/2024/045'}
        onChange={fileNo => setForm(f => ({ ...f, fileNo, fileNoManual: true, noFileNo: false, exchangeFileNo: false }))}
        onBlur={() => setForm(f => (f.fileNoManual && !(f.fileNo || '').trim() ? { ...f, fileNo: '', fileNoManual: false, noFileNo: true } : f))}
        right={<Button small kind="ghost" title="File numbers" onPress={() => setOpen(true)} />} />
      {!!heldBy && (
        <Notice tone="warn">
          <Text>{form.exchangeFileNo ? `File number ${heldBy.number} is held by ${who}. On saving, that case moves to number ${handOver}.` : `File number ${heldBy.number} is already held by ${who}.`}</Text>
          <ButtonRow>
            {!closed && <Button small title={form.exchangeFileNo ? 'Undo exchange' : 'Exchange numbers'} busy={swapping} onPress={exchange} />}
            {!form.exchangeFileNo && <ChangeHolderNumber holder={{ caseId: heldBy.caseId, caseTitle: heldBy.caseTitle }} suggested={topNumber(holders)} onChanged={loadHolders} />}
          </ButtonRow>
        </Notice>
      )}
      {open && <FileNumbersSheet selected={selected} onClose={() => setOpen(false)} onPick={pick} />}
    </>
  )
}
