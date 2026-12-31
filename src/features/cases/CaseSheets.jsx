import { useRef, useState } from 'react'
import { View } from 'react-native'
import { caseCourtLabel, isJuvenileBoardCase, useCourts } from '../../constants/courts'
import { useApp } from '../../context/AppContext'
import { htmlToPdf, printHtml } from '../../platform/print'
import { shareFile } from '../../platform/files'
import { caseHasCorporatePanel } from '../../utils/caseClients'
import { formatDate, formatDisplayDate } from '../../utils/dateUtils'
import { feeTypeLabel } from '../../utils/feeUtils'
import { formatCurrency } from '../../utils/formatUtils'
import { Badge, Button, Card, Divider, Empty, HearingDateField, Input, Row, Sheet, Text, useColors } from '../../ui'
import CaseFees from './CaseFees'

const lineOf = c => [c.title, c.caseNo].filter(Boolean).join(' • ')

function NextHearing({ caseItem: c }) {
  const { closeNextHearing, handleSaveNextHearing } = useApp()
  const [date, setDate] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  async function save() {
    setSaving(true)
    try {
      await handleSaveNextHearing({ caseId: c.id, closingDate: null, notes: note.trim(), nextHearing: date || null })
      closeNextHearing()
    } finally {
      setSaving(false)
    }
  }
  return (
    <Sheet title="Update Next Hearing" subtitle={lineOf(c)} onClose={closeNextHearing} onSave={save} dirty={!!date || !!note.trim()}
      footer={<><Button fill title="Cancel" onPress={closeNextHearing} /><Button fill kind="gold" title="Save" busy={saving} disabled={!date} onPress={save} /></>}>
      <HearingDateField label="Next Hearing Date" side={c.nextHearing ? `currently ${formatDisplayDate(c.nextHearing)}` : ''} caseId={c.id} value={date} onChange={setDate} placeholder="Select next hearing date"
        hint={`Days that already have their daily limit of hearings can't be chosen.${isJuvenileBoardCase(c) ? ' A Juvenile Justice Board has no cause list number fetched from eCourts.' : ' Changing the date clears the Cause List No., which is fetched again automatically the evening before the new date.'}`} />
      <Input label="Note" multiline value={note} onChange={setNote} placeholder="Note for the hearing just held…" />
    </Sheet>
  )
}

function EditFee({ caseItem: c }) {
  const { feeOnlyCaseId, feeOnlyForm, feeOnlyFocusDate, feeOnlyReadOnly, setFeeOnlyForm, closeFeeOnly, addFeeOnlyHearingRow, updateFeeOnlyHearingRow, removeFeeOnlyHearingRow, handleSaveFeeOnly, clients } = useApp()
  const signature = JSON.stringify(feeOnlyForm)
  const baseline = useRef(signature)
  const [saving, setSaving] = useState(false)
  async function save() { setSaving(true); try { await handleSaveFeeOnly() } finally { setSaving(false) } }
  return (
    <Sheet title={feeOnlyReadOnly ? 'View Fee' : 'Fee Details'} subtitle={c ? lineOf(c) : ''} onClose={closeFeeOnly} onSave={save} dirty={!feeOnlyReadOnly && signature !== baseline.current}
      footer={feeOnlyReadOnly ? <Button fill title="Close" onPress={closeFeeOnly} /> : <><Button fill title="Cancel" onPress={closeFeeOnly} /><Button fill kind="gold" title="Save Fee Details" busy={saving} onPress={save} /></>}>
      <CaseFees form={feeOnlyForm} setForm={setFeeOnlyForm} addRow={addFeeOnlyHearingRow} updateRow={updateFeeOnlyHearingRow} removeRow={removeFeeOnlyHearingRow}
        corporatePanel={!!c && caseHasCorporatePanel(c, clients)} updateMode caseId={feeOnlyCaseId} focusDate={feeOnlyFocusDate} readOnly={feeOnlyReadOnly} />
    </Sheet>
  )
}

