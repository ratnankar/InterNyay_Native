import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { courtDistrictLabel, useCourtSelection } from '../../constants/courts'
import { holidayCourtClass, holidayCourtLabel } from '../../constants/holidays'
import { useApp } from '../../context/AppContext'
import usePersistedState from '../../hooks/usePersistedState'
import useSeeMore from '../../hooks/useSeeMore'
import useSessionState from '../../hooks/useSessionState'
import api from '../../services/api'
import { formatDate, formatDay, getDaysInMonth, getFirstDayOfMonth } from '../../utils/dateUtils'
import { getErrorMessage } from '../../utils/errorMessages'
import { nameSearchMatches } from '../../utils/judgeMatch'
import { leavesByDate } from '../../utils/leaveCounts'
import { onLiveRefresh } from '../../utils/liveRefresh'
import { sessionStore } from '../../utils/sessionStore'
import { alpha, Badge, Button, Card, FONT, IconButton, InfoGrid, makeStyles, Notice, PageHeader, Row, Screen, SearchBar, SeeMore, Segmented, Sheet, Skeleton, Split, Text, useColors } from '../../ui'
import { ZoomImage } from '../../ui/FileViewer'
import { WEEKDAYS } from '../../utils/text'
import ArchiveTree from '../documents/ArchiveTree'
import { JudgePhoto } from './JudgeCard'
import { CourtFilter } from './shared'

const STATUS = { today: ['On leave today', '#A32D2D'], upcoming: ['Upcoming leave', '#B7791F'], past: ['Leave ended', '#6b7385'] }
const shown = s => formatDay(s) || '—'
const period = j => (j.leaveFrom === j.leaveTo ? shown(j.leaveFrom) : `${shown(j.leaveFrom)} – ${shown(j.leaveTo)}`)
const parse = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null }

const useStyles = makeStyles(c => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 3 },
  cell: { width: `${100 / 7}%`, height: 48, alignItems: 'center', justifyContent: 'center' },
  day: { width: 41, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: 1.6, borderColor: c.gold },
  selected: { backgroundColor: '#0a1628', borderWidth: c.dark ? 1.4 : 0, borderColor: c.gold },
  dot: { width: 10, height: 10, borderRadius: 5 },
}))

function byMonth(j, status) {
  const from = parse(j.leaveFrom)
  const to = parse(j.leaveTo)
  if (!from || !to || to < from) return [{ ...j, status, monthStart: j.leaveFrom, entryKey: String(j.id) }]
  const out = []
  for (let d = new Date(from.getFullYear(), from.getMonth(), 1); d <= to; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
    out.push({ ...j, status, monthStart: key, entryKey: `${j.id}|${key}` })
  }
  return out
}

function LeaveRow({ judge: j, status, onOpen, badge }) {
  return (
    <Card onPress={() => onOpen(j, status)} label={j.name} style={{ paddingVertical: 12 }}>
      <Row style={{ alignItems: 'flex-start' }}><JudgePhoto uri={j.photo} name={j.name} size={46} /><View style={{ flex: 1, gap: 2 }}><Text variant="subheading">{j.name}</Text><Text variant="small">{courtDistrictLabel(j.court, j.district)}</Text><Text variant="smallStrong">{period(j)}</Text>{!!(j.reason || badge) && <Row wrap gap={6} style={{ marginTop: 3 }}>{badge && <Badge label={badge} color="#8a6b1c" />}{!!j.reason && <Badge label={j.reason} />}</Row>}</View></Row>
    </Card>
  )
}

function LeaveList({ title, items, empty, resetKey, onOpen }) {
  const { visible, remaining, showMore } = useSeeMore(items, resetKey, 20)
  return (
    <View style={{ gap: 10 }}>
      <Text variant="heading">{title} ({items.length})</Text>
      {items.length === 0 && <Text>{empty}</Text>}
      {visible.map(({ j, status }) => <LeaveRow key={j.id} judge={j} status={status} onOpen={onOpen} />)}
      <SeeMore remaining={remaining} onPress={showMore} />
    </View>
  )
}

