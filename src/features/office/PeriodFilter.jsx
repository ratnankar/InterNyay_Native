import { View } from 'react-native'
import usePersistedState from '../../hooks/usePersistedState'
import { formatDisplayDate } from '../../utils/dateUtils'
import { PERIOD_PRESETS, periodRange } from '../../utils/txnPeriods'
import { Card, Chips, DateField, Row, Text, useColors } from '../../ui'

export function usePeriod(prefix, initial) {
  const [period, setPeriod] = usePersistedState(`${prefix}_period`, initial, v => ['all', 'year', 'custom'].includes(v) || PERIOD_PRESETS.some(p => p.key === v))
  const [year, setYear] = usePersistedState(`${prefix}_year`, new Date().getFullYear(), v => Number.isInteger(v))
  const [from, setFrom] = usePersistedState(`${prefix}_from`, '', v => typeof v === 'string')
  const [to, setTo] = usePersistedState(`${prefix}_to`, '', v => typeof v === 'string')
  const range = periodRange({ period, year, from, to })
  function choose(value) {
    if (String(value).startsWith('year:')) { setYear(Number(value.slice(5))); setPeriod('year'); return }
    if (value === 'custom' && period !== 'custom') { setFrom(range.from); setTo(range.to) }
    setPeriod(value)
  }
  return { period, year, from, setFrom, to, setTo, range, choose, key: [period, year, from, to].join('|') }
}

function describe({ from, to }) {
  if (from && to) return `${formatDisplayDate(from)} – ${formatDisplayDate(to)}`
  if (from) return `From ${formatDisplayDate(from)}`
  return to ? `Up to ${formatDisplayDate(to)}` : 'All dates'
}

export default function PeriodFilter({ filter: f, years, children }) {
  const c = useColors()
  const options = [...PERIOD_PRESETS.map(p => ({ value: p.key, label: p.label })), ...years.map(y => ({ value: `year:${y}`, label: String(y) })), { value: 'custom', label: 'Custom Range' }, { value: 'all', label: 'All Time' }]
  return (
    <Card style={{ overflow: 'hidden' }}>
      {children}
      <View style={{ gap: 5 }}>
        <Text variant="label" color={c.muted}>Period</Text>
        <Chips filter inCard options={options} value={f.period === 'year' ? `year:${f.year}` : f.period} onChange={f.choose} />
      </View>
      {f.period === 'custom' && (
        <Row gap={8}>
          <View style={{ flex: 1 }}><DateField label="From" value={f.from} max={f.to || undefined} onChange={f.setFrom} /></View>
          <View style={{ flex: 1 }}><DateField label="To" value={f.to} min={f.from || undefined} onChange={f.setTo} /></View>
        </Row>
      )}
      <Text variant="small">Showing {describe(f.range)}</Text>
    </Card>
  )
}