function FeeItems({ caseItem: c, items }) {
  const colors = useColors()
  const { toggleFeePaid } = useApp()
  const [busy, setBusy] = useState('')
  return items.map(i => (
    <Row key={i.key}>
      <View style={{ flex: 1 }}><Text variant="strong">{i.label}</Text>{!(i.date && i.label.includes(formatDisplayDate(i.date))) && <Text variant="small">{i.date ? formatDisplayDate(i.date) : '—'}</Text>}</View>
      <Text variant="strong">{formatCurrency(i.amount)}</Text>
      <Button small icon={i.paid ? 'check' : undefined} title={i.paid ? 'Paid' : 'Mark Paid'} busy={busy === i.key} onPress={async () => { setBusy(i.key); await toggleFeePaid(c.id, i.key); setBusy('') }} style={[{ minWidth: 94 }, i.paid && { borderColor: colors.active, backgroundColor: colors.successTint }]} />
    </Row>
  ))
}

function Transactions({ caseItem: c }) {
  const colors = useColors()
  const { setTransactionCaseId, getCaseFeeSummary, openEditFee, setInvoiceCaseId, sendPaymentReminder, whatsappBusy } = useApp()
  const fees = getCaseFeeSummary(c)
  return (
    <Sheet title="Transaction Details" subtitle={lineOf(c)} onClose={() => setTransactionCaseId(null)}>
      {fees.items.length === 0 ? <Empty icon="money" title="No fee details added for this case yet." action="Add Fee Details" onAction={() => openEditFee(c)} /> : (
        <>
          <Badge label={feeTypeLabel(c.feeType)} color="#8a6b1c" />
          <Card><FeeItems caseItem={c} items={fees.items} /><Divider /><Row><Text variant="subheading" style={{ flex: 1 }}>Total</Text><Text variant="subheading">{formatCurrency(fees.total)}</Text></Row>
            <Text variant="strong" color={fees.due > 0 ? colors.critical : colors.active}>{fees.due > 0 ? `Due ${formatCurrency(fees.due)}` : 'Fully Paid'}</Text></Card>
          <Button icon="edit" title="Edit Fee" onPress={() => openEditFee(c)} />
          {fees.due > 0 && <Button icon="chat" title="Payment Reminder" busy={!!whatsappBusy[`payment-${c.id}`]} onPress={() => sendPaymentReminder(c)} />}
          <Button kind="gold" icon="receipt" title="View Invoice" onPress={() => setInvoiceCaseId(c.id)} />
        </>
      )}
    </Sheet>
  )
}

const esc = v => String(v ?? '').replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]))

function invoiceHtml({ c, client, user, fees, no, today }) {
  const lines = list => list.filter(Boolean).map(v => `<p>${esc(v)}</p>`).join('')
  return `<html><head><meta charset="utf-8"><style>
@page{margin:18mm}body{font-family:Georgia,serif;color:#1a1a2e;font-size:13px}h1{font-size:26px;margin:0;color:#0a1628}p{margin:3px 0}
.top,.two{display:flex;justify-content:space-between;gap:24px}.top{border-bottom:3px solid #C9A84C;padding-bottom:14px;margin-bottom:18px}.two>div{flex:1}
.label{color:#8a6b1c;font-weight:bold}table{width:100%;border-collapse:collapse;margin:18px 0}th,td{text-align:left;padding:9px;border-bottom:1px solid #dde4ee}th{background:#f4f7fb}.n{text-align:right}
.sum{margin-left:auto;width:260px}.sum div{display:flex;justify-content:space-between;padding:5px 0}.due{font-weight:bold;border-top:2px solid #0a1628}
</style></head><body><div class="top"><div><h1>${esc(user?.name || 'Advocate')}</h1>${lines([user?.chamber])}</div><div><p><b>Invoice No:</b> ${no}</p><p><b>Date:</b> ${esc(formatDisplayDate(today))}</p></div></div>
<div class="two"><div><p class="label">From</p>${lines([user?.name || 'Advocate', user?.barNo && `Bar No: ${user.barNo}`, user?.chamber, user?.phone, user?.email])}</div><div><p class="label">Billed To</p>${lines([client?.name || c.clientName || 'Client', client?.email, client?.whatsappPhone || client?.phone, client?.address])}</div></div>
<p style="margin-top:16px"><b>Case:</b> ${esc(c.title)}</p><p>${c.caseNo ? `<b>Case No:</b> ${esc(c.caseNo)} • ` : ''}${esc(caseCourtLabel(c))}</p>
<table><tr><th>Description</th><th>Date</th><th class="n">Amount</th><th>Status</th></tr>${fees.items.map(i => `<tr><td>${esc(i.label)}</td><td>${i.date ? esc(formatDisplayDate(i.date)) : '—'}</td><td class="n">${esc(formatCurrency(i.amount))}</td><td>${i.paid ? 'Paid' : 'Due'}</td></tr>`).join('')}</table>
<div class="sum"><div><span>Total Billed</span><span>${formatCurrency(fees.total)}</span></div><div><span>Amount Paid</span><span>${formatCurrency(fees.paid)}</span></div><div class="due"><span>Balance Due</span><span>${formatCurrency(fees.due)}</span></div></div>
<p style="margin-top:28px">Thank you for engaging our services. Please contact us for any billing queries.</p></body></html>`
}

