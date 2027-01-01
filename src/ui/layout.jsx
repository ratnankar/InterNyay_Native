import { Children, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native'
import Animated, { Easing, FadeIn, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import { LinearGradient } from 'expo-linear-gradient'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { refreshNow } from '../utils/liveRefresh'
import Button, { Press } from './Button'
import Icon from './Icon'
import { Backdrop } from './Strip'
import Text from './Text'
import { alpha, cardShadow, FONT, makeStyles, PAGE_MAX, PAGE_PAD, px, radius, readable, TABLET, useColors, useLayout } from './theme'

export const NAV_CLEARANCE = px(138)
const ABOVE_BARS = 80
const LOADING_DELAY = 180

const useStyles = makeStyles(c => ({
  page: { flex: 1, backgroundColor: c.bg },
  clear: { backgroundColor: 'transparent' },
  content: { padding: PAGE_PAD, gap: 12, width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center' },
  header: { gap: 9, marginBottom: 4 },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerText: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { flexGrow: 1 },
  topRow: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  top: { width: 34, height: 34, borderRadius: 17, backgroundColor: c.ink, borderWidth: 1, borderColor: c.dark ? '#36486b' : c.ink, alignItems: 'center', justifyContent: 'center', shadowColor: '#0a1628', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 5 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  lineIcon: { height: 18, justifyContent: 'center' },
  rule: { height: 2, borderRadius: 1, marginTop: 3 },
  toolbar: { backgroundColor: c.surface, borderRadius: radius.card, borderWidth: 1, borderColor: c.line, paddingVertical: 9, paddingHorizontal: 11, gap: 8, ...cardShadow(c) },
  inset: { paddingLeft: 24 },
  card: { backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, padding: TABLET ? 17 : 13, gap: 8, ...cardShadow(c) },
  cellCard: { flexGrow: 1 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 9, minHeight: 48 },
  section: { backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, overflow: 'hidden' },
  sectionIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
  sectionBody: { paddingHorizontal: 12, paddingBottom: 12, gap: 10, borderTopWidth: 1, borderTopColor: c.lineSoft, paddingTop: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 7, columnGap: 12 },
  badge: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6 },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 28, paddingHorizontal: 24 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  bones: { gap: 12 },
  boneCard: { elevation: 0, shadowOpacity: 0 },
  bone: { backgroundColor: c.line },
  boneBody: { gap: 9 },
  boneTitle: { gap: 7, paddingLeft: 9, borderLeftWidth: 3, borderLeftColor: c.line },
  boneRule: { height: 1, backgroundColor: c.line },
  boneFacts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  boneFact: { width: '50%', gap: 5 },
  boneStrip: { opacity: 0.6 },
  bonePerson: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  boneText: { flex: 1, gap: 7 },
  boneLine: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.line },
  notice: { flexDirection: 'row', gap: 8, borderRadius: radius.md, padding: 10, alignItems: 'flex-start' },
  divider: { height: 1, backgroundColor: c.lineSoft },
  gridRow: { flexDirection: 'row', gap: 10 },
  gridCell: { flex: 1 },
  split: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
}))

const TOP_AFTER = 900

export function useScrollTop(clearance = NAV_CLEARANCE) {
  const s = useStyles()
  const c = useColors()
  const insets = useSafeAreaInsets()
  const ref = useRef(null)
  const last = useRef(0)
  const idle = useRef(null)
  const [far, setFar] = useState(false)
  const onScroll = useCallback(e => {
    const { y } = e.nativeEvent.contentOffset
    const moved = y - last.current
    if (Math.abs(moved) < 4 && y > TOP_AFTER) return
    last.current = y
    clearTimeout(idle.current)
    const up = moved < 0 && y > TOP_AFTER
    setFar(up)
    if (up) idle.current = setTimeout(() => setFar(false), 2500)
  }, [])
  useEffect(() => () => clearTimeout(idle.current), [])
  const toTop = () => {
    const list = ref.current
    if (list?.scrollToOffset) list.scrollToOffset({ offset: 0, animated: true })
    else list?.scrollTo?.({ y: 0, animated: true })
  }
  const button = far && (
    <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)} pointerEvents="box-none" style={[s.topRow, { bottom: insets.bottom + Math.min(clearance, ABOVE_BARS) }]}>
      <Press onPress={toTop} label="Back to top" hitSlop={10} style={s.top}><View style={{ transform: [{ rotate: '180deg' }] }}><Icon name="chevron-down" size={20} color={c.goldLight} /></View></Press>
    </Animated.View>
  )
  return { ref, onScroll, button }
}

