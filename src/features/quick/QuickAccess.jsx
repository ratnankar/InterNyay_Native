import { useEffect, useRef, useState } from 'react'
import { Linking, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { useApp } from '../../context/AppContext'
import usePersistedState from '../../hooks/usePersistedState'
import useQuickLinks from '../../hooks/useQuickLinks'
import { Backdrop, Card, Columns, Empty, Icon, makeStyles, Notice, PageHeader, Press, radius, Row, Screen, Skeleton, Text, useColors, useLayout } from '../../ui'
import Jurisdiction from './Jurisdiction'
import JudgesList from './JudgesList'
import Police from './Police'
import { BailRoster, CourtCalendar, DutyMagistrate } from './Rosters'
import Successor from './Successor'

const useStyles = makeStyles(c => ({
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.goldTint },
  tile: { borderRadius: radius.card, justifyContent: 'space-between', gap: 10 },
  tileRow: { minHeight: 0, justifyContent: 'center' },
  tileActive: { borderColor: c.gold, boxShadow: `0px 0px 0px 1px ${c.gold}` },
  tileIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  panel: { borderRadius: 19, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, overflow: 'hidden' },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: c.gold },
  panelClose: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255, 255, 255, 0.12)' },
  panelBody: { padding: 12, gap: 12 },
}))
const hostOf = url => String(url).replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0]

function Links() {
  const c = useColors()
  const s = useStyles()
  const { addToast } = useApp()
  const { directory, loading, error, reload } = useQuickLinks()
  const groups = directory?.groups || []
  if (!directory) return error ? <Notice tone="error" action="Retry" onAction={reload}>{error}</Notice> : loading ? <Skeleton count={4} /> : null
  if (!groups.length) return <Empty icon="clip" title="No links have been added yet." />
  return groups.map(g => (
    <View key={g.id} style={{ gap: 10 }}>
      <Text variant="heading">{g.title}</Text>
      <Columns>
        {g.links.map(l => (
          <Card key={l.id} onPress={() => Linking.openURL(l.url).catch(() => addToast('Could not open this link', 'error'))} label={`${l.label}, opens in the browser`}>
            <Row><View style={s.icon}><Icon name={l.icon} color={c.goldText} /></View><View style={{ flex: 1 }}><Text variant="subheading">{l.label}</Text>{!!l.description && <Text variant="small">{l.description}</Text>}<Text variant="small" color={c.onhold}>{hostOf(l.url)}</Text></View><Icon name="arrow-right" color={c.muted} /></Row>
          </Card>
        ))}
      </Columns>
    </View>
  ))
}

const ITEMS = [
  { id: 'list', icon: 'scale', label: 'Judges List', note: 'Complete bench directory – all courts', Body: JudgesList },
  { id: 'successor', icon: 'bank', label: 'Successor Courts', note: 'Court history — court, district, building', Body: Successor },
  { id: 'bail', icon: 'gavel', label: 'Bail Roster', note: 'Court-wise bail hearing schedule', Body: BailRoster },
  { id: 'magistrate', icon: 'bank', label: 'Duty Magistrate Roster', note: 'Duty & emergency magistrates', Body: DutyMagistrate },
  { id: 'calendar', icon: 'calendar', label: 'Court Calendar', note: 'Yearly court calendar — pick a year', Body: CourtCalendar },
  { id: 'police', icon: 'shield', label: 'Police Directory', note: 'DCP, ACP & CAW — search by police station', Body: Police },
  { id: 'jurisdiction', icon: 'pin-map', label: 'Find Jurisdiction', note: 'Consumer, DRT, Civil & Criminal jurisdiction', Body: Jurisdiction },
  { id: 'links', icon: 'clip', label: 'Important Links', note: 'Court fees, DLSA payments, challans & traffic notices', Body: Links },
]

export default function QuickAccess() {
  const c = useColors()
  const s = useStyles()
  const { width, wide } = useLayout()
  const listed = width >= 600 && width <= 860
  const { judgeLeaveJumpQuery, setJudgeLeaveJumpQuery } = useApp()
  const [active, setActive] = usePersistedState('qa_active', null, v => v === null || ITEMS.some(m => m.id === v))
  const [jump, setJump] = useState('')
  const scroll = useRef(null)
  const follow = useRef(0)
  useEffect(() => {
    if (!judgeLeaveJumpQuery) return
    setJump(judgeLeaveJumpQuery)
    setActive('list')
    follow.current = Date.now() + 1500
    setJudgeLeaveJumpQuery(null)
  }, [judgeLeaveJumpQuery])
  const item = ITEMS.find(m => m.id === active)
  function toggle(id) {
    setJump('')
    follow.current = active === id ? 0 : Date.now() + 1500
    setActive(active === id ? null : id)
  }
  const badge = m => (
    <LinearGradient colors={c.dark ? ['rgba(201, 168, 76, 0.2)', 'rgba(201, 168, 76, 0.09)'] : ['#fdf6e3', '#f6e7bd']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.tileIcon}>
      <Icon name={m.icon} size={17} color={c.dark ? '#eef2f9' : '#0a1628'} />
    </LinearGradient>
  )
  const chevron = m => <Icon name={active === m.id ? 'chevron-up' : 'chevron-down'} size={17} color={c.dark ? '#e2c06f' : '#8a6a1c'} />
  return (
    <Screen form scrollRef={scroll}>
      <PageHeader title="Quick Access" subtitle="District Courts — rosters & duty schedules" />
      <Columns columns={wide && !listed ? 4 : 2}>
        {ITEMS.map(m => (
          <Card key={m.id} onPress={() => toggle(m.id)} label={`${m.label}, ${m.note}`} style={[s.tile, listed && s.tileRow, active === m.id && s.tileActive]}>
            {listed ? (
              <Row gap={12}>
                {badge(m)}
                <View style={{ flex: 1 }}><Text variant="heading" style={{ fontSize: 14, lineHeight: 19 }}>{m.label}</Text><Text variant="caption">{m.note}</Text></View>
                {chevron(m)}
              </Row>
            ) : (
              <>
                <Row style={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>{badge(m)}{chevron(m)}</Row>
                <View><Text variant="heading" style={{ fontSize: 14, lineHeight: 19 }}>{m.label}</Text>{wide && <Text variant="caption">{m.note}</Text>}</View>
              </>
            )}
          </Card>
        ))}
      </Columns>
      {!!item && (
        <View key={item.id} style={s.panel} onLayout={e => { if (Date.now() < follow.current) scroll.current?.scrollTo({ y: e.nativeEvent.layout.y - 10, animated: true }) }}>
          <LinearGradient colors={['#0d2347', '#0a1628', '#0a1628']} locations={[0, 0.7, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.35, y: 1 }} style={s.panelHead}>
            <Icon name={item.icon} size={17} color="#C9A84C" />
            <View style={{ flex: 1 }}>
              <Text variant="heading" color="#ffffff" accessibilityRole="header" style={{ fontSize: 14, lineHeight: 19 }}>{item.label}</Text>
              <Text variant="small" color="rgba(255, 255, 255, 0.55)">{item.note}</Text>
            </View>
            <Press style={s.panelClose} onPress={() => toggle(item.id)} label={`Close ${item.label}`} hitSlop={8}><Icon name="close" size={16} color="#ffffff" /></Press>
          </LinearGradient>
          <View style={s.panelBody}>
            <Backdrop.Provider value={c.surface}>
              <item.Body {...(item.id === 'list' ? { jump } : {})} />
            </Backdrop.Provider>
          </View>
        </View>
      )}
    </Screen>
  )
}
