import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useApp } from '../../context/AppContext'
import useSessionState from '../../hooks/useSessionState'
import api from '../../services/api'
import { confirmDialog } from '../../utils/confirmDialog'
import { buildFeeRules, COURT_TYPES, DEFAULT_CONFIG, FEE_KINDS, SCALE_NAMES } from '../../utils/courtFeesAct'
import { Badge, Button, Card, Chips, Columns, Empty, Input, Notice, Reorder, Row, Select, Skeleton, Text } from '../../ui'
import { Editor, Record, useDraft, useRecords, useTask } from './kit'

const SECTIONS = [['types', 'Case types'], ['states', 'States'], ['scales', 'Fee scales'], ['quick', 'Quick reference'], ['notes', 'Notes']].map(([value, label]) => ({ value, label }))
const SCALES = Object.entries(SCALE_NAMES).map(([value, label]) => ({ value, label }))
const BAND = [['base', 'Base fee (₹)'], ['stepSize', 'Block size (₹)'], ['stepFee', 'Fee per block (₹)'], ['percent', '% of value']]
const clone = o => JSON.parse(JSON.stringify(o))
const rupees = n => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const num = v => (v === '' || v == null ? null : Number(v))
const decimal = v => v.replace(/[^\d.]/g, '')
const Num = ({ value, onChange, ...rest }) => <Input keyboardType="decimal-pad" value={value ?? ''} onChange={v => onChange(decimal(v))} {...rest} />

function withDefaults(config) {
  const c = clone(config || DEFAULT_CONFIG)
  if (!Array.isArray(c.caseTypes)) c.caseTypes = clone(DEFAULT_CONFIG.caseTypes)
  if (!Array.isArray(c.quickRef)) c.quickRef = clone(DEFAULT_CONFIG.quickRef)
  if (!Array.isArray(c.jurisdictions) || !c.jurisdictions.length) c.jurisdictions = clone(DEFAULT_CONFIG.jurisdictions)
  if (!Array.isArray(c.notes)) c.notes = clone(DEFAULT_CONFIG.notes)
  if (!Array.isArray(c.forums) || !c.forums.length) c.forums = clone(DEFAULT_CONFIG.forums)
  c.scales = { ...clone(DEFAULT_CONFIG.scales), ...c.scales }
  return c
}

function cleaned(config) {
  const c = clone(config)
  Object.values(c.scales).forEach(s => {
    s.maxFee = num(s.maxFee)
    if (s.maxFee === null) delete s.maxFee
    s.slabs = s.slabs.map((b, i) => ({ upTo: i === s.slabs.length - 1 ? null : num(b.upTo), ...Object.fromEntries(BAND.map(([k]) => [k, num(b[k])]).filter(e => e[1] !== null)) }))
  })
  c.forums = c.forums.map((f, i) => ({ upTo: i === c.forums.length - 1 ? null : num(f.upTo), label: String(f.label).trim() }))
  c.jurisdictions = c.jurisdictions.map(j => ({ key: j.key, label: String(j.label).trim(), scale: j.scale, notes: (j.notes || []).map(x => String(x).trim()).filter(Boolean) }))
  c.notes = c.notes.map(x => String(x).trim()).filter(Boolean)
  c.quickRef = c.quickRef.map(r => {
    const value = num(r.value)
    const byType = r.mode === 'caseType'
    return { label: String(r.label || '').trim(), mode: byType ? 'caseType' : 'adv', ...(value !== null ? { value } : {}), ...(byType ? { caseType: r.caseType } : {}) }
  }).filter(r => r.label)
  return c
}

const rising = list => { let last = 0; return list.slice(0, -1).every(b => { const ok = b.upTo !== null && b.upTo > last; last = b.upTo; return ok }) }

function problem(c) {
  const scale = SCALES.find(s => !rising(c.scales[s.value].slabs))
  if (scale) return `${scale.label}: each band's upper limit must be a number above the previous band's`
  if (COURT_TYPES.some(t => !c.caseTypes.some(r => r.caseType === t.value))) return 'Every case type needs a fee'
  if (!c.jurisdictions.length) return 'Add at least one State'
  if (c.jurisdictions.some(j => !j.label)) return 'Every State needs a name'
  if (c.jurisdictions.some(j => !c.scales[j.scale])) return 'Every State needs a fee scale'
  if (!rising(c.forums)) return 'Consumer forums: each upper limit must be a number above the previous one'
  return c.forums.some(f => !f.label) ? 'Every consumer forum needs a name' : ''
}

const feeText = f => (f.kind === 'fixed' ? (Number(f.amount) === 0 ? 'Nil' : `Fixed ${rupees(f.amount)}`) : f.kind === 'adv' ? 'Ad valorem scale' : f.kind === 'half' ? 'Half of ad valorem' : SCALE_NAMES[f.scale] || 'Own fee scale')

