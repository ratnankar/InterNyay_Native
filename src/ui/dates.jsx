import { useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import { useApp } from '../context/AppContext'
import { formatDate, formatDisplayDate, getDaysInMonth, getFirstDayOfMonth, hearingDateProblem, isSunday, parseIsoDate } from '../utils/dateUtils'
import { WEEKDAYS } from '../utils/text'
import Button, { IconButton, Press } from './Button'
import { Field } from './fields'
import Icon from './Icon'
import { Sheet } from './overlay'
import Text from './Text'
import { FONT, makeStyles, radius, useColors } from './theme'

const useStyles = makeStyles(c => ({
  box: { minHeight: 38, borderRadius: radius.md, borderWidth: 1, borderColor: c.input, backgroundColor: c.surfaceAlt, flexDirection: 'row', alignItems: 'center', paddingLeft: 11, paddingRight: 5, gap: 8 },
  opener: { flex: 1, minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 5 },
  value: { flex: 1, fontSize: 14.5 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dow: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 6 },
  cell: { width: `${100 / 7}%`, height: 40, alignItems: 'center', justifyContent: 'center' },
  day: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: 1.4, borderColor: c.gold },
  selected: { backgroundColor: c.gold },
  years: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  year: { width: '23%', minHeight: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, borderWidth: 1, borderColor: c.line },
}))

const startOfMonth = value => {
  const d = value ? parseIsoDate(value) : new Date()
  return Number.isNaN(d.getTime()) ? new Date() : new Date(d.getFullYear(), d.getMonth(), 1)
}

