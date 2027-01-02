import { useEffect } from 'react'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useLayout } from '../ui'
import { saveArrowOffset, useArrowOffset } from './arrowOffset'

const KEEP_CLEAR = 150

export default function DraggableArrow({ style, children }) {
  const { height } = useLayout()
  const insets = useSafeAreaInsets()
  const limit = Math.max(0, height - insets.top - insets.bottom - KEEP_CLEAR)
  const saved = Math.min(useArrowOffset(), limit)
  const y = useSharedValue(saved)
  const from = useSharedValue(saved)

  useEffect(() => { y.value = saved }, [saved])

  const drag = Gesture.Pan().activeOffsetY([-6, 6])
    .onStart(() => { from.value = y.value })
    .onUpdate(e => { y.value = Math.min(limit, Math.max(0, from.value + e.translationY)) })
    .onEnd(() => { runOnJS(saveArrowOffset)(y.value) })
  const moved = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }))

  return (
    <GestureDetector gesture={drag}>
      <Animated.View style={[style, moved]}>{children}</Animated.View>
    </GestureDetector>
  )
}
