import { useEffect, useMemo, useState } from 'react'
import { View } from 'react-native'
import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { formatDisplayDate } from '../../utils/dateUtils'
import { feeTypeIcon, feeTypeLabel, feeTypesFor, stageTotal } from '../../utils/feeUtils'
import { formatCurrency } from '../../utils/formatUtils'
import { Badge, Button, Card, DateField, Icon, IconButton, Input, Loading, Row, Segmented, Text, useColors } from '../../ui'

export const Money = props => <Input prefix="₹" keyboardType="decimal-pad" {...props} />
const PAID = [{ value: false, label: 'Unpaid' }, { value: true, label: 'Paid' }]

function HearingFee({ row, decided, receivedOnly, onChange, onRemove }) {
  const has = Number(decided) > 0
  const own = row.amount === '' || row.amount == null ? '' : row.amount
  const received = row.amountReceived ?? ''
  const fee = has ? Number(decided) || 0 : own
  const left = Math.max((Number(fee) || 0) - (Number(received) || 0), 0)
  return (
    <Card>
      <Row><Text variant="strong" style={{ flex: 1 }}>{row.date ? formatDisplayDate(row.date) : 'No date'}</Text>{has && <Badge label={`Hearing fee ${formatCurrency(decided)}`} />}{onRemove && <IconButton small icon="close" label="Remove this fee entry" onPress={onRemove} />}</Row>
      {!has && !receivedOnly && <Money label="Fee for this hearing" value={own} onChange={v => onChange('amount', v)} />}
      <Money label="Received" value={received} onChange={v => onChange('amountReceived', v)} placeholder="Amount received" />
      {!receivedOnly && fee !== '' && <Text variant="small">{left > 0 ? `Remaining: ${formatCurrency(left)}` : 'Fully received'}</Text>}
    </Card>
  )
}

