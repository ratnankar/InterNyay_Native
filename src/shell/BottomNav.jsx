import { useEffect } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { LinearGradient } from 'expo-linear-gradient'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useApp } from '../context/AppContext'
import { navToPath } from '../routes/paths'
import { haptic } from '../utils/haptics'
import { alpha, Icon, makeStyles, Press, useColors, useLayout } from '../ui'
import { BAR_LEFT, BAR_RIGHT, itemOf } from './nav'
import { useShell } from './ShellContext'

const HEIGHT = 48
const PAD = 5
const BORDER = 1

function barSizes(width, slots, withChat) {
  const narrow = width < 350
  const side = narrow ? 8 : 12
  const gap = narrow ? 6 : 10
  const chat = withChat ? (narrow ? 48 : 56) : 0
  const room = Math.min(width, 440) - side * 2 - gap * (withChat ? 2 : 1) - (PAD + BORDER) * 4 - chat
  return { side, gap, chat, item: Math.max(34, Math.min(52, Math.floor(room / slots))) }
}

const useStyles = makeStyles(c => ({
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', backgroundColor: c.surface, borderRadius: 32, padding: PAD, borderWidth: BORDER, borderColor: c.line, shadowColor: '#0a1628', shadowOpacity: c.dark ? 0.4 : 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  item: { height: HEIGHT, alignItems: 'center', justifyContent: 'center' },
  circle: { position: 'absolute', top: PAD, backgroundColor: '#0a1628', borderWidth: c.dark ? 1 : 0, borderColor: '#36486b' },
  chat: { backgroundColor: '#0a1628', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.dark ? '#36486b' : '#1d3052', shadowColor: '#0a1628', shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
}))

function Pill({ items, active, onPress, width }) {
  const s = useStyles()
  const c = useColors()
  const round = Math.min(width, HEIGHT)
  const index = items.findIndex(i => i.id === active)
  const x = useSharedValue(Math.max(index, 0) * width)
  const shown = useSharedValue(index >= 0 ? 1 : 0)
  useEffect(() => {
    if (index >= 0) x.value = shown.value < 0.1 ? index * width : withSpring(index * width, { damping: 20, stiffness: 210 })
    shown.value = withTiming(index >= 0 ? 1 : 0, { duration: 160 })
  }, [index, width, x, shown])
  const circle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { scale: 0.7 + shown.value * 0.3 }], opacity: shown.value }))
  return (
    <View style={s.pill} accessibilityRole="tablist">
      <Animated.View style={[s.circle, { left: PAD + (width - round) / 2, top: PAD + (HEIGHT - round) / 2, width: round, height: round, borderRadius: round / 2 }, circle]} />
      {items.map((item, i) => (
        <Pressable key={item.id} style={[s.item, { width }]} hitSlop={{ top: 6, bottom: 6 }} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: i === index }} onPress={() => { haptic('snap'); onPress(item.id) }}>
          <Icon name={item.icon} size={23} color={i === index ? '#C9A84C' : c.muted} />
        </Pressable>
      ))}
    </View>
  )
}

export default function BottomNav() {
  const s = useStyles()
  const c = useColors()
  const insets = useSafeAreaInsets()
  const { width } = useLayout()
  const { activeNav } = useApp()
  const { can, setDrawer, setChat } = useShell()
  const left = BAR_LEFT.map(itemOf)
  const right = [...BAR_RIGHT.map(itemOf), { id: 'more', icon: 'more', label: 'More pages' }]
  const known = [...BAR_LEFT, ...BAR_RIGHT].includes(activeNav)
  const open = id => (id === 'more' ? setDrawer(true) : router.navigate(navToPath(id)))
  const bottom = Math.max(insets.bottom, 12)
  const withChat = !!can('chat_assistant')
  const size = barSizes(width, left.length + right.length, withChat)
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <LinearGradient pointerEvents="none" colors={[alpha(c.bg, 0), alpha(c.bg, 0.92)]} style={[s.fade, { height: bottom + 78 }]} />
      <View style={[s.wrap, { paddingBottom: bottom, paddingHorizontal: size.side, gap: size.gap }]} pointerEvents="box-none">
        <Pill items={left} active={activeNav} onPress={open} width={size.item} />
        {withChat && (
          <Press style={[s.chat, { width: size.chat, height: size.chat, borderRadius: size.chat / 2 }]} scale={0.93} feedback onPress={() => setChat(true)} label="Open the InterNyay assistant">
            <Icon name="chat" size={25} color="#C9A84C" />
          </Press>
        )}
        <Pill items={right} active={known ? activeNav : 'more'} onPress={open} width={size.item} />
      </View>
    </View>
  )
}
