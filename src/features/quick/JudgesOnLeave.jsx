import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { courtDistrictLabel, useCourtSelection } from '../../constants/courts'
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
import { Badge, Button, CalendarDay, CalendarGrid, CalendarLegend, Card, Chip, HolidayCard, IconButton, InfoGrid, makeStyles, Notice, PageHeader, Row, Screen, SearchBar, SeeMore, Sheet, Skeleton, Split, Text, Toolbar, useColors } from '../../ui'
import { ZoomImage } from '../../ui/FileViewer'
import ArchiveTree from '../documents/ArchiveTree'
import { JudgePhoto } from './JudgeCard'
import { CourtFilter } from './shared'

const STATUS = { today: ['On leave today', '#A32D2D'], upcoming: ['Upcoming leave', '#B7791F'], past: ['Leave ended', '#6b7385'] }
const shown = s => formatDay(s) || '—'
const period = j => (j.leaveFrom === j.leaveTo ? shown(j.leaveFrom) : `${shown(j.leaveFrom)} – ${shown(j.leaveTo)}`)
const parse = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null }

const LEGEND = [['district', 'District Court holiday'], ['high', 'High Court holiday'], ['both', 'Both']]

const useStyles = makeStyles(c => ({
  mark: { width: 7, height: 7, borderRadius: 4 },
  when: { borderRadius: 10, backgroundColor: c.surface2, paddingHorizontal: 8, paddingVertical: 2 },
  row: { paddingVertical: 10, borderRadius: 13, backgroundColor: c.surfaceAlt, shadowOpacity: 0, elevation: 0 },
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
  const s = useStyles()
  const c = useColors()
  return (
    <Card onPress={() => onOpen(j, status)} label={j.name} style={s.row}>
      <Row style={{ alignItems: 'flex-start' }}><JudgePhoto uri={j.photo} name={j.name} size={36} /><View style={{ flex: 1, gap: 1 }}><Text variant="subheading">{j.name}</Text><Text variant="caption">{courtDistrictLabel(j.court, j.district)}</Text><Row wrap gap={6} style={{ marginTop: 4 }}>{badge && <Badge label={badge} color="#8a6b1c" />}{!!j.reason && <Badge label={j.reason} color="#A32D2D" />}<View style={s.when}><Text variant="caption" color={c.textMid}>{period(j)}</Text></View></Row></View></Row>
    </Card>
  )
}

function LeaveList({ title, items, empty, resetKey, onOpen, color }) {
  const s = useStyles()
  const { visible, remaining, showMore } = useSeeMore(items, resetKey, 20)
  return (
    <View style={{ gap: 8 }}>
      <Row gap={7}><View style={[s.mark, { backgroundColor: color }]} /><Text variant="smallStrong">{title} ({items.length})</Text></Row>
      {items.length === 0 && <Text variant="small">{empty}</Text>}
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
        <Pressable disabled={!j.photo} onPress={() => setPhoto(true)} accessibilityRole="button" accessibilityLabel="View full size"><JudgePhoto uri={j.photo} name={j.name} size={56} /></Pressable>
        <View style={{ flex: 1, gap: 3 }}><Text variant="title">{j.name}</Text><Text>{courtDistrictLabel(j.court, j.district)}</Text></View>
      </Row>
      <Badge label={label} color={color} />
      <InfoGrid columns={1} rows={[{ label: 'Reason', value: j.reason }, { label: 'Leave Period', value: period(j) }]} />
    </Sheet>
  )
}

function LeaveCalendar({ leaves, holidays, upcoming, searching, resetKey, onOpen }) {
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
  const move = n => setView(new Date(year, month + n, 1))
  const calendar = (
    <Card>
      <Row gap={4}>
        <Text variant="heading" style={{ flex: 1, fontSize: 16 }}>{view.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</Text>
        <Button small title="Today" onPress={() => { setView(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); setSelected(today) }} />
        <IconButton small bordered icon="chevron-left" label="Previous month" onPress={() => move(-1)} />
        <IconButton small bordered icon="chevron-right" label="Next month" onPress={() => move(1)} />
      </Row>
      <CalendarGrid blanks={getFirstDayOfMonth(year, month)} rowGap={4}>
        {Array.from({ length: getDaysInMonth(year, month) }, (_, i) => {
          const d = new Date(year, month, i + 1)
          const ds = formatDate(d)
          const count = byDay.get(ds)?.length || 0
          const h = holidayOn.get(ds)
          return (
            <CalendarDay key={ds} date={d} selected={ds === selected} today={ds === today} holiday={h} count={count} ring={ds === today && count ? c.gold : null} onPress={() => setSelected(ds)}
              label={[d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }), count && `${count} judge${count === 1 ? '' : 's'} on leave`, h && `${h.label} holiday`].filter(Boolean).join(', ')} />
          )
        })}
      </CalendarGrid>
      <CalendarLegend items={LEGEND} />
    </Card>
  )
  const lists = (
    <>
      <Text variant="heading">{date ? date.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }) : selected}{selected === today ? ' — Today' : ''}</Text>
      {holiday ? <HolidayCard holiday={holiday} /> : date?.getDay() === 0 && <Notice>Sunday — courts are closed.</Notice>}
      <LeaveList title={selected === today ? 'On Leave Today' : 'On Leave'} items={day} resetKey={`${selected}|${resetKey}`} empty={selected === today ? (searching ? 'No matching judges on leave today.' : 'No judges on leave today.') : 'No judges on leave on this day.'} onOpen={onOpen} color={c.critical} />
      {selected === today && <LeaveList title="Upcoming Leave" items={upcoming} resetKey={`upcoming|${resetKey}`} empty={searching ? 'No matching upcoming leave.' : 'No upcoming leave.'} onOpen={onOpen} color={c.sunday} />}
    </>
  )
  return <Split ratio={1.1} from={768} left={calendar} right={lists} />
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
      <PageHeader title="Judges on Leave" subtitle="Current, upcoming & past judicial leave — District Courts" />
      <Toolbar><SearchBar value={query} onChange={setQuery} placeholder="Search by judge name, court, district or reason" /></Toolbar>
      <CourtFilter {...place} right={<Chip label={view === 'archive' ? 'Back to calendar' : `Leave archive${data ? ` (${all.length})` : ''}`} icon={view === 'archive' ? 'arrow-left' : undefined} onPress={() => setView(view === 'archive' ? 'current' : 'archive')} />} />
      {error ? <Notice tone="error" action="Retry" onAction={load}>{error}</Notice> : !data ? <><Skeleton kind="calendar" /><Skeleton kind="person" count={3} /></> : (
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