export function Screen({ children, onRefresh, form, clear, contentStyle, clearance = NAV_CLEARANCE, scrollRef }) {
  const s = useStyles()
  const c = useColors()
  const insets = useSafeAreaInsets()
  const top = useScrollTop(clearance)
  const [refreshing, setRefreshing] = useState(false)
  async function refresh() {
    setRefreshing(true)
    try { refreshNow(); await onRefresh?.() } finally { setTimeout(() => setRefreshing(false), 500) }
  }
  const attach = node => { top.ref.current = node; if (scrollRef) scrollRef.current = node }
  const Scroll = form ? KeyboardAwareScrollView : ScrollView
  return (
    <View style={[s.page, clear && s.clear]}>
      <Scroll ref={attach} style={[s.page, clear && s.clear]} contentContainerStyle={[s.content, { paddingBottom: insets.bottom + clearance }, contentStyle]} keyboardShouldPersistTaps="handled"
        onScroll={top.onScroll} scrollEventThrottle={64}
        {...(form ? { bottomOffset: 24 } : {})}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.gold} colors={[c.gold]} progressBackgroundColor={c.surface} />}>
        {children}
      </Scroll>
      {top.button}
    </View>
  )
}

const INLINE_TITLE = 16

export function PageHeader({ title, subtitle, children }) {
  const s = useStyles()
  const c = useColors()
  const { wide, narrow } = useLayout()
  const actions = Children.toArray(children)
  const beside = wide || (actions.length === 1 && title.length <= INLINE_TITLE && !narrow)
  return (
    <View style={s.header}>
      <View style={s.headerTop}>
        <View style={s.headerText}>
          <Text variant="display" accessibilityRole="header">{title}</Text>
          {!!subtitle && <Text color={c.muted}>{subtitle}</Text>}
        </View>
        {beside && actions.length > 0 && <View style={s.actions}>{actions}</View>}
      </View>
      {!beside && actions.length > 0 && <View style={s.actions}>{actions.map(a => <View key={a.key} style={s.action}>{a}</View>)}</View>}
      <LinearGradient colors={[c.gold, c.goldLight, alpha(c.gold, 0)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.rule} />
    </View>
  )
}

export const Toolbar = ({ children, style }) => <View style={[useStyles().toolbar, style]}>{children}</View>

function CardIds({ caseNo, cnrNo }) {
  const c = useColors()
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>
      <Text variant="smallStrong" color={c.text}>{caseNo || 'No case number'}</Text>
      {!!cnrNo && <Text variant="small">CNR {cnrNo}</Text>}
    </View>
  )
}

export function CardTitle({ children, accent, onPress, lines = 3, inset = 0, ids }) {
  return (
    <View style={{ justifyContent: 'center', gap: 3, paddingLeft: accent ? 12 : 0 }}>
      {accent && <View style={{ position: 'absolute', left: 0, width: 4, top: 3, bottom: 2, borderRadius: 2, backgroundColor: accent }} />}
      <Text variant="heading" numberOfLines={lines} accessibilityRole={onPress ? 'button' : undefined} onPress={onPress} style={inset ? { paddingRight: inset } : undefined}>{children}</Text>
      {ids && <CardIds {...ids} />}
    </View>
  )
}

const CellContext = createContext(false)

export function Card({ children, onPress, style, accent, label, nested }) {
  const s = useStyles()
  const c = useColors()
  const cell = useContext(CellContext) && s.cellCard
  const body = accent ? <><View style={{ position: 'absolute', left: 10, top: 11, bottom: 11, width: 4, borderRadius: 2, backgroundColor: accent }} />{children}</> : children
  const inset = accent && s.inset
  const inner = <Backdrop.Provider value={c.surface}>{body}</Backdrop.Provider>
  if (!onPress) return <View style={[s.card, cell, style, inset]}>{inner}</View>
  return <Press onPress={onPress} scale={0.985} style={[s.card, cell, style, inset]} {...(nested ? { accessible: false, role: 'none' } : { label })}>{inner}</Press>
}

