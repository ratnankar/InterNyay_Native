import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { Image } from 'expo-image'
import { useApp } from '../../context/AppContext'
import usePersistedState from '../../hooks/usePersistedState'
import useSeeMore from '../../hooks/useSeeMore'
import { toDataUrl } from '../../platform/photo'
import api from '../../services/api'
import { confirmDialog } from '../../utils/confirmDialog'
import { getErrorMessage } from '../../utils/errorMessages'
import { formatCurrency } from '../../utils/formatUtils'
import { onLiveRefresh } from '../../utils/liveRefresh'
import { Badge, Button, Card, Chips, Columns, Empty, FONT, Input, LinkText, Notice, PageHeader, Row, Screen, Section, SeeMore, Select, Sheet, Skeleton, Stat, Stats, Text, useColors } from '../../ui'
import { ZoomImage } from '../../ui/FileViewer'
import useFilePicker from '../documents/useFilePicker'
import PeriodFilter, { usePeriod } from './PeriodFilter'

const STATUSES = ['All', 'Paid', 'Due']
const dayOf = e => (e?.createdAt ? String(e.createdAt).slice(0, 10) : '')
const shownDate = iso => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
const sum = rows => rows.reduce((n, e) => n + Number(e.amount || 0), 0)

export function PaidButton({ paid, ...rest }) {
  const c = useColors()
  return <Button fill icon={paid ? 'check' : undefined} tint={paid ? c.active : c.critical} style={{ borderColor: 'transparent', backgroundColor: paid ? c.successTint : c.criticalTint }} {...rest} />
}

function Qr({ image, label, onOpen, size = 68 }) {
  return <Pressable onPress={() => onOpen({ image, label })} accessibilityRole="button" accessibilityLabel={`View ${label}`}><Image source={{ uri: image }} style={{ width: size, height: size, borderRadius: 12, backgroundColor: '#fff' }} contentFit="contain" /></Pressable>
}

function PaymentDetails({ onOpen }) {
  const { currentUser, handleUpdateQrCode, handleUpdateUpiId } = useApp()
  const [upi, setUpi] = useState(currentUser?.upiId || '')
  const [saving, setSaving] = useState(false)
  useEffect(() => { setUpi(currentUser?.upiId || '') }, [currentUser?.upiId])
  const picker = useFilePicker({ title: 'UPI QR code', square: true, filesToo: false, onPick: async ([f]) => handleUpdateQrCode(await toDataUrl(f)) })
  async function save() {
    if (upi.trim() === (currentUser?.upiId || '')) return
    setSaving(true)
    try { await handleUpdateUpiId(upi.trim()) } finally { setSaving(false) }
  }
  return (
    <Card>
      <Text variant="heading">Your Payment Details</Text>
      <Text variant="small">Set your UPI ID and QR code once here so the advocate always has up-to-date payment details on hand — no need to attach them to every expense.</Text>
      <Input label="UPI ID" value={upi} onChange={setUpi} onBlur={save} placeholder="name@okhdfcbank" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />
      {upi.trim() !== (currentUser?.upiId || '') && <Button small kind="gold" title="Save UPI ID" busy={saving} onPress={save} />}
      <Row>
        {!!currentUser?.qrImage && <Qr image={currentUser.qrImage} label="Your QR code" onOpen={onOpen} />}
        <View style={{ flex: 1, gap: 8 }}>
          <Button small icon="upload" title={currentUser?.qrImage ? 'Change QR' : 'Upload QR'} onPress={picker.open} />
          {!!currentUser?.qrImage && <Button small kind="danger" title="Remove QR" onPress={() => handleUpdateQrCode('')} />}
        </View>
      </Row>
      {picker.sheet}
    </Card>
  )
}

