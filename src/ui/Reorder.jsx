import { useState } from 'react'
import { View } from 'react-native'
import { Gesture, GestureDetector, ScrollView } from 'react-native-gesture-handler'
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { haptic } from '../utils/haptics'
import Icon from './Icon'
import { Sheet } from './overlay'
import Text from './Text'
import { makeStyles, radius, useColors } from './theme'

const ROW = 58

const useStyles = makeStyles(c => ({
  row: { position: 'absolute', left: 0, right: 0, height: ROW - 8, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 14, borderRadius: radius.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface },
  grip: { width: 52, height: ROW - 8, alignItems: 'center', justifyContent: 'center' },
}))

function shift(order, from, to) {
  'worklet'
  const next = [...order]
  const [id] = next.splice(from, 1)
  next.splice(to, 0, id)
  return next
}

function Item({ id, label, count, order, active, y, onDrop }) {
  const s = useStyles()
  const c = useColors()
  const start = useSharedValue(0)
  const pan = Gesture.Pan()
    .minDistance(0)
    .onStart(() => {
      start.value = order.value.indexOf(id) * ROW
      y.value = start.value
      active.value = id
      runOnJS(haptic)('snap')
    })
    .onUpdate(e => {
      y.value = Math.max(0, Math.min((count - 1) * ROW, start.value + e.translationY))
      const from = order.value.indexOf(id)
      const to = Math.round(y.value / ROW)
      if (from !== to) order.value = shift(order.value, from, to)
    })
    .onFinalize(() => {
      if (active.value !== id) return
      active.value = null
      if (order.value.indexOf(id) !== Math.round(start.value / ROW)) runOnJS(onDrop)(order.value, id)
    })
  const place = useAnimatedStyle(() => {
    const held = active.value === id
    return { top: held ? y.value : withTiming(order.value.indexOf(id) * ROW, { duration: 160 }), zIndex: held ? 2 : 0, elevation: held ? 6 : 0, transform: [{ scale: withTiming(held ? 1.02 : 1, { duration: 120 }) }] }
  })
  function step(by) {
    const from = order.value.indexOf(id)
    const to = Math.max(0, Math.min(count - 1, from + by))
    if (from === to) return
    const next = shift(order.value, from, to)
    order.value = next
    onDrop(next, id)
  }
  return (
    <Animated.View style={[s.row, place]} accessible accessibilityLabel={label} accessibilityHint="Swipe up or down to move" accessibilityRole="adjustable"
      accessibilityActions={[{ name: 'increment', label: 'Move up' }, { name: 'decrement', label: 'Move down' }]} onAccessibilityAction={e => step(e.nativeEvent.actionName === 'increment' ? -1 : 1)}>
      <Text variant="strong" numberOfLines={1} style={{ flex: 1 }}>{label}</Text>
      <GestureDetector gesture={pan}><View style={s.grip}><Icon name="menu" color={c.muted} /></View></GestureDetector>
    </Animated.View>
  )
}

export default function Reorder({ title, items, onMove, onClose }) {
  const [rows] = useState(items)
  const order = useSharedValue(items.map(i => i.id))
  const active = useSharedValue(null)
  const y = useSharedValue(0)
  return (
    <Sheet title={title} subtitle="Hold the handle and drag. The order is saved as you drop." tall={rows.length > 7} scroll={false} onClose={onClose}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 18 }}>
        <View style={{ height: rows.length * ROW }}>
          {rows.map(r => <Item key={r.id} id={r.id} label={r.label} count={rows.length} order={order} active={active} y={y} onDrop={onMove} />)}
        </View>
      </ScrollView>
    </Sheet>
  )
}
