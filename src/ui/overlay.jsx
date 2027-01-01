import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import Animated, { FadeIn, FadeOut, runOnJS, SlideInDown, SlideOutDown, useAnimatedStyle, useSharedValue, withSpring, ZoomIn } from 'react-native-reanimated'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Button, { IconButton } from './Button'
import Icon from './Icon'
import { Backdrop } from './Strip'
import Text from './Text'
import { makeStyles, useColors, useLayout } from './theme'

export const FILL = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }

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
  scrim: { ...FILL, backgroundColor: c.scrim },
  bottom: { flex: 1, justifyContent: 'flex-end' },
  window: { flex: 1, backgroundColor: c.surfaceAlt, overflow: 'hidden', borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  windowWide: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', alignSelf: 'flex-end', width: 420, marginTop: 'auto', marginRight: 22, marginBottom: 22, borderRadius: 20, borderWidth: 1, borderColor: c.line },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 22 },
  sheet: { backgroundColor: c.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, overflow: 'hidden', width: '100%', flexShrink: 1 },
  sheetWide: { alignSelf: 'center', maxWidth: 680, borderRadius: 24, marginBottom: 24 },
  handleArea: { paddingTop: 7, paddingBottom: 2, alignItems: 'center' },
  handle: { width: 34, height: 4, borderRadius: 2, backgroundColor: c.input },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingLeft: 16, paddingRight: 8, paddingBottom: 8 },
  headerText: { flex: 1, paddingTop: 5, gap: 2 },
  body: { paddingHorizontal: 16, paddingTop: 4, gap: 11 },
  footer: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.surface },
  dialog: { backgroundColor: c.surface, borderRadius: 18, overflow: 'hidden', width: '100%', maxWidth: 420, flexShrink: 1 },
  dialogScroll: { flexGrow: 0 },
  dialogBody: { padding: 18, gap: 10 },
  dialogFooter: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingVertical: 12, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.surfaceAlt },
  dialogIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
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
  const c = useColors()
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
            ? <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={[s.body, { paddingBottom: footer ? 18 : pad + 8 }]}><Backdrop.Provider value={c.surface}>{children}</Backdrop.Provider></ScrollView>
            : <View style={{ flexShrink: 1, flexGrow: tall ? 1 : 0, paddingBottom: footer ? 0 : pad }}><Backdrop.Provider value={c.surface}>{children}</Backdrop.Provider></View>}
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

function DialogBody({ title, message, icon, danger, onClose, header, footer, persistent, children }) {
  const s = useStyles()
  const c = useColors()
  const insets = useSafeAreaInsets()
  useBack(onClose)
  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(120)} style={s.scrim}>
        {!persistent && <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />}
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }} pointerEvents="box-none">
        <View style={[s.center, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]} pointerEvents="box-none">
          <Animated.View entering={ZoomIn.duration(170)} exiting={FadeOut.duration(120)} style={s.dialog} accessibilityViewIsModal>
            {header}
            <ScrollView style={s.dialogScroll} keyboardShouldPersistTaps="handled" contentContainerStyle={s.dialogBody}>
              {icon && <View style={[s.dialogIcon, { backgroundColor: danger ? c.criticalTint : c.goldTint }]}><Icon name={icon} size={19} color={danger ? c.critical : c.goldText} /></View>}
              {!!title && <Text variant="title">{title}</Text>}
              {!!message && <Text>{message}</Text>}
              <Backdrop.Provider value={c.surface}>{children}</Backdrop.Provider>
            </ScrollView>
            {footer && <View style={s.dialogFooter}>{footer}</View>}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </View>
  )
}

export const Dialog = props => <Portal><DialogBody {...props} /></Portal>

function WindowBody({ header, onBack, onClose, children }) {
  const s = useStyles()
  const insets = useSafeAreaInsets()
  const { height, wide } = useLayout()
  const y = useSharedValue(0)
  useBack(onBack || onClose)
  const pan = Gesture.Pan()
    .activeOffsetY(8)
    .onUpdate(e => { y.value = Math.max(0, e.translationY) })
    .onEnd(e => {
      if (e.translationY > 120 || e.velocityY > 900) runOnJS(onClose)()
      else y.value = withSpring(0, { damping: 24, stiffness: 260 })
    })
  const moved = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }))
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {!wide && (
        <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(140)} style={s.scrim}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        </Animated.View>
      )}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }} pointerEvents="box-none">
        <Animated.View entering={SlideInDown.duration(260)} exiting={SlideOutDown.duration(180)} accessibilityViewIsModal
          style={[s.window, wide ? [s.windowWide, { height: Math.min(660, height - 44) }] : { marginTop: insets.top + 22 }, moved]}>
          <GestureDetector gesture={pan}><View>{header}</View></GestureDetector>
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  )
}

export const FloatingWindow = props => <Portal><WindowBody {...props} /></Portal>
