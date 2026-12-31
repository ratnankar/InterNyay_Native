import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import Animated, { FadeIn, FadeOut, runOnJS, SlideInDown, SlideOutDown, useAnimatedStyle, useSharedValue, withSpring, ZoomIn } from 'react-native-reanimated'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Button, { IconButton } from './Button'
import Icon from './Icon'
import Text from './Text'
import { makeStyles, useColors, useLayout } from './theme'

const OverlayContext = createContext(null)

export function OverlayProvider({ children }) {
  const [layers, setLayers] = useState([])
  const show = useCallback((id, node) => setLayers(list => (list.some(l => l.id === id) ? list.map(l => (l.id === id ? { id, node } : l)) : [...list, { id, node }])), [])
  const hide = useCallback(id => setLayers(list => list.filter(l => l.id !== id)), [])
  const actions = useMemo(() => ({ show, hide }), [show, hide])
  return (
    <OverlayContext.Provider value={actions}>
      {children}
      {layers.map(l => <View key={l.id} style={StyleSheet.absoluteFill} pointerEvents="box-none">{l.node}</View>)}
    </OverlayContext.Provider>
  )
}

export function Portal({ children }) {
  const id = useId()
  const { show, hide } = useContext(OverlayContext)
  useLayoutEffect(() => { show(id, children) }, [children, id, show])
  useEffect(() => () => hide(id), [id, hide])
  return null
}

function useBack(onBack) {
  const latest = useRef(onBack)
  latest.current = onBack
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { latest.current?.(); return true })
    return () => sub.remove()
  }, [])
}

const useStyles = makeStyles(c => ({
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: c.scrim },
  bottom: { flex: 1, justifyContent: 'flex-end' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 22 },
  sheet: { backgroundColor: c.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden', width: '100%', flexShrink: 1 },
  sheetWide: { alignSelf: 'center', maxWidth: 680, borderRadius: 24, marginBottom: 24 },
  handleArea: { paddingTop: 9, paddingBottom: 4, alignItems: 'center' },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: c.input },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingLeft: 18, paddingRight: 8, paddingBottom: 10 },
  headerText: { flex: 1, paddingTop: 7, gap: 2 },
  body: { paddingHorizontal: 18, paddingTop: 4, gap: 14 },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 18, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.bg },
  dialog: { backgroundColor: c.surface, borderRadius: 22, padding: 22, gap: 12, width: '100%', maxWidth: 420 },
  dialogIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
}))

function UnsavedDialog({ onKeep, onDiscard, onSave }) {
  return (
    <Dialog title="Save your changes?" message="You have details that are not saved yet. Save them, discard them, or cancel to keep editing." onClose={onKeep}>
      <Button title="Save" kind="gold" onPress={onSave} />
      <Button title="Discard" kind="danger" onPress={onDiscard} />
      <Button title="Cancel" kind="ghost" onPress={onKeep} />
    </Dialog>
  )
}

function SheetBody({ title, subtitle, onClose, onSave, dirty, headerRight, footer, children, tall, scroll = true, scrollRef }) {
  const s = useStyles()
  const insets = useSafeAreaInsets()
  const { height, wide } = useLayout()
  const y = useSharedValue(0)
  const [asking, setAsking] = useState(false)
  const request = () => { if (dirty) setAsking(true); else onClose() }
  useBack(request)

  const pan = Gesture.Pan()
    .activeOffsetY(8)
    .onUpdate(e => { y.value = Math.max(0, e.translationY) })
    .onEnd(e => {
      if (e.translationY > 120 || e.velocityY > 900) runOnJS(request)()
      y.value = withSpring(0, { damping: 24, stiffness: 260 })
    })
  const moved = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }))
  const pad = Math.max(insets.bottom, 14)

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(140)} style={s.scrim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={request} accessibilityLabel="Close" />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" style={s.bottom} pointerEvents="box-none">
        <Animated.View
          entering={SlideInDown.duration(280)}
          exiting={SlideOutDown.duration(200)}
          style={[s.sheet, wide && s.sheetWide, { maxHeight: height - insets.top - 20 }, tall && { height: height - insets.top - 20 }, moved]}
          accessibilityViewIsModal
        >
          <GestureDetector gesture={pan}>
            <View>
              <View style={s.handleArea}><View style={s.handle} /></View>
              <View style={s.header}>
                <View style={s.headerText}>
                  <Text variant="title" accessibilityRole="header">{title}</Text>
                  {!!subtitle && <Text variant="small">{subtitle}</Text>}
                </View>
                {headerRight}
                <IconButton icon="close" label="Close" onPress={request} />
              </View>
            </View>
          </GestureDetector>
          {scroll
            ? <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={[s.body, { paddingBottom: footer ? 18 : pad + 8 }]}>{children}</ScrollView>
            : <View style={{ flexShrink: 1, flexGrow: tall ? 1 : 0, paddingBottom: footer ? 0 : pad }}>{children}</View>}
          {footer && <View style={[s.footer, { paddingBottom: pad }]}>{footer}</View>}
        </Animated.View>
      </KeyboardAvoidingView>
      {asking && (
        <UnsavedDialog
          onKeep={() => setAsking(false)}
          onDiscard={() => { setAsking(false); onClose() }}
          onSave={async () => { setAsking(false); await (onSave || onClose)() }}
        />
      )}
    </View>
  )
}

export const Sheet = props => <Portal><SheetBody {...props} /></Portal>

function DialogBody({ title, message, icon, danger, onClose, children }) {
  const s = useStyles()
  const c = useColors()
  useBack(onClose)
  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(120)} style={s.scrim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" style={s.center} pointerEvents="box-none">
        <Animated.View entering={ZoomIn.duration(170)} exiting={FadeOut.duration(120)} style={s.dialog} accessibilityViewIsModal>
          {icon && <View style={[s.dialogIcon, { backgroundColor: danger ? c.criticalTint : c.goldTint }]}><Icon name={icon} size={23} color={danger ? c.critical : c.goldText} /></View>}
          {!!title && <Text variant="title">{title}</Text>}
          {!!message && <Text>{message}</Text>}
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  )
}

export const Dialog = props => <Portal><DialogBody {...props} /></Portal>