export function Section({ icon, title, summary, note, open: openProp, onToggle, defaultOpen = false, children, right }) {
  const s = useStyles()
  const c = useColors()
  const [own, setOwn] = useState(defaultOpen)
  const open = onToggle ? !!openProp : own
  return (
    <Animated.View layout={LinearTransition.duration(180)} style={s.section}>
      <Press style={s.sectionHead} scale={0.99} onPress={onToggle || (() => setOwn(v => !v))} state={{ expanded: open }} label={[title, summary, note].filter(Boolean).join(', ')}>
        {icon && <View style={s.sectionIcon}><Icon name={icon} size={15} color={c.gold} /></View>}
        <View style={{ flex: 1 }}>
          <Text variant="subheading">{title}</Text>
          {!!summary && <Text variant="small">{summary}</Text>}
          {!!note && <Text variant="small">{note}</Text>}
        </View>
        {right}
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}><Icon name="chevron-down" size={18} color={c.muted} /></View>
      </Press>
      {!!open && <Animated.View entering={FadeIn.duration(180)} style={s.sectionBody}>{children}</Animated.View>}
    </Animated.View>
  )
}

const keepTogether = value => (typeof value === 'string' ? value.replace(/\bFloor (?=\S)/g, 'Floor\u00a0') : value)

export function InfoGrid({ rows, columns, blanks }) {
  const s = useStyles()
  const c = useColors()
  const { wide } = useLayout()
  const n = columns || (wide ? 3 : 2)
  const shown = rows.filter(r => r && (blanks || r.always || (r.value !== '' && r.value != null && r.value !== false)))
  return (
    <View style={s.grid}>
      {shown.map((r, i) => (
        <View key={`${r.label}-${i}`} style={{ width: r.wide ? '100%' : `${100 / n - 4}%`, flexGrow: r.wide ? 1 : 0, gap: 1 }}>
          <Text variant="caption">{r.label}</Text>
          {typeof r.value === 'string' || typeof r.value === 'number'
            ? <Text variant="value" selectable color={r.color || c.text} style={r.mono && { fontSize: 12 }}>{r.value === '' ? '—' : keepTogether(r.value)}</Text>
            : r.value ?? <Text variant="value">—</Text>}
        </View>
      ))}
    </View>
  )
}

export function Badge({ label, color, dot, nature }) {
  const s = useStyles()
  const c = useColors()
  const tint = color ? readable(color, c) : c.muted
  return (
    <View style={[s.badge, { backgroundColor: nature ? c.natureTint : color && tint.startsWith('#') ? alpha(tint, c.dark ? 0.2 : 0.1) : c.surface2 }]}>
      {dot && <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: tint }} />}
      <Text style={{ fontFamily: FONT.bold, fontSize: 12, lineHeight: 17 }} color={nature ? c.natureText : color ? tint : c.textMid}>{label}</Text>
    </View>
  )
}

export function Empty({ icon = 'folder', title, note, action, onAction }) {
  const s = useStyles()
  const c = useColors()
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}><Icon name={icon} size={30} color={c.natureText} tone={c.gold} /></View>
      <Text variant={note ? 'heading' : 'small'} center>{title}</Text>
      {!!note && <Text variant="small" center>{note}</Text>}
      {!!action && <Button title={action} kind="gold" onPress={onAction} style={{ marginTop: 6 }} />}
    </View>
  )
}

function Bone({ width = '60%', height = 10, round = 5, style }) {
  const s = useStyles()
  return <View style={[s.bone, { width, height, borderRadius: round }, style]} />
}

function Lines({ widths }) {
  return widths.map((width, i) => <Bone key={i} width={width} height={i ? 9 : 13} />)
}

function CaseShape({ facts }) {
  const s = useStyles()
  return (
    <>
      <Bone width={72} height={22} round={11} />
      <View style={s.boneTitle}><Lines widths={['62%', '44%']} /></View>
      <View style={s.boneRule} />
      <View style={s.boneFacts}>{Array.from({ length: facts }, (_, i) => <View key={i} style={s.boneFact}><Bone width="42%" height={8} /><Bone width={i % 2 ? '60%' : '78%'} /></View>)}</View>
      <Bone width="100%" height={40} round={10} style={s.boneStrip} />
    </>
  )
}