function AddExpense({ onAdded, onClose }) {
  const { isAssociate, addToast } = useApp()
  const [form, setForm] = useState({ description: '', amount: '' })
  const [saving, setSaving] = useState(false)
  const ready = !!form.description.trim() && Number(form.amount) > 0
  async function save() {
    if (!ready || saving) return
    setSaving(true)
    try {
      onAdded(await api.officeExpenses.create({ description: form.description.trim(), amount: Number(form.amount) }))
      addToast('Expense submitted')
      onClose()
    } catch (e) {
      addToast(getErrorMessage(e, 'Could not submit expense'), 'error')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Sheet title="New Expense" onClose={onClose} onSave={save} dirty={!!form.description.trim() || !!form.amount} footer={<><Button fill title="Cancel" disabled={saving} onPress={onClose} /><Button fill kind="gold" title="Submit Expense" busy={saving} disabled={!ready} onPress={save} /></>}>
      <Input label="What was it for?" required autoFocus value={form.description} onChange={description => setForm(f => ({ ...f, description }))} placeholder="e.g. Stamp paper, courier, stationery" />
      <Input label="Amount" required prefix="₹" keyboardType="decimal-pad" value={form.amount} onChange={v => setForm(f => ({ ...f, amount: v.replace(/[^\d.]/g, '') }))} placeholder="0" />
      {isAssociate && <Text variant="small">Paid using the UPI ID / QR code set on this page. Update those any time — no need to re-enter them here.</Text>}
    </Sheet>
  )
}

export function ExpensesBody({ header }) {
  const c = useColors()
  const { currentUser, isAssociate, addToast } = useApp()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [status, setStatus] = usePersistedState('expenses_status', 'All', STATUSES)
  const [who, setWho] = usePersistedState('expenses_associate', 'all')
  const [associates, setAssociates] = useState(null)
  const [adding, setAdding] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [qr, setQr] = useState(null)
  const period = usePeriod('expenses', 'all')

  const load = useCallback(async (silent = false) => {
    if (!silent) { setLoading(true); setError('') }
    try { setItems((await api.officeExpenses.list()) || []) } catch (e) { if (!silent) setError(getErrorMessage(e, 'Could not load expenses')) } finally { if (!silent) setLoading(false) }
  }, [])
  useEffect(() => { load(); return onLiveRefresh(() => load(true)) }, [load])
  useEffect(() => { if (!isAssociate) api.auth.associates().then(r => setAssociates(Array.isArray(r) ? r : [])).catch(() => setAssociates([])) }, [isAssociate])
  useEffect(() => {
    if (who === 'all') return
    if (isAssociate || (associates && who !== 'me' && !associates.some(a => String(a.id) === who))) setWho('all')
  }, [who, associates, isAssociate])

  const years = useMemo(() => [...new Set([new Date().getFullYear(), ...items.map(e => Number(dayOf(e).slice(0, 4))).filter(Boolean)])].sort((a, b) => b - a), [items])
  const scoped = useMemo(() => {
    const { from, to } = period.range
    return items.filter(e => {
      const d = dayOf(e)
      if ((from || to) && (!d || (from && d < from) || (to && d > to))) return false
      return isAssociate || who === 'all' || (who === 'me' ? e.submittedByAdvocate : String(e.submittedById) === who)
    })
  }, [items, period.key, isAssociate, who])
  const rows = status === 'All' ? scoped : scoped.filter(e => (e.paid ? 'Paid' : 'Due') === status)
  const total = sum(scoped)
  const paid = sum(scoped.filter(e => e.paid))
  const { visible, remaining, showMore } = useSeeMore(rows, `${status}|${period.key}|${who}`, 25)

  async function toggle(e) {
    setBusyId(e.id)
    try { const next = await api.officeExpenses.setPaid(e.id, !e.paid); setItems(l => l.map(x => (x.id === e.id ? next : x))) } catch (err) { addToast(getErrorMessage(err, 'Could not update status'), 'error') } finally { setBusyId(null) }
  }
  async function remove(e) {
    if (!(await confirmDialog({ title: 'Remove expense', message: `Remove "${e.description}" (${formatCurrency(e.amount)})? This cannot be undone.`, confirmLabel: 'Remove' }))) return
    setBusyId(e.id)
    try { await api.officeExpenses.remove(e.id); setItems(l => l.filter(x => x.id !== e.id)); addToast('Expense removed') } catch (err) { addToast(getErrorMessage(err, 'Could not remove expense'), 'error') } finally { setBusyId(null) }
  }
  const add = <Button kind="gold" icon="plus" title="Add Expense" onPress={() => setAdding(true)} />
  return (
    <>
      {header ? header(add) : add}
      <Stats><Stat label={isAssociate ? 'Your Total Submitted' : 'Total Submitted'} value={formatCurrency(total)} /><Stat label="Total Paid" value={formatCurrency(paid)} tone={c.active} /><Stat label="Total Due" value={formatCurrency(total - paid)} tone={total > paid ? c.critical : undefined} /></Stats>
      {isAssociate && <PaymentDetails onOpen={setQr} />}
      {!isAssociate && associates?.length > 0 && (
        <Section icon="card" title="Associate Payment Details" summary={`${associates.length} associate${associates.length === 1 ? '' : 's'}`}>
          <Text variant="small">Each associate's UPI ID and QR code, as currently set on their own account.</Text>
          {associates.map(a => (
            <Row key={a.id}>
              {a.qrImage ? <Qr size={46} image={a.qrImage} label={`${a.name}'s QR code`} onOpen={setQr} /> : <View style={{ width: 46, height: 46, borderRadius: 10, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}><Text variant="small">No QR</Text></View>}
              <View style={{ flex: 1 }}><Text variant="strong">{a.name}</Text><Text variant="small" selectable>{a.upiId || 'No UPI ID on file'}</Text></View>
            </Row>
          ))}
        </Section>
      )}
      <PeriodFilter filter={period} years={years}>
        {!isAssociate && <Select inline label="Submitted By" value={who} onChange={setWho} options={[{ value: 'all', label: 'All' }, { value: 'me', label: 'Office' }, ...(associates || []).map(a => ({ value: String(a.id), label: a.name }))]} />}
        <Chips options={STATUSES} value={status} onChange={setStatus} />
      </PeriodFilter>
      {loading ? <Skeleton kind="hearing" count={3} /> : error ? <Notice tone="error" action="Try again" onAction={() => load()}>{error}</Notice> : rows.length === 0 && (
        <Empty icon="receipt" title={items.length === 0 ? 'No expenses yet' : 'No expenses match this filter'} note={items.length > 0 ? 'Try a different submitter, period or status.' : isAssociate ? 'Spent something on the office’s behalf? Add it so the advocate can pay you back.' : 'Expenses your associates (or you) submit will show up here.'} />
      )}
      <Columns>
        {visible.map(e => (
          <Card key={e.id}>
            <Row style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: 3 }}><LinkText text={e.description} variant="subheading" />{!isAssociate && <Text variant="small">{e.submittedByAdvocate ? 'Office' : e.submittedByName}</Text>}<Text variant="caption">{shownDate(e.createdAt)}</Text></View>
              <Text variant="title" style={{ fontFamily: FONT.headingBold }} color={e.paid ? c.active : c.critical}>{formatCurrency(e.amount)}</Text>
            </Row>
            <Row gap={8} style={{ flexGrow: 1, alignItems: 'flex-end' }}>
              {isAssociate || e.submittedByAdvocate ? <Badge label={e.paid ? 'Paid' : 'Due'} color={e.paid ? '#0F6E56' : '#A32D2D'} />
                : <PaidButton paid={e.paid} title={e.paid ? 'Paid' : 'Mark Paid'} busy={busyId === e.id} onPress={() => toggle(e)} />}
              {!e.paid && (!isAssociate || e.submittedById === currentUser?.id) && <Button fill={!isAssociate && !e.submittedByAdvocate} kind="danger" icon="trash" title="Remove" disabled={busyId === e.id} onPress={() => remove(e)} />}
            </Row>
          </Card>
        ))}
      </Columns>
      <SeeMore remaining={remaining} onPress={showMore} />
      {adding && <AddExpense onClose={() => setAdding(false)} onAdded={e => setItems(l => [e, ...l])} />}
      {qr && <Sheet title={qr.label} tall scroll={false} onClose={() => setQr(null)}><View style={{ flex: 1, overflow: 'hidden' }}><ZoomImage uri={qr.image} label={qr.label} /></View></Sheet>}
    </>
  )
}

export default function Expenses() {
  const { isAssociate } = useApp()
  return (
    <Screen form>
      <ExpensesBody header={add => <PageHeader title="Expenses" subtitle={isAssociate ? 'Submit what you spend on the office’s behalf. Set your UPI ID and QR code once below, so the advocate can always pay you back.' : 'Everything associates (and you) have submitted for the office — mark each paid once reimbursed.'}>{add}</PageHeader>} />
    </Screen>
  )
}