function Detail({ judge: j, status, onClose }) {
  const { setJudgeLeaveJumpQuery } = useApp()
  const [photo, setPhoto] = useState(false)
  const [label, color] = STATUS[status]
  if (photo) return <Sheet title={j.name} tall scroll={false} onClose={() => setPhoto(false)}><View style={{ flex: 1, overflow: 'hidden' }}><ZoomImage uri={j.photo} label={j.name} /></View></Sheet>
  return (
    <Sheet title="Judge on Leave" onClose={onClose} footer={<><Button fill title="Close" onPress={onClose} /><Button fill kind="gold" title="View in Judges List" onPress={() => { onClose(); setJudgeLeaveJumpQuery(j.name); router.navigate('/quick-access') }} /></>}>
      <Row gap={14}>
        <Pressable disabled={!j.photo} onPress={() => setPhoto(true)} accessibilityRole="button" accessibilityLabel="View full size"><JudgePhoto uri={j.photo} name={j.name} size={76} /></Pressable>
        <View style={{ flex: 1, gap: 3 }}><Text variant="title">{j.name}</Text><Text>{courtDistrictLabel(j.court, j.district)}</Text></View>
      </Row>
      <Badge label={label} color={color} />
      <InfoGrid columns={1} rows={[{ label: 'Reason', value: j.reason }, { label: 'Leave Period', value: period(j) }]} />
    </Sheet>
  )
}

function LeaveCalendar({ leaves, holidays, upcoming, searching, resetKey, onOpen }) {
  const s = useStyles()
  const c = useColors()
  const today = formatDate(new Date())
  const [view, setView] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [selected, setSelected] = useState(today)
  const year = view.getFullYear()
  const month = view.getMonth()
  const holidayOn = useMemo(() => new Map((holidays || []).map(h => [h.date, h])), [holidays])
  const byDay = useMemo(() => leavesByDate(leaves, holidays), [leaves, holidays])
  const day = byDay.get(selected) || []
  const holiday = holidayOn.get(selected)
  const date = parse(selected)
  const tone = h => c[{ district: 'district', high: 'high' }[holidayCourtClass(h)] || 'both']
  const move = n => setView(new Date(year, month + n, 1))
  const calendar = (
    <Card>
      <Row gap={4}>
        <Text variant="title" style={{ flex: 1 }}>{view.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</Text>
        <Button small kind="ghost" title="Today" onPress={() => { setView(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); setSelected(today) }} />
        <IconButton icon="chevron-left" label="Previous month" onPress={() => move(-1)} />
        <IconButton icon="chevron-right" label="Next month" onPress={() => move(1)} />
      </Row>
      <View style={s.grid}>
        {WEEKDAYS.map((d, i) => <View key={d} style={[s.cell, { height: 26 }]}><Text variant="smallStrong" color={i === 0 ? c.critical : c.muted}>{d}</Text></View>)}
        {Array.from({ length: getFirstDayOfMonth(year, month) }, (_, i) => <View key={`e${i}`} style={s.cell} />)}
        {Array.from({ length: getDaysInMonth(year, month) }, (_, i) => {
          const d = new Date(year, month, i + 1)
          const ds = formatDate(d)
          const count = byDay.get(ds)?.length || 0
          const h = holidayOn.get(ds)
          const on = ds === selected
          const level = count > 3 ? 0.34 : count > 1 ? 0.23 : 0.13
          return (
            <Pressable key={ds} style={s.cell} onPress={() => setSelected(ds)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={[d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }), count && `${count} judge${count === 1 ? '' : 's'} on leave`, h && `${h.label} holiday`].filter(Boolean).join(', ')}>
              <View style={[s.day, h && { backgroundColor: alpha(tone(h), 0.14) }, count > 0 && { backgroundColor: alpha(c.gold, level) }, ds === today && s.today, on && s.selected]}>
                <Text style={{ fontFamily: on ? FONT.bold : FONT.semi, fontSize: 16, lineHeight: 20 }} color={on ? '#fff' : h ? tone(h) : d.getDay() === 0 ? c.critical : c.text}>{i + 1}</Text>
                {count > 0 && <Text style={{ fontFamily: FONT.bold, fontSize: 11.5, lineHeight: 14 }} color={on ? '#e6cf83' : c.goldText}>{count}</Text>}
              </View>
            </Pressable>
          )
        })}
      </View>
      <Row wrap gap={14}>{[['District Court holiday', c.district], ['High Court holiday', c.high], ['Both', c.both]].map(([label, color]) => <Row key={label} gap={6}><View style={[s.dot, { backgroundColor: color }]} /><Text variant="small">{label}</Text></Row>)}</Row>
    </Card>
  )
  const lists = (
    <>
      <Text variant="title">{date ? date.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }) : selected}{selected === today ? ' — Today' : ''}</Text>
      {holiday ? <Notice tone="gold" icon="beach">{`${holiday.label} — ${holidayCourtLabel(holiday)} holiday`}</Notice> : date?.getDay() === 0 && <Notice>Sunday — courts are closed.</Notice>}
      <LeaveList title={selected === today ? 'On Leave Today' : 'On Leave'} items={day} resetKey={`${selected}|${resetKey}`} empty={selected === today ? (searching ? 'No matching judges on leave today.' : 'No judges on leave today.') : 'No judges on leave on this day.'} onOpen={onOpen} />
      {selected === today && <LeaveList title="Upcoming Leave" items={upcoming} resetKey={`upcoming|${resetKey}`} empty={searching ? 'No matching upcoming leave.' : 'No upcoming leave.'} onOpen={onOpen} />}
    </>
  )
  return <Split ratio={1.1} left={calendar} right={lists} />
}