function MonthPicker({ value, onPick, dayState, min, max }) {
  const s = useStyles()
  const c = useColors()
  const [view, setView] = useState(() => startOfMonth(value))
  const [years, setYears] = useState(false)
  const year = view.getFullYear()
  const month = view.getMonth()
  const today = formatDate(new Date())
  const now = new Date().getFullYear()
  const move = n => setView(new Date(year, month + n, 1))
  return (
    <View style={{ gap: 6 }}>
      <View style={s.head}>
        <IconButton icon="chevron-left" label="Previous month" onPress={() => move(-1)} />
        <Pressable onPress={() => setYears(v => !v)} accessibilityRole="button" accessibilityLabel="Choose a year" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 }}>
          <Text variant="subheading">{view.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</Text>
          <Icon name="chevron-down" size={18} color={c.muted} />
        </Pressable>
        <IconButton icon="chevron-right" label="Next month" onPress={() => move(1)} />
      </View>
      {years ? (
        <View style={s.years}>
          {Array.from({ length: 24 }, (_, i) => now + 3 - i).map(y => (
            <Pressable key={y} style={[s.year, y === year && s.selected]} onPress={() => { setView(new Date(y, month, 1)); setYears(false) }}>
              <Text variant="strong" color={y === year ? c.navy : c.text}>{y}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={s.grid}>
          {WEEKDAYS.map((d, i) => <View key={d} style={s.dow}><Text variant="smallStrong" color={i === 0 ? c.sunday : c.muted}>{d}</Text></View>)}
          {Array.from({ length: getFirstDayOfMonth(year, month) }, (_, i) => <View key={`e${i}`} style={s.cell} />)}
          {Array.from({ length: getDaysInMonth(year, month) }, (_, i) => {
            const ds = formatDate(new Date(year, month, i + 1))
            const { full, crossed, note } = dayState?.(ds) || {}
            const off = full || (min && ds < min) || (max && ds > max)
            const on = ds === value
            return (
              <Pressable key={ds} style={s.cell} disabled={!!off} onPress={() => onPick(ds)} accessibilityRole="button" accessibilityState={{ selected: on, disabled: !!off }}
                accessibilityLabel={`${formatDisplayDate(ds)}${note ? `, ${note}` : ''}`}>
                <View style={[s.day, ds === today && s.today, on && s.selected, full && { backgroundColor: c.criticalTint }]}>
                  <Text style={{ fontFamily: on ? FONT.bold : FONT.body, fontSize: 14 }}
                    color={on ? c.navy : off ? c.faint : isSunday(ds) ? c.sunday : c.text}>{i + 1}</Text>
                  {!!crossed && <View style={{ position: 'absolute' }}><Icon name="close" size={30} color="rgba(198, 40, 40, 0.42)" /></View>}
                </View>
              </Pressable>
            )
          })}
        </View>
      )}
    </View>
  )
}

export function DateField({ label, required, hint, error, side, value, onChange, placeholder = 'Select date', clearable = true, disabled, dayState, footnote, min, max, title }) {
  const s = useStyles()
  const c = useColors()
  const [open, setOpen] = useState(false)
  const pick = ds => { setOpen(false); onChange(ds) }
  return (
    <Field label={label} required={required} hint={hint} error={error} side={side}>
      <View style={[s.box, error && { borderColor: c.critical }, disabled && { opacity: 0.6 }]}>
        <Press style={s.opener} scale={0.985} disabled={disabled} onPress={() => setOpen(true)} label={`${label || placeholder}${value ? `, ${formatDisplayDate(value)}` : ''}`}>
          <Text style={s.value} color={value ? c.text : c.faint}>{value ? formatDisplayDate(value) : placeholder}</Text>
          <Icon name="calendar" size={16} color={c.muted} />
        </Press>
        {clearable && !!value && !disabled && <IconButton small icon="close" label="Clear date" onPress={() => onChange('')} />}
      </View>
      {open && (
        <Sheet title={title || label || placeholder} onClose={() => setOpen(false)}>
          <MonthPicker value={value} onPick={pick} dayState={dayState} min={min} max={max} />
          {!!footnote && <Text variant="small">{footnote}</Text>}
          <Button title="Today" kind="soft" onPress={() => pick(formatDate(new Date()))} disabled={!!dayState?.(formatDate(new Date()))?.full} />
        </Sheet>
      )}
    </Field>
  )
}

export function HearingDateField({ caseId = null, value, ...rest }) {
  const { noHearingDates, noHearingReasons, isDayFull, dayFullProblem, hearingLimitFor, hearingCountsByDate } = useApp()
  const problem = hearingDateProblem(value, ds => dayFullProblem(ds, caseId))
  const dayState = ds => {
    const full = ds !== value && isDayFull(ds, caseId)
    const crossed = noHearingDates.has(ds)
    const reason = noHearingReasons?.get(ds)
    return { full, crossed, note: full ? `Full, ${hearingCountsByDate.get(ds) || 0} of ${hearingLimitFor(ds)} hearings` : crossed ? `Crossed out${reason ? `, ${reason}` : ''}` : '' }
  }
  return <DateField {...rest} value={value} dayState={dayState} error={problem ? `${problem} — pick another date.` : rest.error} footnote="Full days can't be chosen. Crossed-out dates can." />
}

const formatTime = t => {
  const m = String(t || '').match(/^(\d{1,2}):(\d{2})/)
  if (!m) return String(t || '')
  const h = Number(m[1])
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`
}

export function TimeField({ label, value, onChange, required }) {
  const s = useStyles()
  const c = useColors()
  const [open, setOpen] = useState(false)
  const [hour, setHour] = useState(10)
  const [minute, setMinute] = useState(0)
  useEffect(() => {
    const m = String(value || '').match(/^(\d{1,2}):(\d{2})/)
    if (open && m) { setHour(Number(m[1])); setMinute(Number(m[2])) }
  }, [open, value])
  const cell = (on, text, press) => (
    <Pressable key={text} style={[s.year, on && s.selected]} onPress={press} accessibilityRole="button" accessibilityState={{ selected: on }}><Text variant="strong" color={on ? c.navy : c.text}>{text}</Text></Pressable>
  )
  return (
    <Field label={label} required={required}>
      <View style={s.box}>
        <Press style={s.opener} scale={0.985} onPress={() => setOpen(true)} label={`${label}${value ? `, ${formatTime(value)}` : ''}`}>
          <Text style={s.value} color={value ? c.text : c.faint}>{value ? formatTime(value) : 'Select time'}</Text>
        </Press>
        {!!value && <IconButton small icon="close" label="Clear time" onPress={() => onChange('')} />}
      </View>
      {open && (
        <Sheet title={label} onClose={() => setOpen(false)} footer={<Button fill kind="gold" title={`Set ${formatTime(`${hour}:${String(minute).padStart(2, '0')}`)}`} onPress={() => { setOpen(false); onChange(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`) }} />}>
          <Text variant="label">Hour</Text>
          <View style={s.years}>{Array.from({ length: 24 }, (_, i) => (i + 8) % 24).map(h => cell(h === hour, formatTime(`${h}:00`).replace(':00', ''), () => setHour(h)))}</View>
          <Text variant="label">Minutes</Text>
          <View style={s.years}>{[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map(m => cell(m === minute, String(m).padStart(2, '0'), () => setMinute(m)))}</View>
        </Sheet>
      )}
    </Field>
  )
}

