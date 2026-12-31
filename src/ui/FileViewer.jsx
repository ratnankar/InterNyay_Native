import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Image } from 'expo-image'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useApp } from '../context/AppContext'
import { downloadFile, fileInfo, shareFile } from '../platform/files'
import { printFile } from '../platform/print'
import Button from './Button'
import { Sheet } from './overlay'
import PdfView from './PdfView'
import Text from './Text'
import { Empty } from './layout'
import { makeStyles } from './theme'

const useStyles = makeStyles(c => ({
  stage: { flex: 1, minHeight: 240, backgroundColor: c.surface2, overflow: 'hidden' },
  count: { position: 'absolute', bottom: 12, alignSelf: 'center', backgroundColor: 'rgba(10, 22, 40, 0.78)', borderRadius: 20, paddingHorizontal: 13, paddingVertical: 5 },
}))

export function ZoomImage({ uri, label }) {
  const scale = useSharedValue(1)
  const saved = useSharedValue(1)
  const x = useSharedValue(0)
  const y = useSharedValue(0)
  const sx = useSharedValue(0)
  const sy = useSharedValue(0)
  const reset = () => {
    'worklet'
    scale.value = withTiming(1); saved.value = 1
    x.value = withTiming(0); y.value = withTiming(0); sx.value = 0; sy.value = 0
  }
  const pinch = Gesture.Pinch()
    .onUpdate(e => { scale.value = Math.max(0.8, Math.min(6, saved.value * e.scale)) })
    .onEnd(() => { if (scale.value < 1.05) reset(); else saved.value = scale.value })
  const pan = Gesture.Pan().averageTouches(true)
    .onUpdate(e => { if (saved.value > 1) { x.value = sx.value + e.translationX; y.value = sy.value + e.translationY } })
    .onEnd(() => { sx.value = x.value; sy.value = y.value })
  const double = Gesture.Tap().numberOfTaps(2).onEnd(() => { if (saved.value > 1) reset(); else { scale.value = withTiming(2.5); saved.value = 2.5 } })
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }] }))
  return (
    <GestureDetector gesture={Gesture.Race(double, Gesture.Simultaneous(pinch, pan))}>
      <Animated.View style={[StyleSheet.absoluteFill, style]}>
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="contain" accessibilityLabel={label} />
      </Animated.View>
    </GestureDetector>
  )
}

export default function FileViewer({ viewer, onClose }) {
  const s = useStyles()
  const { addToast } = useApp()
  const [pages, setPages] = useState(0)
  const [page, setPage] = useState(1)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState('')
  const { type, name } = fileInfo(viewer.url)
  const image = type.startsWith('image/')
  const pdf = type === 'application/pdf'

  async function run(key, work, problem) {
    setBusy(key)
    try { await work() } catch { addToast(problem, 'error') } finally { setBusy('') }
  }

  return (
    <Sheet title={viewer.title || 'Document'} onClose={onClose} tall scroll={false}
      footer={(
        <>
          {!!(pdf || image) && <Button fill small icon="print" title="Print" busy={busy === 'print'} onPress={() => run('print', () => printFile(viewer.url), 'Could not print this file')} />}
          <Button fill small icon="download" title="Download" busy={busy === 'save'} onPress={() => run('save', async () => { if (await downloadFile(viewer.url, viewer.fileName || name)) addToast('File saved') }, 'Could not save this file')} />
          <Button fill small icon="share" title="Share" busy={busy === 'share'} onPress={() => run('share', () => shareFile(viewer.url), 'Could not share this file')} />
        </>
      )}>
      <View style={s.stage}>
        {image ? <ZoomImage uri={viewer.url} label={viewer.title} />
          : pdf && !failed ? <PdfView uri={viewer.url} onPages={setPages} onPage={setPage} onError={() => setFailed(true)} />
            : <Empty icon="file" title="No preview for this file" note="Download or share it to open it in another app." />}
        {pdf && !failed && pages > 1 && <View style={s.count} pointerEvents="none"><Text variant="smallStrong" color="#fff">{page} of {pages}</Text></View>}
      </View>
    </Sheet>
  )
}