function PersonShape({ lines }) {
  const s = useStyles()
  return (
    <>
      <View style={s.bonePerson}><Bone width={40} height={40} round={20} /><View style={s.boneText}><Lines widths={['58%', '40%']} /></View></View>
      {lines.map((width, i) => <Bone key={i} width={width} />)}
    </>
  )
}

const SHAPES = {
  case: () => <CaseShape facts={11} />,
  application: () => <CaseShape facts={6} />,
  client: () => <PersonShape lines={['55%', '35%', '80%', '60%']} />,
  person: () => <PersonShape lines={[]} />,
  hearing: () => <><Lines widths={['66%']} /><Row gap={6}><Bone width={64} height={22} round={11} /><Bone width={110} height={22} round={11} /></Row><Bone width="45%" /><Bone width="35%" /></>,
  form: () => <><Lines widths={['50%', '70%']} /><Row gap={8}><Bone width="31%" height={34} round={9} /><Bone width="31%" height={34} round={9} /><Bone width="31%" height={34} round={9} /></Row></>,
  plan: () => <><Lines widths={['30%', '50%']} /><Bone width="40%" height={22} /><Lines widths={['70%', '60%', '65%']} /><Bone width="100%" height={38} round={10} /></>,
  document: () => <><Lines widths={['62%', '48%']} /><Bone width={150} height={20} round={10} /><Bone width={84} height={30} round={9} /></>,
  calendar: () => <><Lines widths={['45%']} />{[0, 1, 2, 3, 4, 5].map(week => <Row key={week} style={{ justifyContent: 'space-between', paddingVertical: 8 }}>{[0, 1, 2, 3, 4, 5, 6].map(day => <Bone key={day} width={18} />)}</Row>)}</>,
  row: () => <Lines widths={['60%', '40%']} />,
  line: () => <Lines widths={['32%', '85%', '45%']} />,
}

export function Skeleton({ kind = 'row', count = 1 }) {
  const s = useStyles()
  const o = useSharedValue(0.55)
  useEffect(() => { o.value = withRepeat(withTiming(1, { duration: 750, easing: Easing.inOut(Easing.quad) }), -1, true) }, [o])
  const pulse = useAnimatedStyle(() => ({ opacity: o.value }))
  return (
    <Animated.View entering={FadeIn.delay(LOADING_DELAY).duration(180)} style={s.bones} accessibilityLabel="Loading">
      {Array.from({ length: count }, (_, i) => <View key={i} style={kind === 'line' ? s.boneLine : [s.card, s.boneCard]}><Animated.View style={[s.boneBody, pulse]}>{SHAPES[kind]()}</Animated.View></View>)}
    </Animated.View>
  )
}

export function Loading({ text = 'Loading…' }) {
  const c = useColors()
  return <View style={{ alignItems: 'center', gap: 10, padding: 30 }}><ActivityIndicator color={c.gold} /><Text color={c.muted}>{text}</Text></View>
}

export function Notice({ tone = 'info', children, action, onAction, icon }) {
  const s = useStyles()
  const c = useColors()
  const [bg, fg, name] = {
    info: [c.infoTint, c.onhold, 'note'], warn: [c.warnTint, c.pending, 'warning'], error: [c.criticalTint, c.critical, 'warning'], success: [c.successTint, c.active, 'check'], gold: [c.goldTint, c.goldText, 'bell'],
  }[tone]
  return (
    <View style={[s.notice, { backgroundColor: bg }]} accessibilityRole={tone === 'error' ? 'alert' : undefined}>
      <Icon name={icon || name} size={16} color={fg} />
      <View style={{ flex: 1, gap: 6 }}>
        {typeof children === 'string' ? <Text color={c.text} variant="small">{children}</Text> : children}
        {!!action && <Button small kind="outline" title={action} onPress={onAction} style={{ alignSelf: 'flex-start' }} />}
      </View>
    </View>
  )
}

export const Divider = () => <View style={useStyles().divider} />