const monthOf = e => e.monthStart

export default function JudgesOnLeave() {
  const place = useCourtSelection('judges_leave', { untilReload: true })
  const { court, district, ready } = place
  const { holidays, currentUser } = useApp()
  const [query, setQuery] = useSessionState('judges_leave_query', '')
  const [view, setView] = usePersistedState('judges_leave_view', 'current', ['current', 'archive'])
  const [result, setResult] = useState(null)
  const [failure, setFailure] = useState(null)
  const [detail, setDetail] = useState(null)
  const key = `${currentUser?.id ?? 'guest'}:judges_leave_data:${court}|${district}`
  const data = result?.key === key ? result.data : sessionStore.get(key) ?? null
  const error = !data && failure?.key === key ? failure.message : ''
  const load = useCallback(async () => {
    setFailure(null)
    try {
      const response = await api.quickAccess.getJudgesOnLeave({ court: court !== 'All' ? court : undefined, district: district !== 'All' ? district : undefined })
      sessionStore.set(key, response)
      setResult({ key, data: response })
    } catch (e) {
      setFailure({ key, message: getErrorMessage(e, "We couldn't load the judges on leave. Please try again.") })
    }
  }, [key])
  useEffect(() => { if (ready) load() }, [load, ready])
  useEffect(() => onLiveRefresh(() => { if (ready) load() }), [load, ready])
  const all = useMemo(() => {
    const q = query.trim().toLowerCase()
    const match = j => !q || [j.name, j.court, j.district, j.reason].some(v => String(v || '').toLowerCase().includes(q)) || nameSearchMatches(query, j.name)
    return [['past', data?.past], ['today', data?.onLeaveToday], ['upcoming', data?.upcoming]].flatMap(([status, list]) => (list || []).filter(match).map(j => ({ j, status })))
  }, [data, query])
  const archive = useMemo(() => [...all].sort((a, b) => String(b.j.leaveFrom).localeCompare(String(a.j.leaveFrom)) || String(a.j.name).localeCompare(String(b.j.name))).flatMap(({ j, status }) => byMonth(j, status)), [all])
  const open = (judge, status) => setDetail({ judge, status })
  return (
    <Screen form onRefresh={load}>
      <PageHeader title="Judges on Leave" subtitle="Current, upcoming & past judicial leave — Delhi District Courts" />
      <SearchBar value={query} onChange={setQuery} placeholder="Search by judge, court, district or reason" />
      <CourtFilter {...place} />
      <Segmented options={[{ value: 'current', label: 'Calendar' }, { value: 'archive', label: `Leave archive${data ? ` (${all.length})` : ''}` }]} value={view} onChange={setView} />
      {error ? <Notice tone="error" action="Retry" onAction={load}>{error}</Notice> : !data ? <Skeleton count={3} height={120} /> : (
        <>
          {court === 'Rouse Avenue' && <Text variant="small">Rouse Avenue publishes no leave list of its own. These are the judges on the Central and New Delhi lists who also sit at Rouse Avenue, matched against the Rouse Avenue Judges List.</Text>}
          {view === 'current' ? <LeaveCalendar leaves={all} holidays={holidays} upcoming={all.filter(x => x.status === 'upcoming')} searching={!!query.trim()} resetKey={`${court}|${district}|${query}`} onOpen={open} /> : (
            <>
              <Text variant="small">A leave appears under every month it covers.</Text>
              {archive.length === 0 ? <Text>{query.trim() ? 'No matching leave in the archive.' : 'No leave in the archive.'}</Text>
                : <ArchiveTree stateKey="judges_leave" items={archive} getDate={monthOf} forceOpen={!!query.trim()} renderItems={rows => rows.map(e => <LeaveRow key={e.entryKey} judge={e} status={e.status} onOpen={open} badge={e.status === 'today' ? 'On leave now' : e.status === 'upcoming' ? 'Upcoming' : ''} />)} />}
            </>
          )}
        </>
      )}
      {detail && <Detail {...detail} onClose={() => setDetail(null)} />}
    </Screen>
  )
}