function RuleEditor({ type, rule, onDone, onClose }) {
  const { form: f, patch, dirty } = useDraft({ label: rule?.label || '', kind: rule?.kind || 'adv', amount: rule?.amount ?? '', scale: rule?.scale || 'adValorem', mult: rule?.mult ?? '', valueLabel: rule?.valueLabel || '', ref: rule?.ref || '' })
  const [error, setError] = useState('')
  function done() {
    const issue = !f.label.trim() ? 'Enter the fee name' : f.kind === 'fixed' && f.amount === '' ? 'Enter the fixed fee (0 for no fee)' : f.kind !== 'fixed' && f.mult !== '' && !(Number(f.mult) > 0) ? 'The multiplier must be above 0, or left blank' : ''
    setError(issue)
    if (issue) return
    onDone({ caseType: type.value, label: f.label.trim(), kind: f.kind, ref: f.ref.trim(), ...(f.kind === 'fixed' ? { amount: Number(f.amount) } : { ...(f.kind === 'scale' ? { scale: f.scale } : {}), ...(f.mult !== '' && Number(f.mult) !== 1 ? { mult: Number(f.mult) } : {}), valueLabel: f.valueLabel.trim() || 'Claim / Subject Matter Value (₹)' }) })
  }
  return (
    <Editor title={type.label} subtitle="Edit fee" dirty={dirty} saveLabel="Done" onSave={done} onClose={onClose}>
      {!!error && <Notice tone="error">{error}</Notice>}
      <Input label="Fee name" required value={f.label} onChange={label => patch({ label })} />
      <Select label="Fee type" searchable={false} value={f.kind} onChange={kind => patch({ kind })} options={FEE_KINDS} />
      {f.kind === 'fixed' && <Num label="Fixed fee (₹)" required value={f.amount} onChange={amount => patch({ amount })} />}
      {f.kind === 'scale' && <Select label="Fee scale" value={f.scale} onChange={scale => patch({ scale })} options={SCALES} />}
      {f.kind !== 'fixed' && <><Input label="Label of the value the user enters" value={f.valueLabel} onChange={valueLabel => patch({ valueLabel })} placeholder="e.g. Amount claimed (₹)" /><Num label="Value multiplier (optional)" value={f.mult} onChange={mult => patch({ mult })} placeholder="e.g. 10 for maintenance" /></>}
      <Input label="Reference (section / article)" value={f.ref} onChange={ref => patch({ ref })} placeholder="e.g. Sch. II, Art. 17(vi)" />
    </Editor>
  )
}

function Scales({ cfg, update }) {
  const [name, setName] = useSessionState('admin_fee_scale', 'adValoremDelhi')
  const [value, setValue] = useState('')
  const s = cfg.scales[name]
  const forums = cfg.forums
  const blank = { upTo: '', base: '', stepSize: '', stepFee: '', percent: '' }
  return (
    <>
      <Select label="Fee scale" value={name} onChange={setName} options={SCALES} />
      <Card><Num label="Try this scale" value={value} onChange={setValue} placeholder="Value (₹)" /><Text variant="strong">{Number(value) > 0 ? `Fee: ${rupees(buildFeeRules(cfg).feeOfScale(name, Number(value)))}` : 'Enter a value to see the fee'}</Text></Card>
      <Text variant="small">Each band runs from the previous band's upper limit to its own. A band charges either a % of the whole value, a base fee plus an amount for every block of the given size (or part of one) above where the band starts, or just the base fee. The last band has no upper limit. In a State table every band is a flat fee for values up to its limit, and the last band adds the fee per block above the last listed value.</Text>
      <Num label="Maximum fee (₹, optional)" value={s.maxFee} onChange={v => update(n => { n.scales[name].maxFee = v })} />
      <Bands key={name} slabs={s.slabs} onChange={fn => update(n => fn(n.scales[name].slabs))} blank={blank} />
      <Text variant="title">Consumer forum by value</Text>
      <Button icon="plus" title="Add forum" onPress={() => update(n => n.forums.splice(n.forums.length - 1, 0, { upTo: '', label: '' }))} />
      <Columns>
        {forums.map((f, i) => (
          <Card key={i}>
            {i === forums.length - 1 ? <Badge label="No upper limit" /> : <Num label="Up to (₹)" value={f.upTo} onChange={v => update(n => { n.forums[i].upTo = v })} />}
            <Input label="Forum" value={f.label} onChange={v => update(n => { n.forums[i].label = v })} />
            {i < forums.length - 1 && <Button small kind="danger" title="Remove" onPress={() => update(n => n.forums.splice(i, 1))} />}
          </Card>
        ))}
      </Columns>
    </>
  )
}

