import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { discountPercent } from '../../constants/plans'
import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { getErrorMessage } from '../../utils/errorMessages'
import { Badge, Button, Card, Check, Field, Input, Notice, Row, Segmented, Select, Sheet, Text, Toggle } from '../../ui'
import { Editor, Record, Records, useDraft, useRecords } from './kit'

const PERIODS = { month: { price: 'priceMonthly', discount: 'discountPrice', free: 'freeMonthly', word: '' }, year: { price: 'priceYearly', discount: 'discountPriceYearly', free: 'freeYearly', word: 'yearly ' } }
const AUDIENCES = [['ADVOCATE', 'Advocates (landing page and My Plan)'], ['BUSINESS', 'Business accounts only (hidden from advocates)'], ['BOTH', 'Both advocates and business accounts'], ['CORPORATE', 'Corporate accounts only (hidden from advocates)']]
const blank = v => v === '' || v == null
const zero = v => !blank(v) && Number(v) === 0
const priced = v => !blank(v) && Number(v) > 0
const orNull = v => (blank(v) ? null : Number(v))
const monthlyToo = p => ({ freeMonthly: true, ...(priced(p.priceMonthly) ? { discountPrice: '0' } : {}) })

function freePatch(p, period, on) {
  const f = PERIODS[period]
  if (!on) return { [f.free]: false, ...(zero(p[f.discount]) ? { [f.discount]: '' } : {}) }
  return { [f.free]: true, ...(priced(p[f.price]) ? { [f.discount]: '0' } : {}), ...(period === 'year' ? monthlyToo(p) : {}) }
}
function discountPatch(p, period, value) {
  const f = PERIODS[period]
  if (zero(value) && priced(p[f.price])) return { [f.discount]: value, [f.free]: true, ...(period === 'year' ? monthlyToo(p) : {}) }
  return zero(p[f.discount]) ? { [f.discount]: value, [f.free]: false } : { [f.discount]: value }
}
function priceError(p, period) {
  const f = PERIODS[period]
  if (!blank(p[f.price]) && Number(p[f.price]) < 0) return `The ${f.word}price must be 0 or more, or left blank`
  if (blank(p[f.discount])) return ''
  if (Number(p[f.discount]) < 0) return `The ${f.word}discount price must be 0 or more, or left blank`
  if (!priced(p[f.price])) return `Enter a ${f.word}price before adding a ${f.word}discount price`
  return Number(p[f.discount]) >= Number(p[f.price]) ? `The ${f.word}discount price must be lower than the ${f.word}price` : ''
}
const summary = p => {
  if (p.freeMonthly || p.freeYearly) return 'Free'
  const raw = blank(p.discountPrice) ? p.priceMonthly : p.discountPrice
  return blank(raw) ? 'Contact us' : Number(raw) <= 0 ? 'Free' : `₹${Number(raw).toLocaleString('en-IN')}/month`
}
const nameOf = (p, plans) => (plans.filter(x => x.name === p.name).length > 1 ? `${p.name} (${p.code})` : p.name)

function Pricing({ v, period, patch }) {
  const f = PERIODS[period]
  const percent = discountPercent(v[f.price], v[f.discount])
  const locked = period === 'month' && !!v.freeYearly
  return (
    <Card>
      <Text variant="heading">{period === 'month' ? 'Monthly' : 'Yearly'} price</Text>
      <Input label={`Price (₹/${period})`} keyboardType="number-pad" value={v[f.price]} placeholder="Blank = no price" onChange={x => patch({ [f.price]: x.replace(/[^\d]/g, '') })} />
      <Input label={`Discount price (₹/${period})`} keyboardType="number-pad" value={v[f.discount]} placeholder="Blank = no discount" hint={percent ? `${percent}% off` : ''} onChange={x => patch(discountPatch(v, period, x.replace(/[^\d]/g, '')))} />
      <Toggle label="Free (100% off)" note={locked ? 'The yearly plan is free, so the monthly plan is free too' : ''} disabled={locked} checked={!!v[f.free] || locked} onChange={on => patch(freePatch(v, period, on))} />
    </Card>
  )
}

