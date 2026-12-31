import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { useApp } from '../../context/AppContext'
import { saveText, shareFile } from '../../platform/files'
import api from '../../services/api'
import { addDays, ATTENDANCE_STATUSES, buildCsv, daysOfMonth, indexByAssociate, initials, leadingBlanks, monthKeyOf, monthLabel, shiftMonth, statusInfo, summarize, weekdayOf } from '../../utils/attendance'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDate, formatDisplayDate } from '../../utils/dateUtils'
import { getErrorMessage } from '../../utils/errorMessages'
import { onLiveRefresh } from '../../utils/liveRefresh'
import { alpha, Button, ButtonRow, Card, Columns, DateField, Empty, IconButton, Input, makeStyles, Notice, PageHeader, readable, Row, Screen, SearchBar, Section, Segmented, Skeleton, Stat, Stats, Text, useColors, useLayout } from '../../ui'

const TONES = { present: '#0F6E56', half: '#B7791F', leave: '#2B6CB0', absent: '#A32D2D' }
const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const useStyles = makeStyles(c => ({
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: c.goldTint, alignItems: 'center', justifyContent: 'center' },
  meter: { height: 7, borderRadius: 4, backgroundColor: c.surface2, overflow: 'hidden', flex: 1 },
  fill: { height: 7, borderRadius: 4, backgroundColor: c.gold },
  weeks: { flexDirection: 'row', flexWrap: 'wrap' },
  day: { width: `${100 / 7}%`, padding: 3 },
  cell: { minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: c.lineSoft, alignItems: 'center', justifyContent: 'center' },
  today: { borderColor: c.gold, borderWidth: 1.6 },
  name: { width: 116, height: 44, justifyContent: 'center', paddingRight: 8 },
  mark: { width: 40, height: 40, margin: 2, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 },
}))

const tint = (status, c) => { const info = statusInfo(status); return info ? readable(TONES[info.tone], c) : null }

function useMonth(month) {
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const ticket = useRef(0)
  const cache = useRef(new Map())
  const load = useCallback(async (silent = false) => {
    const id = ++ticket.current
    if (!silent) { setLoading(true); setError('') }
    try {
      const rows = await api.attendance.month(month)
      const list = Array.isArray(rows) ? rows : []
      cache.current.set(month, list)
      if (id === ticket.current) setRecords(list)
    } catch (e) {
      if (!silent && id === ticket.current) setError(getErrorMessage(e, 'Could not load attendance'))
    } finally {
      if (!silent && id === ticket.current) setLoading(false)
    }
  }, [month])
  useEffect(() => {
    const known = cache.current.get(month)
    setRecords(known || [])
    if (known) setLoading(false)
    load(!!known)
  }, [load, month])
  return { records, setRecords, loading, error, load }
}

function MonthNav({ month, onChange }) {
  const now = monthKeyOf(new Date())
  return (
    <Row gap={6}>
      <IconButton bordered icon="chevron-left" label="Previous month" onPress={() => onChange(shiftMonth(month, -1))} />
      <Text variant="heading" center style={{ flex: 1 }}>{monthLabel(month)}</Text>
      {month !== now && <Button small title="This month" onPress={() => onChange(now)} />}
      <IconButton bordered icon="chevron-right" label="Next month" onPress={() => onChange(shiftMonth(month, 1))} />
    </Row>
  )
}

function Meter({ percent }) {
  const s = useStyles()
  return <Row gap={9}><View style={s.meter}><View style={[s.fill, { width: `${percent ?? 0}%` }]} /></View><Text variant="smallStrong">{percent === null ? '—' : `${percent}%`}</Text></Row>
}

function Summary({ summary: x }) {
  const c = useColors()
  return <Stats>{[['Present', x.present, 'PRESENT'], ['Half day', x.halfDay, 'HALF_DAY'], ['Leave', x.leave, 'LEAVE'], ['Absent', x.absent, 'ABSENT'], ['Attendance', x.percent === null ? '—' : `${x.percent}%`]].map(([label, value, key]) => <Stat key={label} label={label} value={value} tone={key && tint(key, c)} />)}</Stats>
}