function Bands({ slabs, onChange, blank }) {
  const [limit, setLimit] = useState(12)
  const last = slabs.length - 1
  const card = (b, i) => (
    <Card key={i}>
      <Row><Text variant="heading" style={{ flex: 1 }}>{i === last ? 'Last band, no upper limit' : `Band ${i + 1}`}</Text>{i !== last && <Button small kind="danger" title="Remove" onPress={() => onChange(s => s.splice(i, 1))} />}</Row>
      {i !== last && <Num label="Up to (₹)" value={b.upTo} onChange={v => onChange(s => { s[i].upTo = v })} />}
      {[BAND.slice(0, 2), BAND.slice(2)].map(pair => <Row key={pair[0][0]} gap={10}>{pair.map(([k, label]) => <View key={k} style={{ flex: 1 }}><Num label={label} value={b[k]} onChange={v => onChange(s => { s[i][k] = v })} /></View>)}</Row>)}
    </Card>
  )
  return (
    <>
      <Row><Text variant="small" style={{ flex: 1 }}>{slabs.length} bands</Text><Button small icon="plus" title="Add band" onPress={() => { onChange(s => s.splice(s.length - 1, 0, { ...blank })); setLimit(n => Math.max(n, slabs.length + 1)) }} /></Row>
      <Columns>{slabs.slice(0, limit).map(card)}</Columns>
      {limit < slabs.length && <><Button kind="soft" icon="chevron-down" title={`See more (${slabs.length - limit})`} onPress={() => setLimit(n => n + 30)} />{card(slabs[last], last)}</>}
    </>
  )
}

