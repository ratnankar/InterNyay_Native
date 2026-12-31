import { Children, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native'
import Animated, { Easing, FadeIn, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { refreshNow } from '../utils/liveRefresh'
import Button, { Press } from './Button'
import Icon from './Icon'
import Text from './Text'
import { alpha, cardShadow, FONT, makeStyles, PAGE_MAX, PAGE_PAD, radius, readable, useColors, useLayout } from './theme'

export const NAV_CLEARANCE = 96

const useStyles = makeStyles(c => ({
  page: { flex: 1, backgroundColor: c.bg },
  content: { padding: PAGE_PAD, gap: 14, width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center' },
  header: { gap: 14 },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  headerText: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { flexGrow: 1 },
  top: { position: 'absolute', right: PAGE_PAD, width: 42, height: 42, borderRadius: 21, backgroundColor: c.ink, borderWidth: 1, borderColor: c.dark ? '#36486b' : c.ink, alignItems: 'center', justifyContent: 'center', shadowColor: '#0a1628', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 5 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  lineIcon: { height: 22, justifyContent: 'center' },
  rule: { height: 3, borderRadius: 2, backgroundColor: c.gold, width: 56, marginTop: 9 },
  card: { backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, padding: 16, gap: 10, ...cardShadow(c) },
  cellCard: { flexGrow: 1 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, minHeight: 62 },
  section: { backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, overflow: 'hidden' },
  sectionIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
  sectionBody: { paddingHorizontal: 14, paddingBottom: 14, gap: 12, borderTopWidth: 1, borderTopColor: c.lineSoft, paddingTop: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, columnGap: 14 },
  badge: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 38, paddingHorizontal: 24 },
  emptyIcon: { width: 66, height: 66, borderRadius: 33, backgroundColor: c.goldTint, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  skeleton: { backgroundColor: c.surface2, borderRadius: radius.lg },
  notice: { flexDirection: 'row', gap: 10, borderRadius: radius.md, padding: 12, alignItems: 'flex-start' },
  divider: { height: 1, backgroundColor: c.lineSoft },
  gridRow: { flexDirection: 'row', gap: 12 },
  gridCell: { flex: 1 },
  split: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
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
    <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)} style={[s.top, { bottom: insets.bottom + clearance }]}>
      <Press onPress={toTop} label="Back to top" hitSlop={10}><View style={{ transform: [{ rotate: '180deg' }] }}><Icon name="chevron-down" size={24} color={c.goldLight} /></View></Press>
    </Animated.View>
  )
  return { ref, onScroll, button }
}

export function Screen({ children, onRefresh, form, contentStyle, clearance = NAV_CLEARANCE, scrollRef }) {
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
    <View style={s.page}>
      <Scroll ref={attach} style={s.page} contentContainerStyle={[s.content, { paddingBottom: insets.bottom + clearance }, contentStyle]} keyboardShouldPersistTaps="handled"
        onScroll={top.onScroll} scrollEventThrottle={64}
        {...(form ? { bottomOffset: 24 } : {})}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.gold} colors={[c.gold]} progressBackgroundColor={c.surface} />}>
        {children}
      </Scroll>
      {top.button}
    </View>
  )
}

const INLINE_TITLE = 14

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
          <View style={s.rule} />
        </View>
        {beside && actions.length > 0 && <View style={s.actions}>{actions}</View>}
      </View>
      {!beside && actions.length > 0 && <View style={s.actions}>{actions.map(a => <View key={a.key} style={s.action}>{a}</View>)}</View>}
    </View>
  )
}

const CellContext = createContext(false)

export function Card({ children, onPress, style, accent, label, nested }) {
  const s = useStyles()
  const cell = useContext(CellContext) && s.cellCard
  const body = accent ? <><View style={{ position: 'absolute', left: 0, top: 14, bottom: 14, width: 4, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: accent }} />{children}</> : children
  if (!onPress) return <View style={[s.card, cell, style]}>{body}</View>
  return <Press onPress={onPress} scale={0.985} style={[s.card, cell, style]} {...(nested ? { accessible: false, role: 'none' } : { label })}>{body}</Press>
}

export function Section({ icon, title, summary, note, open: openProp, onToggle, defaultOpen = false, children, right }) {
  const s = useStyles()
  const c = useColors()
  const [own, setOwn] = useState(defaultOpen)
  const open = onToggle ? !!openProp : own
  return (
    <Animated.View layout={LinearTransition.duration(180)} style={s.section}>
      <Press style={s.sectionHead} scale={0.99} onPress={onToggle || (() => setOwn(v => !v))} state={{ expanded: open }} label={[title, summary, note].filter(Boolean).join(', ')}>
        {icon && <View style={s.sectionIcon}><Icon name={icon} size={19} color={c.gold} /></View>}
        <View style={{ flex: 1 }}>
          <Text variant="subheading">{title}</Text>
          {!!summary && <Text variant="small">{summary}</Text>}
          {!!note && <Text variant="small">{note}</Text>}
        </View>
        {right}
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}><Icon name="chevron-down" size={23} color={c.muted} /></View>
      </Press>
      {!!open && <Animated.View entering={FadeIn.duration(180)} style={s.sectionBody}>{children}</Animated.View>}
    </Animated.View>
  )
}