const options = (c, future) => ATTENDANCE_STATUSES.filter(x => !future || x.key === 'LEAVE').map(x => ({ value: x.key, label: x.label, color: readable(TONES[x.tone], c) }))

function AdvocateView() {
  const s = useStyles()
  const c = useColors()
  const { addToast } = useApp()
  const { wide } = useLayout()
  const today = formatDate(new Date())
  const scroll = useRef(null)
  const markAt = useRef(0)
  const [month, setMonth] = useState(monthKeyOf(new Date()))
  const [date, setDate] = useState(today)
  const [associates, setAssociates] = useState(null)
  const [edits, setEdits] = useState({})
  const [notes, setNotes] = useState({})
  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState('')
  const { records, setRecords, loading, error, load } = useMonth(month)
  const changed = Object.keys(edits).length
  const future = date > today
  useEffect(() => { api.auth.associates().then(r => setAssociates(Array.isArray(r) ? r : [])).catch(e => { setAssociates([]); setProblem(getErrorMessage(e, 'Could not load your associates')) }) }, [])
  useEffect(() => onLiveRefresh(() => { if (!changed) load(true) }), [load, changed])
  const index = useMemo(() => indexByAssociate(records), [records])
  const summary = useMemo(() => summarize(records), [records])
  const days = useMemo(() => daysOfMonth(month), [month])
  const team = associates || []
  const rowFor = id => {
    const saved = index.get(id)?.get(date)
    const edit = edits[id]
    return { status: edit && 'status' in edit ? edit.status : saved?.status || '', note: edit && 'note' in edit ? edit.note : saved?.note || '' }
  }
  const marked = team.filter(a => rowFor(a.id).status).length
  const shown = query.trim() ? team.filter(a => a.name.toLowerCase().includes(query.trim().toLowerCase())) : team
  const discard = () => !changed || confirmDialog({ title: 'Discard changes?', message: `You have ${changed} unsaved ${changed === 1 ? 'change' : 'changes'}. Discard them?`, confirmLabel: 'Discard', danger: true })
  const reset = () => { setEdits({}); setNotes({}) }
  async function changeMonth(next) {
    if (next === month || !(await discard())) return
    reset()
    const list = daysOfMonth(next)
    const now = monthKeyOf(new Date())
    setMonth(next)
    setDate(next === now ? today : next > now ? list[0] : list[list.length - 1])
  }
  async function pick(value, jump) {
    if (!value) return
    if (value !== date) {
      if (!(await discard())) return
      reset()
      setDate(value)
      setMonth(value.slice(0, 7))
    }
    if (jump) scroll.current?.scrollTo({ y: markAt.current, animated: true })
  }
  const edit = (id, patch) => setEdits(e => ({ ...e, [id]: { ...e[id], ...patch } }))
  const markRest = status => setEdits(e => { const next = { ...e }; team.forEach(a => { if (!rowFor(a.id).status) next[a.id] = { ...next[a.id], status } }); return next })
  async function save() {
    if (!changed || saving) return
    setSaving(true)
    try {
      const entries = Object.keys(edits).map(key => { const row = rowFor(Number(key)); return { associateId: Number(key), status: row.status, note: row.note } })
      const saved = await api.attendance.markDay({ date, entries })
      setRecords(list => [...list.filter(r => r.date !== date), ...saved])
      reset()
      addToast(`Attendance saved for ${formatDisplayDate(date)}`)
    } catch (e) {
      addToast(getErrorMessage(e, 'Could not save attendance'), 'error')
    } finally {
      setSaving(false)
    }
  }
  async function exportCsv() {
    try { await shareFile(await saveText(`\uFEFF${buildCsv(month, team, index)}`, `attendance-${month}.csv`, 'text/csv')) } catch { addToast('Could not export the register', 'error') }
  }
  return (
    <Screen form scrollRef={scroll}>
      <PageHeader title="Attendance" subtitle="Mark who came in each day and see every associate’s month at a glance."><Button icon="download" title="Export CSV" disabled={team.length === 0 || loading} onPress={exportCsv} /></PageHeader>
      <MonthNav month={month} onChange={changeMonth} />
      {associates === null ? <Skeleton count={3} /> : team.length === 0 ? <Empty icon="user" title="No associates yet" note={problem || 'Share your advocate code from Profile. Associates who register with it will appear here.'} /> : (
        <>
          <Summary summary={summary} />
          <View onLayout={e => { markAt.current = e.nativeEvent.layout.y }}>
            <Card>
              <Row gap={6}>
                <IconButton bordered icon="chevron-left" label="Previous day" onPress={() => pick(addDays(date, -1))} />
                <View style={{ flex: 1 }}><Text variant="heading" center>{NAMES[weekdayOf(date)]}</Text><Text variant="small" center>{formatDisplayDate(date)}{date === today ? ' · Today' : ''}</Text></View>
                <IconButton bordered icon="chevron-right" label="Next day" onPress={() => pick(addDays(date, 1))} />
              </Row>
              <DateField value={date} clearable={false} onChange={pick} />
              {date !== today && <Button small title="Go to today" onPress={() => pick(today)} />}
              {future && <Notice>This day hasn’t come yet — only leave can be marked in advance.</Notice>}
              {team.length > 6 && <SearchBar value={query} onChange={setQuery} placeholder="Search associate" />}
              <Meter percent={Math.round((marked / team.length) * 100)} />
              <Text variant="small">{marked} of {team.length} marked</Text>
              <Button small icon="check" title={future ? 'Mark remaining on leave' : 'Mark remaining present'} disabled={saving || marked === team.length} onPress={() => markRest(future ? 'LEAVE' : 'PRESENT')} />
            </Card>
          </View>
          {shown.length === 0 && <Text center>No associate matches “{query}”.</Text>}
          <Columns columns={wide ? 2 : 1}>
            {shown.map(a => {
              const row = rowFor(a.id)
              return (
                <Card key={a.id} accent={tint(row.status, c) || undefined}>
                  <Row><View style={s.avatar}><Text variant="smallStrong" color={c.goldText}>{initials(a.name)}</Text></View><Text variant="subheading" style={{ flex: 1 }}>{a.name}</Text>{!!edits[a.id] && <Text variant="small" color={c.goldText}>Not saved</Text>}</Row>
                  <Segmented clearable options={options(c, future)} value={row.status} onChange={v => edit(a.id, { status: row.status === v ? '' : v })} />
                  {row.note || notes[a.id] ? <Input value={row.note} onChange={note => edit(a.id, { note })} maxLength={255} placeholder="Note (optional)" /> : <Button small kind="ghost" icon="plus" title="Add note" style={{ alignSelf: 'flex-start' }} onPress={() => setNotes(n => ({ ...n, [a.id]: true }))} />}
                </Card>
              )
            })}
          </Columns>
          <ButtonRow><Button fill title="Reset" disabled={!changed || saving} onPress={reset} /><Button fill kind="gold" title="Save attendance" disabled={!changed} busy={saving} onPress={save} /></ButtonRow>
          {error ? <Notice tone="error" action="Try again" onAction={() => load()}>{error}</Notice> : (
            <>
              <Section icon="chart" title={`${monthLabel(month)} summary`} summary="Every associate this month">
                {team.map(a => {
                  const x = summarize([...(index.get(a.id)?.values() || [])])
                  return <View key={a.id} style={{ gap: 4 }}><Text variant="strong">{a.name}</Text><Text variant="small">{x.present} present · {x.halfDay} half day · {x.leave} leave · {x.absent} absent</Text><Meter percent={x.percent} /></View>
                })}
              </Section>
              <Section icon="calendar" title="Register" summary="Tap a day to mark or change it">
                <Text variant="small">{ATTENDANCE_STATUSES.map(x => `${x.short} ${x.label}`).join(' · ')}</Text>
                <Row gap={0} style={{ alignItems: 'flex-start' }}>
                  <View><View style={s.name}><Text variant="small">Associate</Text></View>{team.map(a => <View key={a.id} style={s.name}><Text variant="smallStrong" numberOfLines={2}>{a.name}</Text></View>)}</View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
                    <View>
                      <Row gap={0}>{days.map(d => <View key={d} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Text variant="smallStrong" color={d === today ? c.goldText : undefined}>{Number(d.slice(8))}</Text><Text style={{ fontSize: 11, lineHeight: 14 }} color={c.muted}>{LETTERS[weekdayOf(d)]}</Text></View>)}</Row>
                      {team.map(a => (
                        <Row key={a.id} gap={0}>
                          {days.map(d => {
                            const info = statusInfo(index.get(a.id)?.get(d)?.status)
                            const color = info && readable(TONES[info.tone], c)
                            return <Pressable key={d} style={[s.mark, color && { backgroundColor: alpha(color, 0.16) }]} onPress={() => pick(d, true)} accessibilityRole="button" accessibilityLabel={`${a.name}, ${formatDisplayDate(d)}, ${info ? info.label : 'not marked'}`}><Text variant="smallStrong" color={color || c.faint}>{info ? info.short : '·'}</Text></Pressable>
                          })}
                        </Row>
                      ))}
                    </View>
                  </ScrollView>
                </Row>
              </Section>
            </>
          )}
        </>
      )}
    </Screen>
  )
}