export default function CaseFees({ form, setForm, addRow, updateRow, removeRow, corporatePanel, hasClient = true, updateMode, caseId, focusDate, readOnly, hideHearingFees }) {
  const c = useColors()
  const { newCaseForm, setNewCaseForm, addHearingFeeRow, updateHearingFeeRow, removeHearingFeeRow } = useApp()
  const fee = form || newCaseForm
  const setFee = setForm || setNewCaseForm
  const add = addRow || addHearingFeeRow
  const update = updateRow || updateHearingFeeRow
  const remove = removeRow || removeHearingFeeRow
  const hearingFees = fee.hearingFees || []
  const stages = fee.stageFees || []
  const types = feeTypesFor({ corporatePanel, hasClient })
  const allowed = types.map(t => t.value)
  const type = allowed.includes(fee.feeType) ? fee.feeType : allowed[0]
  const key = allowed.join('|')
  const day = updateMode && !!focusDate
  const [loading, setLoading] = useState(false)
  const set = field => value => setFee(f => ({ ...f, [field]: value }))

  useEffect(() => { setFee(f => (allowed.includes(f.feeType) ? f : { ...f, feeType: allowed[0] })) }, [key])
  useEffect(() => {
    if (!updateMode || type !== 'DATEWISE' || !caseId) return undefined
    let live = true
    setLoading(true)
    const blank = date => ({ id: `h-${date}`, date, amount: '', amountReceived: '', paid: false })
    api.cases.hearings(caseId).then(rows => {
      if (!live) return
      const dates = (Array.isArray(rows) ? rows : []).map(h => h.date).filter(Boolean)
      setFee(f => {
        const known = new Map((f.hearingFees || []).map(r => [r.date, r]))
        const merged = dates.map(d => known.get(d) || blank(d))
        if (focusDate && !merged.some(r => r.date === focusDate)) merged.push(known.get(focusDate) || blank(focusDate))
        return { ...f, hearingFees: merged }
      })
    }).catch(() => {}).finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [updateMode, type, caseId, focusDate])

  const dated = useMemo(() => (focusDate ? hearingFees.filter(r => r.date === focusDate) : [...hearingFees]).sort((a, b) => (a.date || '').localeCompare(b.date || '')), [hearingFees, focusDate])
  const today = hearingFees.find(r => r.date === focusDate)
  const kind = <Row><Icon name={feeTypeIcon(readOnly ? fee.feeType : type)} color={c.goldText} /><Text variant="strong">{feeTypeLabel(readOnly ? fee.feeType : type)}</Text></Row>
  const total = <Row><Text style={{ flex: 1 }}>Total across {stages.length} {stages.length === 1 ? 'stage' : 'stages'}</Text><Text variant="subheading">{formatCurrency(stageTotal(stages))}</Text></Row>

  if (readOnly) {
    return (
      <Card>
        {kind}
        {stages.length === 0 && <Text>No stages have been set for this case.</Text>}
        {stages.map(r => <Row key={r.id}><Text style={{ flex: 1 }}>{r.name || 'Untitled'}</Text><Text variant="strong">{formatCurrency(Number(r.amount) || 0)}</Text></Row>)}
        {stages.length > 0 && total}
      </Card>
    )
  }

  const initial = (
    <View style={{ gap: 8 }}>
      <Money label="Initial Amount" value={fee.initialAmount} onChange={set('initialAmount')} placeholder={type === 'TOTAL' ? 'Paid at the start' : 'Paid at filing'} hint={fee.initialAmountDate ? `Set on ${formatDisplayDate(fee.initialAmountDate)}` : ''} />
      <Segmented options={PAID} value={!!fee.initialPaid} onChange={set('initialPaid')} />
    </View>
  )

  return (
    <View style={{ gap: 14 }}>
      {!updateMode && <Text variant="title">Fees</Text>}
      {updateMode ? kind : <Segmented options={types} value={type} onChange={set('feeType')} />}
      {corporatePanel && <Text variant="small">Corporate Panel client — billed stage wise.</Text>}

      {type === 'STAGEWISE' && (
        <>
          {stages.length === 0 && <Text color={c.muted}>No stages added yet. Add a stage, name it — Notice, Reply, Evidence, Arguments… — and enter its fee.</Text>}
          {stages.map((r, i) => {
            const change = field => value => setFee(f => ({ ...f, stageFees: f.stageFees.map(x => (x.id === r.id ? { ...x, [field]: value } : x)) }))
            return (
              <Card key={r.id}>
                <Row><Text variant="label" style={{ flex: 1 }}>Stage {i + 1}</Text><IconButton small icon="close" label={`Remove stage ${i + 1}`} onPress={() => setFee(f => ({ ...f, stageFees: f.stageFees.filter(x => x.id !== r.id) }))} /></Row>
                <Input placeholder="Stage name, e.g. Notice" maxLength={255} value={r.name} onChange={change('name')} />
                <Money placeholder="Amount" value={r.amount} onChange={change('amount')} />
              </Card>
            )
          })}
          {stages.length > 0 && total}
          <Button small icon="plus" title="Add Stage" onPress={() => setFee(f => ({ ...f, stageFees: [...(f.stageFees || []), { id: Date.now(), name: '', amount: '', paid: false }] }))} />
        </>
      )}

      {type === 'TOTAL' && !!day && (today
        ? <HearingFee row={today} decided={0} receivedOnly onChange={(f, v) => update(today.id, f, v)} onRemove={() => remove(today.id)} />
        : <Button icon="plus" title="Add Hearing Fee" onPress={() => setFee(f => ({ ...f, hearingFees: [...(f.hearingFees || []), { id: Date.now(), date: focusDate, amount: '', amountReceived: '', paid: false }] }))} />)}

      {type === 'TOTAL' && !day && (
        <>
          {initial}
          <Money label="One-Time Fee Amount" value={fee.totalFeeAmount} onChange={set('totalFeeAmount')} placeholder="e.g. 50000" hint={fee.totalFeeAmountDate ? `Set on ${formatDisplayDate(fee.totalFeeAmountDate)}` : ''} />
          {!hideHearingFees && (
            <>
              <Text variant="label">Hearing Fees</Text>
              {hearingFees.length === 0 && <Text variant="small">No hearing fees added yet — record a payment collected at a specific hearing.</Text>}
              {hearingFees.map(r => (
                <Card key={r.id}>
                  <DateField label="Hearing date" value={r.date} onChange={v => update(r.id, 'date', v)} />
                  <Money label="Received" value={r.amountReceived ?? ''} onChange={v => update(r.id, 'amountReceived', v)} />
                  <Button small kind="danger" icon="close" title="Remove" onPress={() => remove(r.id)} />
                </Card>
              ))}
              <Button small icon="plus" title="Add Hearing Fee" onPress={add} />
            </>
          )}
        </>
      )}

      {type === 'DATEWISE' && (
        <>
          {!day && initial}
          {!day && <Money label="Date-wise Amount" value={fee.dateWiseAmount} onChange={set('dateWiseAmount')} placeholder="Charged at every hearing" />}
          {!(hideHearingFees && !updateMode) && (
            <>
              <Text variant="label">{day ? "Today's Hearing Fee" : 'Hearing Dates'}</Text>
              {updateMode ? (loading ? <Loading text="Loading hearing history…" />
                : dated.length === 0 ? <Text variant="small">{focusDate ? 'No hearing recorded for this date yet.' : "No hearings recorded for this case yet — fee rows follow the case's hearing history."}</Text>
                  : dated.map(r => <HearingFee key={r.id} row={r} decided={Number(fee.dateWiseAmount) || 0} onChange={(f, v) => update(r.id, f, v)} />)
              ) : (
                <>
                  {hearingFees.length === 0 && <Text variant="small">No hearing dates added yet. Each date charges the Date-wise Amount above.</Text>}
                  {hearingFees.map(r => <Row key={r.id}><View style={{ flex: 1 }}><DateField value={r.date} onChange={v => update(r.id, 'date', v)} /></View><IconButton icon="close" label="Remove date" onPress={() => remove(r.id)} /></Row>)}
                  {hearingFees.length > 0 && <Text>{hearingFees.length} {hearingFees.length === 1 ? 'date' : 'dates'} × {formatCurrency(Number(fee.dateWiseAmount) || 0)}: <Text variant="strong">{formatCurrency(hearingFees.length * (Number(fee.dateWiseAmount) || 0))}</Text></Text>}
                  <Button small icon="plus" title="Add Date" onPress={add} />
                </>
              )}
            </>
          )}
        </>
      )}
    </View>
  )
}