export function IconLine({ icon, children, onPress, label }) {
  const s = useStyles()
  const c = useColors()
  const body = <Text style={{ flex: 1, fontSize: 13, lineHeight: 18, fontFamily: onPress ? FONT.medium : FONT.body, textDecorationLine: onPress ? 'underline' : 'none' }} color={onPress ? c.text : c.muted}>{children}</Text>
  const row = <><View style={s.lineIcon}><Icon name={icon} size={15} color={c.muted} /></View>{body}</>
  if (!onPress) return <View style={s.line}>{row}</View>
  return <Press scale={0.99} hitSlop={5} role="link" label={label} onPress={onPress} style={s.line}>{row}</Press>
}
export const Row = ({ children, style, wrap, gap }) => <View style={[useStyles().row, wrap && { flexWrap: 'wrap' }, gap != null && { gap }, style]}>{children}</View>

export function Columns({ children, columns }) {
  const s = useStyles()
  const layout = useLayout()
  const n = columns || layout.columns
  const items = Children.toArray(children)
  if (n === 1) return <View style={{ gap: 10 }}>{items}</View>
  const rows = Array.from({ length: Math.ceil(items.length / n) }, (_, r) => items.slice(r * n, r * n + n))
  return (
    <CellContext.Provider value>
      <View style={{ gap: 10 }}>
        {rows.map((row, r) => (
          <View key={row[0].key ?? r} style={s.gridRow}>
            {Array.from({ length: n }, (_, k) => <View key={row[k]?.key ?? `gap-${k}`} style={s.gridCell}>{row[k]}</View>)}
          </View>
        ))}
      </View>
    </CellContext.Provider>
  )
}

export function Cell({ columns, children }) {
  if (columns === 1) return children
  return <CellContext.Provider value><View style={{ flex: 1 / columns }}>{children}</View></CellContext.Provider>
}

export function Split({ left, right, ratio = 1, from = 861 }) {
  const s = useStyles()
  const { width } = useLayout()
  if (width < from) return <>{left}{right}</>
  return (
    <View style={s.split}>
      <View style={{ flex: ratio, gap: 14 }}>{left}</View>
      <View style={{ flex: 1, gap: 14 }}>{right}</View>
    </View>
  )
}

export function Bar({ children, sizes = [] }) {
  const { wide } = useLayout()
  if (!wide) return children
  return <Row gap={10}>{Children.toArray(children).map((child, i) => <View key={child.key ?? i} style={sizes[i] === 0 ? undefined : { flex: sizes[i] ?? 1 }}>{child}</View>)}</Row>
}

export function SeeMore({ remaining, onPress }) {
  if (!remaining) return null
  return <Button title={`See more (${remaining})`} kind="soft" icon="chevron-down" onPress={onPress} />
}

const StatWidth = createContext(0)
const STAT_GAP = 7

export function Stats({ children }) {
  const s = useStyles()
  const { inner, wide } = useLayout()
  const items = Children.toArray(children)
  const n = items.length
  const perRow = wide ? (n > 5 ? 4 : n) : n === 3 || n > 4 ? 3 : 2
  const width = Math.floor((inner - STAT_GAP * (perRow - 1)) / perRow)
  return (
    <View style={s.stats}>
      {items.map((item, i) => (
        <StatWidth.Provider key={item.key ?? i} value={width}>
          <View style={{ flexGrow: 1, flexBasis: width - 1 }}>{item}</View>
        </StatWidth.Provider>
      ))}
    </View>
  )
}

export function Stat({ label, value, tone }) {
  const c = useColors()
  const width = useContext(StatWidth)
  const tight = width > 0 && width < 150
  const pad = tight ? 11 : 13
  const size = width ? Math.max(13, Math.min(19, (width - pad * 2 - 2) / (String(value).length * 0.58))) : 19
  return (
    <Card style={[{ flexGrow: 1, gap: 2, padding: pad }, !width && { flex: 1, minWidth: 140 }]} label={`${label}, ${value}`}>
      <Text variant="caption" numberOfLines={tight ? 2 : undefined}>{label}</Text>
      <Text variant="title" color={tone || c.text} numberOfLines={1} style={{ fontFamily: FONT.headingBold, fontSize: size }}>{value}</Text>
    </Card>
  )
}
