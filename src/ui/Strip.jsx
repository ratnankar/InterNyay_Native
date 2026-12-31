import { createContext, forwardRef, useContext, useRef, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { alpha, useColors } from './theme'

export const Backdrop = createContext(null)

const FADE = 34
const EDGE = { position: 'absolute', top: 0, bottom: 0, width: FADE }
const ACROSS = { start: { x: 0, y: 0 }, end: { x: 1, y: 0 } }

export default forwardRef(function Strip({ children, style, contentContainerStyle, over }, ref) {
  const c = useColors()
  const backdrop = useContext(Backdrop)
  const tint = over || backdrop || c.bg
  const size = useRef({ x: 0, width: 0, content: 0 })
  const [edge, setEdge] = useState({ start: false, end: false })
  function measure(change) {
    const { x, width, content } = Object.assign(size.current, change)
    const start = x > 2
    const end = width > 0 && content - width - x > 2
    setEdge(now => (now.start === start && now.end === end ? now : { start, end }))
  }
  return (
    <View style={style}>
      <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={contentContainerStyle} scrollEventThrottle={32}
        onScroll={e => measure({ x: e.nativeEvent.contentOffset.x })} onLayout={e => measure({ width: e.nativeEvent.layout.width })} onContentSizeChange={content => measure({ content })}>
        {children}
      </ScrollView>
      {edge.start && <LinearGradient pointerEvents="none" colors={[tint, alpha(tint, 0)]} {...ACROSS} style={[EDGE, { left: 0 }]} />}
      {edge.end && <LinearGradient pointerEvents="none" colors={[alpha(tint, 0), tint]} {...ACROSS} style={[EDGE, { right: 0 }]} />}
    </View>
  )
})