const keepTogether = value => (typeof value === 'string' ? value.replace(/\bFloor (?=\S)/g, 'Floor\u00a0') : value)

export function InfoGrid({ rows, columns }) {
  const s = useStyles()
  const c = useColors()
  const { wide } = useLayout()
  const n = columns || (wide ? 3 : 2)
  const shown = rows.filter(r => r && (r.always || (r.value !== '' && r.value != null && r.value !== false)))
  return (
    <View style={s.grid}>
      {shown.map((r, i) => (
        <View key={`${r.label}-${i}`} style={{ width: r.wide ? '100%' : `${100 / n - 4}%`, flexGrow: r.wide ? 1 : 0, gap: 1 }}>
          <Text variant="small">{r.label}</Text>
          {typeof r.value === 'string' || typeof r.value === 'number'
            ? <Text variant="strong" selectable color={r.color || c.text} style={r.mono && { fontSize: 14, letterSpacing: 0.2 }}>{r.value === '' ? '—' : keepTogether(r.value)}</Text>
            : r.value ?? <Text variant="strong">—</Text>}
        </View>
      ))}
    </View>
  )
}

export function Badge({ label, color, dot }) {
  const s = useStyles()
  const c = useColors()
  const tint = color ? readable(color, c) : c.muted
  return (
    <View style={[s.badge, { backgroundColor: color && tint.startsWith('#') ? alpha(tint, c.dark ? 0.2 : 0.1) : c.surface2 }]}>
      {dot && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tint }} />}
      <Text style={{ fontFamily: FONT.semi, fontSize: 13, lineHeight: 18 }} color={color ? tint : c.textMid}>{label}</Text>
    </View>
  )
}

export function Empty({ icon = 'folder', title, note, action, onAction }) {
  const s = useStyles()
  const c = useColors()
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}><Icon name={icon} size={31} color={c.goldText} /></View>
      <Text variant="heading" center>{title}</Text>
      {!!note && <Text center color={c.muted}>{note}</Text>}
      {!!action && <Button title={action} kind="gold" onPress={onAction} style={{ marginTop: 6 }} />}
    </View>
  )
}

export function Skeleton({ height = 92, count = 1 }) {
  const s = useStyles()
  const o = useSharedValue(0.5)
  useEffect(() => { o.value = withRepeat(withTiming(1, { duration: 750, easing: Easing.inOut(Easing.quad) }), -1, true) }, [o])
  const pulse = useAnimatedStyle(() => ({ opacity: o.value }))
  return (
    <View style={{ gap: 12 }} accessibilityLabel="Loading">
      {Array.from({ length: count }, (_, i) => <Animated.View key={i} style={[s.skeleton, { height }, pulse]} />)}
    </View>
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
      <Icon name={icon || name} size={19} color={fg} />
      <View style={{ flex: 1, gap: 6 }}>
        {typeof children === 'string' ? <Text color={c.text} style={{ fontSize: 14.5 }}>{children}</Text> : children}
        {!!action && <Button small kind="outline" title={action} onPress={onAction} style={{ alignSelf: 'flex-start' }} />}
      </View>
    </View>
  )
}

export const Divider = () => <View style={useStyles().divider} />

export function IconLine({ icon, children, onPress, label }) {
  const s = useStyles()
  const c = useColors()
  const body = <Text style={{ flex: 1, fontSize: 15 }} color={onPress ? c.onhold : c.textMid}>{children}</Text>
  const row = <><View style={s.lineIcon}><Icon name={icon} size={17} color={c.muted} /></View>{body}</>
  if (!onPress) return <View style={s.line}>{row}</View>
  return <Press scale={0.99} hitSlop={5} role="link" label={label} onPress={onPress} style={s.line}>{row}</Press>
}
export const Row = ({ children, style, wrap, gap }) => <View style={[useStyles().row, wrap && { flexWrap: 'wrap' }, gap != null && { gap }, style]}>{children}</View>

export function Columns({ children, columns }) {
  const s = useStyles()
  const layout = useLayout()
  const n = columns || layout.columns
  const items = Children.toArray(children)
  if (n === 1) return <View style={{ gap: 12 }}>{items}</View>
  const rows = Array.from({ length: Math.ceil(items.length / n) }, (_, r) => items.slice(r * n, r * n + n))
  return (
    <CellContext.Provider value>
      <View style={{ gap: 12 }}>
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

export function Split({ left, right, ratio = 1 }) {
  const s = useStyles()
  const { wide } = useLayout()
  if (!wide) return <>{left}{right}</>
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
const STAT_GAP = 10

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

export function Stat({ label, value, tone, onPress }) {
  const c = useColors()
  const width = useContext(StatWidth)
  const tight = width > 0 && width < 150
  const pad = tight ? 11 : 14
  const size = width ? Math.max(14, Math.min(21, (width - pad * 2 - 2) / (String(value).length * 0.6))) : 21
  return (
    <Card onPress={onPress} style={[{ flexGrow: 1, gap: 2, padding: pad }, !width && { flex: 1, minWidth: 140 }]} label={`${label}, ${value}`}>
      <Text variant="small" numberOfLines={tight ? 2 : undefined} style={tight && { fontSize: 13, lineHeight: 17 }}>{label}</Text>
      <Text variant="title" color={tone || c.text} numberOfLines={1} style={{ fontSize: size }}>{value}</Text>
    </Card>
  )
}
