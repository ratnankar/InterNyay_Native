import { useEffect, useState } from 'react'
import { Linking, View } from 'react-native'
import { useApp } from '../../context/AppContext'
import usePersistedState from '../../hooks/usePersistedState'
import useQuickLinks from '../../hooks/useQuickLinks'
import { Button, Card, Columns, Empty, Icon, makeStyles, Notice, PageHeader, Row, Screen, Skeleton, Text, useColors } from '../../ui'
import Jurisdiction from './Jurisdiction'
import JudgesList from './JudgesList'
import Police from './Police'
import { BailRoster, CourtCalendar, DutyMagistrate } from './Rosters'
import Successor from './Successor'

const useStyles = makeStyles(c => ({ icon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.goldTint } }))
const hostOf = url => String(url).replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0]

function Links() {
  const c = useColors()
  const s = useStyles()
  const { addToast } = useApp()
  const { directory, loading, error, reload } = useQuickLinks()
  const groups = directory?.groups || []
  if (!directory) return error ? <Notice tone="error" action="Retry" onAction={reload}>{error}</Notice> : loading ? <Skeleton count={3} /> : null
  if (!groups.length) return <Empty icon="clip" title="No links have been added yet." />
  return groups.map(g => (
    <View key={g.id} style={{ gap: 10 }}>
      <Text variant="heading">{g.title}</Text>
      <Columns>
        {g.links.map(l => (
          <Card key={l.id} onPress={() => Linking.openURL(l.url).catch(() => addToast('Could not open this link', 'error'))} label={`${l.label}, opens in the browser`}>
            <Row><View style={s.icon}><Icon name={l.icon} color={c.goldText} /></View><View style={{ flex: 1 }}><Text variant="subheading">{l.label}</Text>{!!l.description && <Text variant="small">{l.description}</Text>}<Text variant="small" color={c.onhold}>{hostOf(l.url)}</Text></View><Icon name="arrow-right" color={c.muted} size={19} /></Row>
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
  const { judgeLeaveJumpQuery, setJudgeLeaveJumpQuery } = useApp()
  const [active, setActive] = usePersistedState('qa_active', null, v => v === null || ITEMS.some(m => m.id === v))
  const [jump, setJump] = useState('')
  useEffect(() => {
    if (!judgeLeaveJumpQuery) return
    setJump(judgeLeaveJumpQuery)
    setActive('list')
    setJudgeLeaveJumpQuery(null)
  }, [judgeLeaveJumpQuery])
  const item = ITEMS.find(m => m.id === active)
  if (item) {
    return (
      <Screen form key={item.id}>
        <Button small kind="ghost" icon="arrow-left" title="Quick Access" style={{ alignSelf: 'flex-start' }} onPress={() => { setJump(''); setActive(null) }} />
        <PageHeader title={item.label} subtitle={item.note} />
        <item.Body {...(item.id === 'list' ? { jump } : {})} />
      </Screen>
    )
  }
  return (
    <Screen>
      <PageHeader title="Quick Access" subtitle="Delhi District Courts — rosters & duty schedules" />
      <Columns>
        {ITEMS.map(m => (
          <Card key={m.id} onPress={() => { setJump(''); setActive(m.id) }} label={m.label}>
            <Row><View style={s.icon}><Icon name={m.icon} size={24} color={c.goldText} /></View><View style={{ flex: 1 }}><Text variant="subheading">{m.label}</Text><Text variant="small">{m.note}</Text></View><Icon name="chevron-right" color={c.muted} /></Row>
          </Card>
        ))}
      </Columns>
    </Screen>
  )
}