function PlanEditor({ plan, plans, catalog, onSaved, onClose }) {
  const { addToast } = useApp()
  const isNew = !plan
  const { form: v, patch, set, dirty } = useDraft(() => (plan ? { ...plan, associateLimit: String(plan.associateLimit ?? ''), sortOrder: String(plan.sortOrder ?? ''), featuresText: (plan.features || []).join('\n'), featureKeys: plan.featureKeys ?? Object.keys(catalog) }
    : { code: '', name: '', tagline: '', priceMonthly: '', discountPrice: '', priceYearly: '', discountPriceYearly: '', comingSoon: false, freeMonthly: false, freeYearly: false, enabled: true, audience: 'ADVOCATE', mostPopular: false, associateLimit: '0', featuresText: '', featureKeys: [] }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save() {
    const issue = isNew && !v.code.trim() ? 'Enter a plan code, for example GOLD' : !v.name.trim() ? 'Enter a name for the plan' : priceError(v, 'month') || priceError(v, 'year')
      || (v.freeYearly && !priced(v.priceYearly) ? 'Enter a yearly price before making the yearly plan free' : '') || (v.associateLimit === '' || Number.isNaN(Number(v.associateLimit)) || Number(v.associateLimit) < -1 ? 'Associates must be -1 (unlimited), 0 or more' : '')
    setError(issue)
    if (issue) return
    const body = {
      name: v.name.trim(), tagline: (v.tagline || '').trim(), priceMonthly: orNull(v.priceMonthly), discountPrice: orNull(v.discountPrice), priceYearly: orNull(v.priceYearly), discountPriceYearly: orNull(v.discountPriceYearly),
      comingSoon: !!v.comingSoon, freeMonthly: !!v.freeMonthly, freeYearly: !!v.freeYearly, enabled: v.enabled !== false, audience: v.audience || 'ADVOCATE', mostPopular: !!v.mostPopular, associateLimit: Number(v.associateLimit),
      features: v.featuresText.split('\n').map(x => x.trim()).filter(Boolean), featureKeys: v.featureKeys, sortOrder: isNew ? plans.reduce((m, x) => Math.max(m, Number(x.sortOrder) || 0), 0) + 1 : Number(v.sortOrder),
    }
    setBusy(true)
    try {
      const saved = isNew ? await api.admin.plans.create({ code: v.code.trim(), ...body }) : await api.admin.plans.update(plan.id, body)
      addToast(`${saved.name} plan ${isNew ? 'added' : 'saved'}`)
      onSaved()
    } catch (e) {
      setError(getErrorMessage(e, isNew ? 'Could not add the plan' : 'Save failed'))
    } finally {
      setBusy(false)
    }
  }
  const toggleKey = key => patch({ featureKeys: v.featureKeys.includes(key) ? v.featureKeys.filter(k => k !== key) : [...v.featureKeys, key] })
  return (
    <Editor title={isNew ? 'New plan' : `${plan.name} plan`} tall dirty={dirty} busy={busy} onSave={save} onClose={onClose} saveLabel={isNew ? 'Add plan' : 'Save Plan'}>
      {!!error && <Notice tone="error">{error}</Notice>}
      {isNew && <Input label="Code" required value={v.code} maxLength={30} autoCapitalize="characters" placeholder="GOLD" onChange={x => patch({ code: x.toUpperCase() })} hint="The code cannot be changed later." />}
      <Input label="Name" required value={v.name} onChange={set('name')} />
      <Input label="Tagline" value={v.tagline} onChange={set('tagline')} />
      <Input label="Associates" value={v.associateLimit} onChange={set('associateLimit')} keyboardType="numbers-and-punctuation" hint="-1 means unlimited" />
      {!isNew && <Input label="Display order" value={v.sortOrder} onChange={set('sortOrder')} keyboardType="number-pad" />}
      <Pricing v={v} period="month" patch={patch} />
      <Pricing v={v} period="year" patch={patch} />
      <Select label="Shown to" searchable={false} value={v.audience || 'ADVOCATE'} onChange={set('audience')} options={AUDIENCES.map(([value, label]) => ({ value, label }))} />
      <Toggle label="Coming soon" note="Not open for sign-up yet" checked={!!v.comingSoon} onChange={set('comingSoon')} />
      <Toggle label="Most popular" note="Shows the Most popular badge" checked={!!v.mostPopular} onChange={set('mostPopular')} />
      <Toggle label="Disable this plan" note="Hidden from everyone, cannot be chosen or assigned" checked={v.enabled === false} onChange={on => patch({ enabled: !on })} />
      <Input label="Features (one per line)" multiline rows={6} value={v.featuresText} onChange={set('featuresText')} />
      <Field label="Unlocked app features" hint="What this plan can actually use">{Object.entries(catalog).map(([key, label]) => <Check key={key} label={label} checked={v.featureKeys.includes(key)} onChange={() => toggleKey(key)} />)}</Field>
    </Editor>
  )
}

function RemovePlan({ plan, plans, onDone, onClose }) {
  const { addToast } = useApp()
  const [to, setTo] = useState('')
  const [busy, setBusy] = useState(false)
  const used = plan.usersCount > 0
  async function remove() {
    setBusy(true)
    try { await api.admin.plans.remove(plan.id, used ? to : undefined); addToast(used ? `${plan.name} plan removed, its accounts moved to ${plans.find(x => x.code === to)?.name || to}` : `${plan.name} plan removed`); onDone() } catch (e) { addToast(getErrorMessage(e, 'Could not remove the plan'), 'error'); setBusy(false) }
  }
  return (
    <Sheet title={`Remove the ${plan.name} plan?`} onClose={onClose} footer={<><Button fill title="Cancel" onPress={onClose} /><Button fill kind="solidDanger" title={used ? 'Move and remove' : 'Yes, remove'} busy={busy} disabled={used && !to} onPress={remove} /></>}>
      {used ? <Select label={`${plan.usersCount} ${plan.usersCount === 1 ? 'account is' : 'accounts are'} on this plan. Move them to`} value={to} onChange={setTo} options={plans.filter(x => x.code !== plan.code && x.enabled !== false && !x.comingSoon).map(x => ({ value: x.code, label: nameOf(x, plans) }))} placeholder="Select a plan" /> : <Text>No accounts are on this plan.</Text>}
    </Sheet>
  )
}

function MoveAccounts({ plans, onMoved }) {
  const { addToast } = useApp()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const label = code => plans.find(p => p.code === code)?.name || code
  async function run(dryRun) {
    if (from === to) { setError('Choose two different plans'); return }
    setBusy(dryRun ? 'check' : 'move')
    setError('')
    try {
      const res = await api.admin.plans.migrate({ fromCode: from, toCode: to, dryRun })
      if (dryRun) setPreview(res)
      else { setPreview(null); addToast(`${res.moved} ${res.moved === 1 ? 'account' : 'accounts'} moved from ${label(from)} to ${label(to)}${res.skipped.length ? `, ${res.skipped.length} left as they are` : ''}`); onMoved() }
    } catch (e) {
      setError(getErrorMessage(e, 'Could not move the accounts'))
    } finally {
      setBusy('')
    }
  }
  return (
    <Card>
      <Text variant="heading">Move all accounts to another plan</Text>
      <Text variant="small">Switches every advocate on one plan to another plan in one go. Check first to see who would move. Advocates with more associates than the new plan allows stay on their old plan and are listed.</Text>
      <Select label="From plan" value={from} onChange={v => { setFrom(v); setPreview(null) }} options={plans.map(p => ({ value: p.code, label: nameOf(p, plans) }))} placeholder="Select a plan" />
      <Select label="To plan" value={to} onChange={v => { setTo(v); setPreview(null) }} options={plans.filter(p => p.code !== from && p.enabled !== false && !p.comingSoon).map(p => ({ value: p.code, label: nameOf(p, plans) }))} placeholder="Select a plan" />
      {!!error && <Notice tone="error">{error}</Notice>}
      {preview && <View style={{ gap: 6 }}><Text>{preview.moved} of {preview.total} {preview.total === 1 ? 'account' : 'accounts'} on {label(preview.fromCode)} will move to {label(preview.toCode)}.</Text>{preview.skipped.length > 0 && <Text variant="strong">These stay on {label(preview.fromCode)}:</Text>}{preview.skipped.map(u => <Text key={u.id} variant="small">{u.name} ({u.email}): {u.reason}</Text>)}</View>}
      <Row><Button fill title="Check" busy={busy === 'check'} disabled={!from || !to} onPress={() => run(true)} />{preview?.moved > 0 && <Button fill kind="gold" title={`Move ${preview.moved}`} busy={busy === 'move'} onPress={() => run(false)} />}</Row>
    </Card>
  )
}

export default function Plans({ refreshKey }) {
  const data = useRecords(() => api.admin.plans.list(), 'Could not load plans', [refreshKey])
  const { rows: catalogRows } = useRecords(async () => [await api.admin.plans.catalog()], 'Could not load the feature list', [])
  const catalog = catalogRows[0] || {}
  const [open, setOpen] = useState(null)
  const [view, setView] = useState('plans')
  const plans = useMemo(() => [...data.rows].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)), [data.rows])
  const done = () => { setOpen(null); data.load(true) }
  return (
    <>
      <Segmented options={[{ value: 'plans', label: 'Plans' }, { value: 'move', label: 'Move accounts' }]} value={view} onChange={setView} />
      {view === 'move' ? <MoveAccounts plans={plans} onMoved={() => data.load(true)} /> : (
        <>
          <Button kind="gold" icon="plus" title="Add plan" onPress={() => setOpen({ kind: 'edit' })} />
          <Records data={data} items={plans} noun="plan" renderItem={p => (
            <Record key={p.code} title={p.name} note={`${p.code} · ${summary(p)} · ${p.usersCount ?? 0} ${p.usersCount === 1 ? 'account' : 'accounts'}`} accent={p.mostPopular ? '#C9A84C' : undefined}>
              <Row wrap gap={6}>{p.enabled === false && <Badge label="Disabled" color="#A32D2D" />}{!!p.comingSoon && <Badge label="Coming soon" />}{!!p.mostPopular && <Badge label="Most popular" color="#8a6b1c" />}<Badge label={p.associateLimit < 0 ? 'Unlimited associates' : `${p.associateLimit} associate${p.associateLimit === 1 ? '' : 's'}`} /></Row>
              <Row gap={8}><Button small icon="edit" title="Edit" onPress={() => setOpen({ kind: 'edit', plan: p })} />{plans.length > 1 && <Button small kind="danger" title="Remove plan" onPress={() => setOpen({ kind: 'remove', plan: p })} />}</Row>
            </Record>
          )} />
        </>
      )}
      {open?.kind === 'edit' && <PlanEditor key={open.plan?.id || 'new'} plan={open.plan} plans={plans} catalog={catalog} onSaved={done} onClose={() => setOpen(null)} />}
      {open?.kind === 'remove' && <RemovePlan plan={open.plan} plans={plans} onDone={done} onClose={() => setOpen(null)} />}
    </>
  )
}
