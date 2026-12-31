import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { runOnJS } from 'react-native-reanimated'
import { holidayCourtClass, holidayCourtLabel } from '../../constants/holidays'
import { useApp } from '../../context/AppContext'
import useSessionState from '../../hooks/useSessionState'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDate, formatDisplayDate, formatShortDate, getDaysInMonth, getFirstDayOfMonth } from '../../utils/dateUtils'
import { haptic } from '../../utils/haptics'
import { WEEKDAYS } from '../../utils/text'
import { alpha, Button, ButtonRow, Card, Chip, FONT, Icon, IconButton, Input, LinkText, makeStyles, Notice, Row, Section, Sheet, Text, useColors, useLayout } from '../../ui'

const REASONS = ['Court holiday', 'Out of station', 'Personal leave', 'Strike / boycott', 'Judge on leave']
const MAX_LIMIT = 200

const useStyles = makeStyles(c => ({
  head: { flexDirection: 'row', alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 2 },
  dow: { width: `${100 / 7}%`, alignItems: 'center', paddingBottom: 4 },
  cell: { width: `${100 / 7}%`, height: 50, alignItems: 'center', justifyContent: 'center' },
  day: { width: 42, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center', gap: 0 },
  today: { borderWidth: 1.6, borderColor: c.gold },
  selected: { backgroundColor: '#0a1628', borderWidth: c.dark ? 1.4 : 0, borderColor: c.gold },
  count: { minWidth: 18, height: 16, borderRadius: 8, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: c.goldTint },
  full: { backgroundColor: c.critical },
  cross: { position: 'absolute' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4 },
  dot: { width: 10, height: 10, borderRadius: 5 },
}))

function ReasonSheet({ date, initial, editing, onSave, onClose }) {
  const [reason, setReason] = useState(initial)
  const [saving, setSaving] = useState(false)
  async function save() {
    setSaving(true)
    const ok = await onSave(reason.trim())
    setSaving(false)
    if (ok !== false) onClose()
  }
  return (
    <Sheet title={editing ? 'Edit Reason' : 'No-hearing Date'} subtitle={formatDisplayDate(date)} onClose={onClose}
      footer={<><Button fill title="Cancel" onPress={onClose} /><Button fill kind="gold" busy={saving} title={editing ? 'Save reason' : 'Mark date'} onPress={save} /></>}>
      <Input label="Reason (optional)" value={reason} onChange={setReason} maxLength={255} placeholder="e.g. Out of station for a conference" />
      <Row wrap gap={8}>{REASONS.map(r => <Chip key={r} label={r} active={reason === r} onPress={() => setReason(r)} />)}</Row>
    </Sheet>
  )
}

function parseLimit(text, min) {
  const t = String(text).trim()
  if (t === '') return null
  const n = Number(t)
  return /^\d+$/.test(t) && n >= min && n <= MAX_LIMIT ? n : undefined
}

function LimitEditor({ label, hint, value, min, placeholder, onSave, onRemove }) {
  const [text, setText] = useState(value == null ? '' : String(value))
  const [busy, setBusy] = useState(false)
  const parsed = parseLimit(text, min)
  const invalid = parsed === undefined
  async function run(work, arg) { setBusy(true); try { await work(arg) } finally { setBusy(false) } }
  return (
    <Card>
      <Input label={label} value={text} onChange={setText} keyboardType="number-pad" placeholder={placeholder} hint={hint} error={invalid ? `Enter a whole number from ${min} to ${MAX_LIMIT}.` : ''} />
      <Row>
        <Button small fill kind="gold" title="Save" busy={busy} disabled={invalid || parsed === (value ?? null)} onPress={() => run(onSave, parsed)} />
        {value != null && <Button small fill title="Remove limit" disabled={busy} onPress={() => { setText(''); run(onRemove) }} />}
      </Row>
    </Card>
  )
}

function LimitSheet({ date, onClose }) {
  const { cases, hearingLimits, hearingLimitFor, hearingCountsByDate, noHearingDates, saveDefaultHearingLimit, saveHearingLimitForDate } = useApp()
  const count = hearingCountsByDate.get(date) || 0
  const crossed = noHearingDates.has(date)
  const limit = crossed ? 0 : hearingLimitFor(date)
  const own = crossed ? 0 : hearingLimits.overrides[date] ?? null
  const usual = hearingLimits.defaultLimit
  async function saveDate(n) {
    if (n === 0 && !crossed) {
      const listed = cases.filter(c => c.nextHearing === date).length
      if (listed > 0 && !(await crossQuestion(listed, 'Set 0 anyway'))) return
    }
    await saveHearingLimitForDate(date, n)
  }
  const status = crossed ? 'No-hearing date (limit 0)' : limit == null ? 'No limit' : `Limit ${limit}${own != null ? ' (set for this date)' : ' (usual limit)'}`
  return (
    <Sheet title="Daily Hearing Limit" subtitle={`${formatDisplayDate(date)} · ${count} hearing${count === 1 ? '' : 's'} · ${status}`} onClose={onClose}>
      {limit > 0 && count > limit && <Notice tone="warn">This date holds more hearings than its limit. They stay as they are; no new ones can be added.</Notice>}
      <LimitEditor key={`d${own}`} label="Limit for this date" hint="Put 0 to cross out the date. Leave it empty to use the usual limit." value={own} min={0} placeholder={usual == null ? 'No limit' : `Usual (${usual})`} onSave={saveDate} onRemove={() => saveHearingLimitForDate(date, null)} />
      <LimitEditor key={`u${usual}`} label="Usual limit for every day" hint="Applies to every date that has no limit of its own." value={usual} min={1} placeholder="No limit" onSave={saveDefaultHearingLimit} onRemove={() => saveDefaultHearingLimit(null)} />
    </Sheet>
  )
}

const crossQuestion = (listed, confirmLabel) => confirmDialog({
  title: 'Cross out this date?', danger: true, confirmLabel,
  message: `${listed} case${listed === 1 ? ' is' : 's are'} already listed for this date.\n\n${listed === 1 ? 'It stays' : 'They stay'} listed on this date.`,
})

export default function HearingCalendar() {
  const s = useStyles()
  const c = useColors()
  const { wide } = useLayout()
  const {
    cases, holidays, hearingCountsByDate, calendarDate, setCalendarDate, calendarViewDate, setCalendarViewDate,
    noHearingDates, noHearingReasons, toggleNoHearingDate, updateNoHearingReason, hearingLimitFor,
  } = useApp()
  const [holidaysOpen, setHolidaysOpen] = useSessionState('calendar_holidays_open', false)
  const [limitOpen, setLimitOpen] = useState(false)
  const [reason, setReason] = useState(null)
  const year = calendarViewDate.getFullYear()
  const month = calendarViewDate.getMonth()
  const today = formatDate(new Date())
  const selected = formatDate(calendarDate)
  const byDate = useMemo(() => new Map((holidays || []).map(h => [h.date, h])), [holidays])
  const holiday = byDate.get(selected)
  const crossed = noHearingDates.has(selected)
  const why = noHearingReasons.get(selected) || ''
  const limit = hearingLimitFor(selected)
  const tone = h => c[{ district: 'district', high: 'high' }[holidayCourtClass(h)] || 'both']
  const move = n => setCalendarViewDate(new Date(year, month + n, 1))
  const swipe = Gesture.Pan().activeOffsetX([-24, 24]).failOffsetY([-14, 14]).onEnd(e => { if (Math.abs(e.translationX) > 55) runOnJS(move)(e.translationX < 0 ? 1 : -1) })
  const upcoming = (holidays || []).filter(h => h.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3)

  async function toggle() {
    const listed = cases.filter(x => x.nextHearing === selected).length
    if (crossed) { toggleNoHearingDate(selected); return }
    if (listed > 0 && !(await crossQuestion(listed, 'Cross out anyway'))) return
    setReason('mark')
  }
  const goToday = () => { const d = new Date(); setCalendarDate(d); setCalendarViewDate(d) }

  return (
    <Card>
      <View style={s.head}>
        <Text variant="title" style={{ flex: 1 }}>{calendarViewDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</Text>
        {(selected !== today || formatDate(new Date(year, month, 1)).slice(0, 7) !== today.slice(0, 7)) && <Button small kind="ghost" title="Today" onPress={goToday} />}
        <IconButton icon="chevron-left" label="Previous month" onPress={() => move(-1)} />
        <IconButton icon="chevron-right" label="Next month" onPress={() => move(1)} />
      </View>
      <GestureDetector gesture={swipe}>
        <View style={s.grid}>
          {WEEKDAYS.map((d, i) => <View key={d} style={s.dow}><Text variant="smallStrong" color={i === 0 ? c.critical : c.muted}>{d}</Text></View>)}
          {Array.from({ length: getFirstDayOfMonth(year, month) }, (_, i) => <View key={`e${i}`} style={s.cell} />)}
          {Array.from({ length: getDaysInMonth(year, month) }, (_, i) => {
            const d = new Date(year, month, i + 1)
            const ds = formatDate(d)
            const on = ds === selected
            const h = byDate.get(ds)
            const count = hearingCountsByDate.get(ds) || 0
            const cross = noHearingDates.has(ds)
            const dayLimit = hearingLimitFor(ds)
            const full = dayLimit != null && count >= dayLimit && !cross
            return (
              <Pressable key={ds} style={s.cell} onPress={() => { haptic('snap'); setCalendarDate(d) }} accessibilityRole="button" accessibilityState={{ selected: on }}
                accessibilityLabel={[d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }), cross && 'crossed out', h && `${h.label} holiday`, count > 0 && `${count} hearing${count === 1 ? '' : 's'}`, full && 'day full'].filter(Boolean).join(', ')}>
                <View style={[s.day, h && !on && { backgroundColor: alpha(tone(h), c.dark ? 0.2 : 0.12) }, ds === today && !on && s.today, on && s.selected]}>
                  <Text style={{ fontFamily: on || ds === today ? FONT.bold : FONT.semi, fontSize: 16, lineHeight: 20 }} color={on ? '#fff' : h ? tone(h) : d.getDay() === 0 ? c.critical : c.text}>{i + 1}</Text>
                  {count > 0 && <View style={[s.count, on && { backgroundColor: '#C9A84C' }, full && s.full]}><Text style={{ fontFamily: FONT.bold, fontSize: 11.5, lineHeight: 15 }} color={full ? '#fff' : on ? '#0a1628' : c.goldText}>{count}</Text></View>}
                  {cross && <View style={s.cross} pointerEvents="none"><Icon name="close" size={40} color="rgba(198, 40, 40, 0.42)" /></View>}
                </View>
              </Pressable>
            )
          })}
        </View>
      </GestureDetector>
      <View style={s.legend}>
        {[['District Court', c.district], ['High Court', c.high], ['Both', c.both], ['Day full', c.critical]].map(([label, color]) => (
          <Row key={label} gap={6}><View style={[s.dot, { backgroundColor: color }]} /><Text variant="small">{label}</Text></Row>
        ))}
      </View>
      {holiday && (
        <Notice tone="gold" icon="beach">
          <Text variant="strong">{holiday.label}</Text>
          <Text variant="small">{formatShortDate(holiday.date)} · {holidayCourtLabel(holiday)} holiday</Text>
          {!!holiday.description && <LinkText variant="small" text={holiday.description} />}
        </Notice>
      )}
      {crossed && (
        <Notice tone="error" icon="close" action={why ? 'Edit reason' : 'Add reason'} onAction={() => setReason('edit')}>{`This date is crossed out.${why ? ` Reason: ${why}` : ''}`}</Notice>
      )}
      <ButtonRow>
        <Button fill small icon={wide ? undefined : crossed ? 'refresh' : 'close'} title={crossed ? 'Remove cross' : 'No-hearing date'} onPress={toggle} />
        <Button fill small icon={wide ? undefined : 'gavel'} title={`Daily limit${limit != null ? `: ${limit}` : ''}`} onPress={() => setLimitOpen(true)} />
      </ButtonRow>
      {upcoming.length > 0 && (
        <Section title={`Upcoming holidays (${upcoming.length})`} open={holidaysOpen} onToggle={() => setHolidaysOpen(v => !v)}>
          {upcoming.map(h => (
            <Row key={h.id}><View style={[s.dot, { backgroundColor: tone(h) }]} /><Text style={{ flex: 1 }} color={c.text}>{h.label}</Text><Text variant="small">{formatShortDate(h.date)}</Text></Row>
          ))}
        </Section>
      )}
      {reason && <ReasonSheet date={selected} editing={reason === 'edit'} initial={reason === 'edit' ? why : ''} onSave={text => (reason === 'edit' ? updateNoHearingReason(selected, text) : toggleNoHearingDate(selected, text))} onClose={() => setReason(null)} />}
      {limitOpen && <LimitSheet date={selected} onClose={() => setLimitOpen(false)} />}
    </Card>
  )
}
