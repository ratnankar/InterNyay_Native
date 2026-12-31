import { useMemo, useState } from 'react'
import { View } from 'react-native'
import useFeeRules from '../../hooks/useFeeRules'
import usePersistedState from '../../hooks/usePersistedState'
import { COURT_TYPES } from '../../utils/courtFeesAct'
import { Button, Card, Divider, Icon, Input, makeStyles, PageHeader, Press, Row, Screen, Section, Select, Text, useColors } from '../../ui'

const rupees = n => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })}`
const useStyles = makeStyles(c => ({
  types: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  type: { flexGrow: 1, flexBasis: 148, minHeight: 104, borderRadius: 16, borderWidth: 1.4, borderColor: c.line, backgroundColor: c.surface, padding: 13, gap: 4 },
  on: { borderColor: c.gold, backgroundColor: c.goldTint },
  result: { backgroundColor: c.ink, borderRadius: 18, padding: 20, gap: 6 },
}))

export default function Calculator() {
  const s = useStyles()
  const c = useColors()
  const rules = useFeeRules()
  const { ruleOf, matterNeedsValue, chargeableValue, calcFee, consumerForum, jurisdictions, jurisdictionOf, usesJurisdiction } = rules
  const [saved, setType] = usePersistedState('fee_calc_type', 'civil')
  const [stateKey, setStateKey] = usePersistedState('fee_calc_state', '')
  const [value, setValue] = useState('')
  const [done, setDone] = useState(false)
  const type = ruleOf(saved) ? saved : 'civil'
  const matter = ruleOf(type)
  const needs = !!matter && matterNeedsValue(matter)
  const amount = parseFloat(value) || 0
  const state = jurisdictionOf(stateKey)
  const byState = usesJurisdiction(matter)
  const fee = useMemo(() => calcFee(matter, amount, state.key), [matter, amount, state, rules])
  const ready = !!matter && (!needs || (amount > 0 && done))
  const label = matter?.valueLabel || 'Claim / Subject Matter Value (₹)'
  return (
    <Screen form>
      <PageHeader title="Court Fee Calculator" subtitle="Court fees under the Court Fees Act, 1870 (Schedules I and II)" />
      <Text variant="heading">Select case type</Text>
      <View style={s.types}>
        {COURT_TYPES.map(t => <Press key={t.value} style={[s.type, type === t.value && s.on]} state={{ selected: type === t.value }} label={t.label} onPress={() => { setType(t.value); setDone(false) }}><Icon name={t.icon} size={24} color={c.goldText} /><Text variant="strong">{t.label}</Text><Text variant="small">{t.desc}</Text></Press>)}
      </View>
      {!!(byState || !matter || needs) && (
        <Card>
          {byState && <Select label="State / Union Territory" searchable value={state.key} options={jurisdictions.map(j => ({ value: j.key, label: j.label }))} onChange={v => { setStateKey(v); setDone(false) }} />}
          {!matter ? <Text>No fee set up for this case type</Text> : !!needs && <Input label={label} prefix="₹" keyboardType="decimal-pad" value={value} placeholder="e.g. 500000" onChange={v => { setValue(v.replace(/[^\d.]/g, '')); setDone(false) }} onSubmitEditing={() => setDone(true)} returnKeyType="done" />}
          {!!(needs || !matter) && <Button kind="gold" icon="calculator" title="Calculate Court Fee" disabled={!matter || amount <= 0} onPress={() => setDone(true)} />}
        </Card>
      )}
      <View style={s.result} accessibilityLiveRegion="polite">
        <Text variant="small" color="#c9d2e3">Fee Estimate • {COURT_TYPES.find(t => t.value === type)?.label} • {byState ? state.label : 'Court Fees Act, 1870'}</Text>
        {!ready ? <Text color="#fff">Enter the value above and calculate the court fee.</Text> : (
          <>
            <Text variant="display" color="#e6cf83" style={{ fontSize: 36, lineHeight: 44 }}>{fee === 0 ? 'Nil' : rupees(fee)}</Text>
            <Text color="#e8edf6">{[`${matter.label}${matter.ref ? ` — ${matter.ref}` : ''}`, needs && amount > 0 && matter.kind !== 'scale' && `on value of ${rupees(chargeableValue(matter, amount))}`, matter.mult > 1 && amount > 0 && `${matter.mult} × ${rupees(amount)}`, matter.kind === 'half' && 'half of the ad valorem fee', type === 'consumer' && amount > 0 && `Forum by value: ${consumerForum(amount)}`, 'Court fees are not subject to GST.'].filter(Boolean).join(' • ')}</Text>
          </>
        )}
      </View>
      <Section icon="pin" title="Important Notes" defaultOpen>{[...(byState ? state.notes || [] : []), ...rules.notes].map((n, i) => <Text key={i}>{n}</Text>)}</Section>
      <Section icon="bolt" title="Quick Reference" summary={`Ad valorem fees for ${state.label}`}>{rules.quickRefFor(state.key).map(([k, v]) => <View key={k} style={{ gap: 8 }}><Row><Text style={{ flex: 1 }}>{k}</Text><Text variant="strong">{v}</Text></Row><Divider /></View>)}</Section>
    </Screen>
  )
}
