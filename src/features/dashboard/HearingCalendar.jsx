import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { runOnJS } from 'react-native-reanimated'
import { holidayCourtClass } from '../../constants/holidays'
import { useApp } from '../../context/AppContext'
import useSessionState from '../../hooks/useSessionState'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDate, formatDisplayDate, formatShortDate, getDaysInMonth, getFirstDayOfMonth } from '../../utils/dateUtils'
import { haptic } from '../../utils/haptics'
import { Button, ButtonRow, CalendarDay, CalendarGrid, CalendarLegend, Card, Chip, fullRing, HolidayCard, holidayDateColor, HolidaySwatch, Icon, IconButton, Input, makeStyles, Notice, Press, Row, Sheet, Strip, Text, useColors } from '../../ui'

const REASONS = ['Court holiday', 'Out of station', 'Personal leave', 'Strike / boycott', 'Judge on leave']
const MAX_LIMIT = 200

const LEGEND = [['district', 'District Court'], ['high', 'High Court'], ['both', 'Both'], ['full', 'Day full']]

const useStyles = makeStyles(c => ({
  card: { padding: 17 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nav: { width: 37, borderColor: c.line },
  action: { flexBasis: 'auto', paddingHorizontal: 7, gap: 4, minHeight: 32 },
  note: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 },
  link: { textDecorationLine: 'underline' },
  holidays: { borderTopWidth: 1, borderTopColor: c.lineSoft, marginTop: 6, paddingTop: 8, gap: 6 },
  holidayHead: { flexDirection: 'row', alignItems: 'center', minHeight: 32 },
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
      <Strip contentContainerStyle={{ gap: 8 }}>{REASONS.map(r => <Chip key={r} label={r} active={reason === r} onPress={() => setReason(r)} />)}</Strip>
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
  const move = n => setCalendarViewDate(new Date(year, month + n, 1))
  const swipe = Gesture.Pan().activeOffsetX([-24, 24]).failOffsetY([-14, 14]).onEnd(e => { if (Math.abs(e.translationX) > 55) runOnJS(move)(e.translationX < 0 ? 1 : -1) })
  const upcoming = (holidays || []).filter(h => h.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3)

  async function toggle() {
    const listed = cases.filter(x => x.nextHearing === selected).length
    if (crossed) { toggleNoHearingDate(selected); return }
    if (listed > 0 && !(await crossQuestion(listed, 'Cross out anyway'))) return
    setReason('mark')
  }

  return (
    <Card style={s.card}>
      <View style={s.head}>
        <Text variant="heading" style={{ flex: 1, fontSize: 16 }}>{calendarViewDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</Text>
        <IconButton small bordered size={21} color={c.text} icon="chevron-left" label="Previous month" onPress={() => move(-1)} style={s.nav} />
        <IconButton small bordered size={21} color={c.text} icon="chevron-right" label="Next month" onPress={() => move(1)} style={s.nav} />
      </View>
      <GestureDetector gesture={swipe}>
        <View>
          <CalendarGrid blanks={getFirstDayOfMonth(year, month)}>
            {Array.from({ length: getDaysInMonth(year, month) }, (_, i) => {
              const d = new Date(year, month, i + 1)
              const ds = formatDate(d)
              const h = byDate.get(ds)
              const count = hearingCountsByDate.get(ds) || 0
              const cross = noHearingDates.has(ds)
              const dayLimit = hearingLimitFor(ds)
              const full = dayLimit != null && count >= dayLimit && !cross
              return (
                <CalendarDay key={ds} date={d} selected={ds === selected} today={ds === today} holiday={h} count={count} crossed={cross} ring={full ? fullRing(c) : null}
                  onPress={() => { haptic('snap'); setCalendarDate(d) }}
                  label={[d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }), cross && 'crossed out', h && `${h.label} holiday`, count > 0 && `${count} hearing${count === 1 ? '' : 's'}`, full && 'day full'].filter(Boolean).join(', ')} />
              )
            })}
          </CalendarGrid>
        </View>
      </GestureDetector>
      <CalendarLegend items={LEGEND} />
      <ButtonRow>
        <Button fill small icon="close" title={crossed ? 'Remove cross from this date' : 'Mark as no-hearing date'} onPress={toggle} style={s.action} />
        <Button fill small title={`Daily hearing limit${limit != null ? `: ${limit}` : ''}`} onPress={() => setLimitOpen(true)} style={s.action} />
      </ButtonRow>
      {crossed && (
        <View style={s.note}>
          <Text variant="small">This date is crossed out.{!!why && <> Reason: <Text variant="smallStrong" color={c.muted}>{why}</Text></>}</Text>
          <Press hitSlop={8} onPress={() => setReason('edit')}><Text variant="small" color={c.text} style={s.link}>{why ? 'Edit reason' : 'Add reason'}</Text></Press>
        </View>
      )}
      {holiday && <HolidayCard holiday={holiday} when={formatShortDate(holiday.date)} />}
      {upcoming.length > 0 && (
        <View style={s.holidays}>
          <Press style={s.holidayHead} hitSlop={4} state={{ expanded: holidaysOpen }} onPress={() => setHolidaysOpen(v => !v)}>
            <Text variant="smallStrong" color={holidaysOpen ? c.text : c.muted} style={{ flex: 1 }}>{`Upcoming holidays (${upcoming.length})`}</Text>
            <View style={holidaysOpen && { transform: [{ rotate: '180deg' }] }}><Icon name="chevron-down" size={17} color={c.muted} /></View>
          </Press>
          {holidaysOpen && upcoming.map(h => (
            <Row key={h.id} gap={6}><HolidaySwatch small kind={holidayCourtClass(h)} /><Text variant="small" style={{ flex: 1 }} color={c.text}>{h.label}</Text><Text variant="smallStrong" color={holidayDateColor(h, c)}>{formatShortDate(h.date)}</Text></Row>
          ))}
        </View>
      )}
      {reason && <ReasonSheet date={selected} editing={reason === 'edit'} initial={reason === 'edit' ? why : ''} onSave={text => (reason === 'edit' ? updateNoHearingReason(selected, text) : toggleNoHearingDate(selected, text))} onClose={() => setReason(null)} />}
      {limitOpen && <LimitSheet date={selected} onClose={() => setLimitOpen(false)} />}
    </Card>
  )
}
