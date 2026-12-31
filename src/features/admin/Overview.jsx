import { useEffect } from 'react'
import { View } from 'react-native'
import { STATUS_COLORS } from '../../constants/data'
import api from '../../services/api'
import { Button, Card, Columns, makeStyles, Notice, readable, Row, Skeleton, Stat, Stats, Text, useColors } from '../../ui'
import { useRecords } from './kit'

const useStyles = makeStyles(c => ({
  track: { height: 9, borderRadius: 5, backgroundColor: c.surface2, overflow: 'hidden' },
  fill: { height: 9, borderRadius: 5, backgroundColor: c.gold },
  chart: { flexDirection: 'row', height: 170, alignItems: 'flex-end', gap: 8 },
  month: { flex: 1, alignItems: 'center', gap: 5 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 142 },
  bar: { width: 15, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  dot: { width: 10, height: 10, borderRadius: 5 },
}))

function monthLabel(ym) {
  const [y, m] = String(ym).split('-').map(Number)
  return !y || !m ? ym : new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short' })
}

function Bars({ title, data, colors }) {
  const s = useStyles()
  const c = useColors()
  const all = Object.entries(data || {})
  const rest = all.slice(8).reduce((n, [, v]) => n + v, 0)
  const rows = rest > 0 ? [...all.slice(0, 8), ['Others', rest]] : all.slice(0, 8)
  const max = Math.max(1, ...rows.map(r => r[1]))
  return (
    <Card>
      <Text variant="heading">{title}</Text>
      {rows.length === 0 && <Text variant="small">No data yet</Text>}
      {rows.map(([label, n]) => <View key={label} style={{ gap: 4 }}><Row><Text style={{ flex: 1 }}>{label}</Text><Text variant="strong">{n}</Text></Row><View style={s.track}><View style={[s.fill, { width: `${(n / max) * 100}%` }, colors?.[label] && { backgroundColor: readable(colors[label], c) }]} /></View></View>)}
    </Card>
  )
}

function Months({ rows }) {
  const s = useStyles()
  const c = useColors()
  const max = Math.max(1, ...rows.flatMap(m => [m.cases, m.clients]))
  const series = [['cases', 'Cases', c.gold], ['clients', 'Clients', c.onhold]]
  return (
    <Card>
      <Text variant="heading">New cases & clients · last 6 months</Text>
      <View style={s.chart}>
        {rows.map(m => (
          <View key={m.month} style={s.month} accessible accessibilityLabel={`${monthLabel(m.month)}, ${m.cases} cases, ${m.clients} clients`}>
            <View style={s.bars}>{series.map(([key, , color]) => <View key={key} style={{ alignItems: 'center' }}><Text style={{ fontSize: 11, lineHeight: 14 }}>{m[key] || ''}</Text><View style={[s.bar, { height: Math.max(m[key] ? 3 : 0, (m[key] / max) * 124), backgroundColor: color }]} /></View>)}</View>
            <Text variant="small">{monthLabel(m.month)}</Text>
          </View>
        ))}
      </View>
      <Row gap={16}>{series.map(([key, label, color]) => <Row key={key} gap={6}><View style={[s.dot, { backgroundColor: color }]} /><Text variant="small">{label}</Text></Row>)}</Row>
    </Card>
  )
}

export default function Overview({ onOpen, unseen, refreshKey }) {
  const { rows: plans } = useRecords(() => api.admin.plans.list(), 'Could not load the plans', [refreshKey])
  const { rows, loading, load } = useRecords(async () => [await api.admin.stats()], 'Could not load the overview', [refreshKey])
  useEffect(() => { const t = setInterval(() => load(true), 300000); return () => clearInterval(t) }, [load])
  const s = rows[0]
  if (!s) return loading ? <Skeleton count={5} /> : <Notice tone="error" action="Try again" onAction={() => load()}>Could not load the overview.</Notice>
  const attention = [
    unseen > 0 && ['contact', `${unseen} new contact ${unseen === 1 ? 'message' : 'messages'} waiting for a reply`],
    plans.length > 0 && plans.every(p => p.enabled === false || p.comingSoon) && ['plans', 'No plan is open for sign-up: every plan is disabled or marked Coming soon'],
    ...plans.filter(p => p.usersCount > 0 && (p.enabled === false || p.comingSoon)).map(p => ['plans', `${p.name} is ${p.enabled === false ? 'disabled' : 'marked Coming soon'} but ${p.usersCount} ${p.usersCount === 1 ? 'account is' : 'accounts are'} still on it`]),
  ].filter(Boolean)
  const stats = [['Advocates', s.users - s.admins - (s.associates || 0), 'users'], ['Associates', s.associates, 'users'], ['Admins', s.admins, 'users'], ['Pricing plans', plans.length, 'plans'], ['Total cases', s.totalCases], ['Total clients', s.totalClients], ['Hearings · next 7 days', s.hearingsNext7Days], ['Judges on the Judges List', s.totalJudges, 'judges'], ['Judges on leave today', s.judgesOnLeaveToday, 'leave'], ['Bail Roster entries', s.totalBailRosterEntries, 'bail'], ['Duty Magistrate entries', s.totalDutyMagistrateEntries, 'duty'], ['Police stations', s.totalPoliceStations, 'police']]
  return (
    <>
      {attention.map(([tab, text]) => <Notice key={text} tone="gold" action="Open" onAction={() => onOpen(tab)}>{text}</Notice>)}
      <Stats>{stats.map(([label, value, tab]) => <Stat key={label} label={label} value={value == null || Number.isNaN(value) ? '—' : Number(value).toLocaleString('en-IN')} onPress={tab ? () => onOpen(tab) : undefined} />)}</Stats>
      <Text variant="title">Analytics</Text>
      <Columns>
        <Months rows={s.monthly || []} />
        <Bars title="Cases by status" data={s.casesByStatus} colors={STATUS_COLORS} />
        <Bars title="Cases by nature" data={s.casesByType} />
        <Bars title="Cases by court" data={s.casesByCourt} />
        <Bars title="Accounts by plan" data={Object.fromEntries(plans.map(p => [p.name || p.code, p.usersCount ?? 0]))} />
      </Columns>
      <Button kind="ghost" title="See login activity" onPress={() => onOpen('loginlog')} />
    </>
  )
}