export default function FeeRules({ refreshKey }) {
  const { addToast } = useApp()
  const { rows, loading, error, load } = useRecords(async () => [withDefaults((await api.admin.feeCalculator.get())?.config)], 'Could not load the fee rules', [refreshKey])
  const [cfg, setCfg] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [section, setSection] = useSessionState('admin_fee_section', 'types')
  const [open, setOpen] = useState(null)
  const [busy, run] = useTask()
  useEffect(() => { if (rows[0]) { setCfg(rows[0]); setDirty(false) } }, [rows])
  if (!cfg) return loading || rows[0] ? <Skeleton count={4} /> : <Notice tone="error" action="Retry" onAction={() => load()}>{error}</Notice>
  const update = fn => { setCfg(c => { const n = clone(c); fn(n); return n }); setDirty(true) }
  const accept = r => { setCfg(withDefaults(r?.config)); setDirty(false) }
  async function save() {
    const next = cleaned(cfg)
    const issue = problem(next)
    if (issue) { addToast(issue, 'error'); return }
    const r = await run('save', () => api.admin.feeCalculator.save(next), { done: 'Fee calculator saved', problem: 'Could not save the fee rules' })
    if (r) accept(r)
  }
  async function reset() {
    if (!(await confirmDialog({ title: 'Reset the fee calculator?', message: 'Replace all rules with the Court Fees Act defaults?', confirmLabel: 'Yes, reset', danger: true }))) return
    const r = await run('reset', () => api.admin.feeCalculator.reset(), { done: 'Fee calculator reset to the Court Fees Act defaults', problem: 'Could not reset the fee rules' })
    if (r) accept(r)
  }
  const arrange = (key, items) => setOpen({ kind: 'sort', key, items: items.map((x, i) => ({ id: `r${i}`, label: x.label || x || '(blank)' })), source: cfg[key] })
  const state = (i, p) => update(n => Object.assign(n.jurisdictions[i], p))
  const quick = (i, p) => update(n => Object.assign(n.quickRef[i], p))
  const shown = buildFeeRules(cfg).quickRef
  return (
    <>
      <Chips filter options={SECTIONS} value={section} onChange={setSection} />
      <Row gap={8}><Button fill kind="gold" title={dirty ? 'Save changes' : 'Saved'} busy={busy === 'save'} disabled={!dirty} onPress={save} /><Button fill title="Reset to defaults" busy={busy === 'reset'} onPress={reset} /></Row>
      {section === 'types' && (
        <>
          <Text variant="small">Each case type has one fee. The calculator shows it as soon as the user picks the case type, asking for a claim value only when the fee depends on one.</Text>
          <Columns>{COURT_TYPES.map(t => { const f = cfg.caseTypes.find(r => r.caseType === t.value); return <Record key={t.value} title={t.label} note={f?.label || 'Not set'} rows={[{ label: 'Fee', value: f ? `${feeText(f)}${f.mult > 1 ? ` × ${f.mult} value` : ''}` : '—', wide: true }, { label: 'Reference', value: f?.ref, wide: true }]}><Row><Button small icon="edit" title="Edit" onPress={() => setOpen({ kind: 'rule', type: t, rule: f })} /></Row></Record> })}</Columns>
        </>
      )}
      {section === 'states' && (
        <>
          <Text variant="small">The calculator lets the user pick one of these States for ad valorem fees (plaints, appeals, reviews). Each State uses one of the ad valorem fee scales; its notes, one per line, are shown with the result. The first State is the default.</Text>
          <Row gap={8}><Button fill icon="plus" title="Add State" onPress={() => update(n => { let i = 1; while (n.jurisdictions.some(j => j.key === `state${i}`)) i += 1; n.jurisdictions.push({ key: `state${i}`, label: '', scale: 'adValorem', notes: [] }) })} /><Button fill title="Arrange" onPress={() => arrange('jurisdictions', cfg.jurisdictions)} /></Row>
          <Columns>{cfg.jurisdictions.map((j, i) => (
            <Card key={j.key}>
              {i === 0 && <Badge label="Default" color="#0F6E56" />}
              <Input label="State / Union Territory" value={j.label} onChange={label => state(i, { label })} />
              <Select label="Ad valorem scale" value={j.scale} onChange={scale => state(i, { scale })} options={SCALES.filter(x => x.value.startsWith('adValorem'))} />
              <Input label="Notes (one per line)" multiline value={(j.notes || []).join('\n')} onChange={v => state(i, { notes: v.split('\n') })} />
              {cfg.jurisdictions.length > 1 && <Button small kind="danger" title="Remove" onPress={() => update(n => n.jurisdictions.splice(i, 1))} />}
            </Card>
          ))}</Columns>
        </>
      )}
      {section === 'scales' && <Scales cfg={cfg} update={update} />}
      {section === 'quick' && (
        <>
          <Text variant="small">Example fees shown in the "Quick Reference" card. The fee is calculated from the rules above, so it always matches the calculator. Ad valorem rows are shown here for the first (default) State.</Text>
          <Row gap={8}><Button fill icon="plus" title="Add row" onPress={() => update(n => n.quickRef.push({ label: '', mode: 'adv', value: '' }))} />{cfg.quickRef.length > 1 && <Button fill title="Arrange" onPress={() => arrange('quickRef', cfg.quickRef)} />}</Row>
          {cfg.quickRef.length === 0 && <Empty icon="calculator" title="No rows" />}
          <Columns>{cfg.quickRef.map((r, i) => (
            <Card key={i}>
              <Input label="Label" value={r.label} onChange={label => quick(i, { label })} />
              <Select label="Fee of" value={r.mode === 'caseType' ? r.caseType : 'adv'} onChange={v => quick(i, v === 'adv' ? { mode: 'adv', caseType: undefined } : { mode: 'caseType', caseType: v })} options={[{ value: 'adv', label: 'Ad valorem scale (civil suit)' }, ...COURT_TYPES]} />
              <Num label="On value (₹)" value={r.value} onChange={value => quick(i, { value })} placeholder="If needed" />
              <Row><Text variant="strong" style={{ flex: 1 }}>Shows {shown.find(x => x[0] === r.label)?.[1] || '—'}</Text><Button small kind="danger" title="Remove" onPress={() => update(n => n.quickRef.splice(i, 1))} /></Row>
            </Card>
          ))}</Columns>
        </>
      )}
      {section === 'notes' && (
        <>
          <Text variant="small">Notes are listed under "Important Notes" in the calculator, in this order, after the State's own notes (edited in the States tab).</Text>
          <Row gap={8}><Button fill icon="plus" title="Add note" onPress={() => update(n => n.notes.push(''))} />{cfg.notes.length > 1 && <Button fill title="Arrange" onPress={() => arrange('notes', cfg.notes)} />}</Row>
          {cfg.notes.length === 0 && <Empty icon="note" title="No notes" />}
          {cfg.notes.map((note, i) => <Card key={i}><Input label={`Note ${i + 1}`} multiline rows={2} value={note} onChange={v => update(n => { n.notes[i] = v })} /><Row><Button small kind="danger" title="Remove" onPress={() => update(n => n.notes.splice(i, 1))} /></Row></Card>)}
        </>
      )}
      {open?.kind === 'rule' && <RuleEditor type={open.type} rule={open.rule} onClose={() => setOpen(null)} onDone={rule => { update(n => { const i = n.caseTypes.findIndex(r => r.caseType === rule.caseType); if (i >= 0) n.caseTypes[i] = rule; else n.caseTypes.push(rule) }); setOpen(null) }} />}
      {open?.kind === 'sort' && <Reorder title="Arrange" items={open.items} onClose={() => setOpen(null)} onMove={ids => update(n => { n[open.key] = ids.map(id => clone(open.source[Number(id.slice(1))])) })} />}
    </>
  )
}