function Invoice({ caseItem: c }) {
  useCourts()
  const { setInvoiceCaseId, clients, currentUser: user, getCaseFeeSummary, addToast } = useApp()
  const [busy, setBusy] = useState('')
  const client = clients.find(x => Number(x.id) === Number(c.clientId))
  const fees = getCaseFeeSummary(c)
  const no = `INV-${String(c.id).padStart(4, '0')}`
  const today = formatDate(new Date())
  const html = () => invoiceHtml({ c, client, user, fees, no, today })
  async function run(key, work) { setBusy(key); try { await work() } catch { addToast('Could not prepare the invoice', 'error') } finally { setBusy('') } }
  const block = (title, lines) => <View style={{ flex: 1, minWidth: 150, gap: 1 }}><Text variant="label">{title}</Text>{lines.filter(Boolean).map((v, i) => <Text key={i} variant={i ? 'small' : 'strong'}>{v}</Text>)}</View>
  return (
    <Sheet title="Invoice" subtitle={`${no} · ${formatDisplayDate(today)}`} onClose={() => setInvoiceCaseId(null)}
      footer={<><Button fill icon="share" title="Share PDF" busy={busy === 'share'} onPress={() => run('share', async () => shareFile(await htmlToPdf(html())))} /><Button fill kind="gold" icon="print" title="Print" busy={busy === 'print'} onPress={() => run('print', () => printHtml(html()))} /></>}>
      <Row wrap style={{ alignItems: 'flex-start' }}>
        {block('From', [user?.name || 'Advocate', user?.barNo && `Bar No: ${user.barNo}`, user?.chamber, user?.phone, user?.email])}
        {block('Billed To', [client?.name || c.clientName || 'Client', client?.email, client?.whatsappPhone || client?.phone, client?.address])}
      </Row>
      <Card><Text variant="strong">{c.title}</Text><Text variant="small">{[c.caseNo, caseCourtLabel(c)].filter(Boolean).join(' • ')}</Text></Card>
      <Card>
        <FeeItems caseItem={c} items={fees.items} />
        <Divider />
        {[['Total Billed', fees.total], ['Amount Paid', fees.paid], ['Balance Due', fees.due]].map(([label, v]) => <Row key={label}><Text variant={label === 'Balance Due' ? 'subheading' : 'body'} style={{ flex: 1 }}>{label}</Text><Text variant={label === 'Balance Due' ? 'subheading' : 'strong'}>{formatCurrency(v)}</Text></Row>)}
      </Card>
      <Text variant="small" center>Thank you for engaging our services. Please contact us for any billing queries.</Text>
    </Sheet>
  )
}

export default function CaseSheets() {
  const { cases, isAssociate, transactionCaseId, invoiceCaseId, feeOnlyCaseId, nextHearingCaseId } = useApp()
  const find = id => (id ? cases.find(c => c.id === id) : null)
  const [t, i, n] = [find(transactionCaseId), find(invoiceCaseId), find(nextHearingCaseId)]
  return (
    <>
      {!isAssociate && t && <Transactions caseItem={t} />}
      {!isAssociate && i && <Invoice caseItem={i} />}
      {feeOnlyCaseId && <EditFee key={feeOnlyCaseId} caseItem={find(feeOnlyCaseId)} />}
      {n && <NextHearing key={n.id} caseItem={n} />}
    </>
  )
}