function AssociateView() {
  const s = useStyles()
  const c = useColors()
  const today = formatDate(new Date())
  const [month, setMonth] = useState(monthKeyOf(new Date()))
  const { records, loading, error, load } = useMonth(month)
  useEffect(() => onLiveRefresh(() => load(true)), [load])
  const summary = useMemo(() => summarize(records), [records])
  const byDate = useMemo(() => new Map(records.map(r => [r.date, r])), [records])
  const notes = useMemo(() => records.filter(r => r.note).sort((a, b) => b.date.localeCompare(a.date)), [records])
  const now = byDate.get(today)
  return (
    <Screen onRefresh={() => load(true)}>
      <PageHeader title="Attendance" subtitle="Your attendance as marked by the advocate." />
      <MonthNav month={month} onChange={setMonth} />
      {loading && !records.length ? <Skeleton count={2} height={130} /> : error ? <Notice tone="error" action="Try again" onAction={() => load()}>{error}</Notice> : (
        <>
          {month === monthKeyOf(new Date()) && (
            <Card accent={tint(now?.status, c) || c.line}>
              <Text variant="small">Today · {formatDisplayDate(today)}</Text>
              <Text variant="title" color={tint(now?.status, c) || c.text}>{now ? statusInfo(now.status)?.label : 'Not marked yet'}</Text>
              {!!now?.note && <Text>{now.note}</Text>}
              <Meter percent={summary.percent} />
            </Card>
          )}
          <Summary summary={summary} />
          <Card>
            <View style={s.weeks}>
              {LETTERS.map((l, i) => <View key={`h${i}`} style={s.day}><Text variant="small" center>{l}</Text></View>)}
              {Array.from({ length: leadingBlanks(month) }, (_, i) => <View key={`b${i}`} style={s.day} />)}
              {daysOfMonth(month).map(d => {
                const info = statusInfo(byDate.get(d)?.status)
                const color = info && readable(TONES[info.tone], c)
                return <View key={d} style={s.day}><View accessible accessibilityLabel={`${formatDisplayDate(d)}, ${info ? info.label : 'not marked'}`} style={[s.cell, d === today && s.today, color && { backgroundColor: alpha(color, 0.16) }]}><Text variant="small">{Number(d.slice(8))}</Text>{info && <Text variant="smallStrong" color={color}>{info.short}</Text>}</View></View>
              })}
            </View>
            <Text variant="small">{ATTENDANCE_STATUSES.map(x => `${x.short} ${x.label}`).join(' · ')}</Text>
          </Card>
          {notes.length > 0 && <Section icon="note" title="Notes from the advocate" summary={`${notes.length} this month`}>{notes.map(r => <View key={r.id}><Text variant="smallStrong" color={tint(r.status, c)}>{formatDisplayDate(r.date)} · {statusInfo(r.status)?.label}</Text><Text>{r.note}</Text></View>)}</Section>}
        </>
      )}
    </Screen>
  )
}

export default function Attendance() {
  const { isAssociate } = useApp()
  return isAssociate ? <AssociateView /> : <AdvocateView />
}
