import { Pressable, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import Svg, { Path } from 'react-native-svg'
import { holidayCourtClass, holidayCourtLabel } from '../constants/holidays'
import { WEEKDAYS } from '../utils/text'
import Text, { LinkText } from './Text'
import { alpha, FONT, makeStyles, useColors } from './theme'

const SELECTED_TEXT = '#0a1628'
const BOTH_DAY = ['rgba(46, 125, 50, 0.55)', 'rgba(46, 125, 50, 0.55)', 'rgba(198, 40, 40, 0.55)', 'rgba(198, 40, 40, 0.55)']
const HARD_STOPS = [0, 0.5, 0.5, 1]
const SIZE = 38

const useStyles = makeStyles(c => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dow: { width: `${100 / 7}%`, alignItems: 'center', paddingTop: 3, paddingBottom: 9 },
  dowText: { fontFamily: FONT.bold, fontSize: 13, lineHeight: 18 },
  cell: { width: `${100 / 7}%`, height: SIZE + 2, alignItems: 'center', justifyContent: 'center' },
  day: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  today: { backgroundColor: c.bg },
  sundayToday: { backgroundColor: alpha(c.sunday, 0.12) },
  selected: { backgroundColor: '#C9A84C' },
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  ring: { borderWidth: 2, borderRadius: SIZE / 2 },
  number: { fontSize: 14, lineHeight: 17 },
  count: { fontFamily: FONT.bold, fontSize: 11, lineHeight: 12 },
  cross: { position: 'absolute', left: 5, top: 5 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 13, rowGap: 4, marginTop: 2 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 9.5, height: 9.5, borderRadius: 3, overflow: 'hidden' },
  full: { borderWidth: 1.4, borderColor: '#b45309' },
  card: { flexDirection: 'row', gap: 9, borderRadius: 10, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 9, overflow: 'hidden' },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 6, overflow: 'hidden' },
  cardText: { flex: 1, minWidth: 0 },
  cardCourt: { fontFamily: FONT.semi, fontSize: 13, lineHeight: 18, letterSpacing: 0.3 },
}))

const tint = c => alpha(c.district, c.dark ? 0.16 : 0.13)
const highTint = c => alpha(c.high, c.dark ? 0.15 : 0.11)
const holidayText = (kind, c) => ({ district: c.district, high: c.high })[kind] || c.text

function SplitFill({ colors, across }) {
  const s = useStyles()
  return <LinearGradient pointerEvents="none" colors={colors} locations={HARD_STOPS} start={{ x: 0, y: 0 }} end={{ x: 1, y: across ? 0 : 1 }} style={s.fill} />
}

export function CalendarGrid({ blanks, rowGap = 0, children }) {
  const s = useStyles()
  const c = useColors()
  return (
    <View style={[s.grid, { rowGap }]}>
      {WEEKDAYS.map((d, i) => <View key={d} style={s.dow}><Text style={s.dowText} color={i === 0 ? c.sunday : c.muted}>{d}</Text></View>)}
      {Array.from({ length: blanks }, (_, i) => <View key={`e${i}`} style={s.cell} />)}
      {children}
    </View>
  )
}

export function CalendarDay({ date, selected, today, holiday, count, crossed, ring, label, onPress }) {
  const s = useStyles()
  const c = useColors()
  const kind = holiday && !selected ? holidayCourtClass(holiday) : null
  const sunday = date.getDay() === 0
  const color = selected ? SELECTED_TEXT : crossed && !kind ? c.faint : kind ? holidayText(kind, c) : sunday ? c.sunday : c.text
  const font = selected || (today && !kind) ? FONT.bold : kind || sunday ? FONT.semi : FONT.body
  return (
    <Pressable style={s.cell} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={label}>
      <View style={[
        s.day,
        today && !kind && (sunday ? s.sundayToday : s.today),
        kind === 'district' && { backgroundColor: tint(c) },
        kind === 'high' && { backgroundColor: highTint(c) },
        selected && s.selected,
      ]}>
        {kind === 'both' && <SplitFill colors={BOTH_DAY} />}
        {ring && !selected && <View pointerEvents="none" style={[s.fill, s.ring, { borderColor: ring }]} />}
        <Text style={[s.number, { fontFamily: font }]} color={color}>{date.getDate()}</Text>
        {count > 0 && <Text style={s.count} color={selected ? SELECTED_TEXT : c.goldText}>{count}</Text>}
        {crossed && (
          <View style={s.cross} pointerEvents="none">
            <Svg width={SIZE - 10} height={SIZE - 10} viewBox="0 0 24 24"><Path d="M5 5l14 14M19 5L5 19" fill="none" stroke={selected ? SELECTED_TEXT : c.text} strokeWidth={2} strokeLinecap="round" /></Svg>
          </View>
        )}
      </View>
    </Pressable>
  )
}

export function HolidaySwatch({ kind, small }) {
  const s = useStyles()
  const c = useColors()
  return (
    <View style={[s.swatch, small && { width: 8, height: 8 }, kind === 'full' ? s.full : { backgroundColor: c[kind] }]}>
      {kind === 'both' && <SplitFill colors={[c.district, c.district, c.high, c.high]} />}
    </View>
  )
}

export function CalendarLegend({ items }) {
  const s = useStyles()
  return <View style={s.legend}>{items.map(([kind, label]) => <View key={kind} style={s.legendItem}><HolidaySwatch kind={kind} /><Text variant="caption">{label}</Text></View>)}</View>
}

export function HolidayCard({ holiday, when }) {
  const s = useStyles()
  const c = useColors()
  const kind = holidayCourtClass(holiday)
  const both = kind === 'both'
  return (
    <View style={[s.card, both ? { borderColor: c.line } : { borderColor: alpha(c[kind], c.dark ? 0.38 : 0.31), backgroundColor: kind === 'district' ? tint(c) : highTint(c) }]}>
      {both && <LinearGradient pointerEvents="none" colors={[tint(c), highTint(c)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.fill} />}
      <View style={[s.dot, !both && { backgroundColor: c[kind] }]}>{both && <SplitFill across colors={[c.district, c.district, c.high, c.high]} />}</View>
      <View style={s.cardText}>
        <Text variant="strong" color={holidayText(kind, c)}>{holiday.label}</Text>
        <Text style={s.cardCourt} color={c.muted}>{[when, `${holidayCourtLabel(holiday)} holiday`].filter(Boolean).join(' · ')}</Text>
        {!!holiday.description && <LinkText variant="small" text={holiday.description} />}
      </View>
    </View>
  )
}

export const holidayDateColor = (holiday, c) => holidayText(holidayCourtClass(holiday), c)
export const fullRing = c => alpha(c.dark ? c.sunday : '#b45309', 0.55)
