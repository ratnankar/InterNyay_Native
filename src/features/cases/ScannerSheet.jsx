import { useEffect, useRef, useState } from 'react'
import { Linking, View } from 'react-native'
import { CameraView, scanFromURLAsync, useCameraPermissions } from 'expo-camera'
import { pickPhotos } from '../../platform/pick'
import { extractCnr } from '../../utils/cnrScan'
import { haptic } from '../../utils/haptics'
import { Button, IconButton, Loading, makeStyles, Notice, Row, Sheet, Text } from '../../ui'

const useStyles = makeStyles(() => ({
  view: { height: 340, borderRadius: 18, overflow: 'hidden', backgroundColor: '#0a1628', alignItems: 'center', justifyContent: 'center' },
  frame: { width: 220, height: 220, borderRadius: 24, borderWidth: 3, borderColor: '#C9A84C' },
  tools: { position: 'absolute', right: 12, bottom: 12, gap: 8 },
  tool: { backgroundColor: 'rgba(10, 22, 40, 0.72)' },
}))

export default function ScannerSheet({ onScan, onClose }) {
  const s = useStyles()
  const [permission, request] = useCameraPermissions()
  const [facing, setFacing] = useState('back')
  const [torch, setTorch] = useState(false)
  const [problem, setProblem] = useState('')
  const done = useRef(false)
  const lastBad = useRef('')
  useEffect(() => { if (permission && !permission.granted && permission.canAskAgain) request() }, [permission?.granted])

  function read(text) {
    if (done.current || text === lastBad.current) return
    const cnr = extractCnr(text)
    if (!cnr) {
      lastBad.current = text
      setProblem('This QR code does not hold a CNR number. Try the QR printed on the case order or case status.')
      return
    }
    done.current = true
    haptic('success')
    onScan(cnr)
  }
  async function picture() {
    setProblem('')
    try {
      const [photo] = await pickPhotos()
      if (!photo) return
      const [hit] = await scanFromURLAsync(photo.uri, ['qr'])
      if (hit) { lastBad.current = ''; read(hit.data) } else setProblem('No QR code was found in this picture. Use a sharper, closer picture.')
    } catch {
      setProblem('This picture could not be read.')
    }
  }
  return (
    <Sheet title="Scan case QR" onClose={onClose}>
      <View style={s.view}>
        {!permission ? <Loading text="Starting camera…" /> : !permission.granted ? <Text color="#fff" center style={{ padding: 24 }}>Allow the camera to scan, or choose a picture of the QR instead.</Text> : (
          <>
            <CameraView style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} facing={facing} enableTorch={torch} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={e => read(e.data)} />
            <View style={s.frame} pointerEvents="none" />
            <View style={s.tools}>
              <IconButton icon="bolt" label={torch ? 'Turn light off' : 'Turn light on'} color={torch ? '#e6cf83' : '#fff'} style={s.tool} onPress={() => setTorch(v => !v)} />
              <IconButton icon="refresh" label="Switch camera" color="#fff" style={s.tool} onPress={() => setFacing(f => (f === 'back' ? 'front' : 'back'))} />
            </View>
          </>
        )}
      </View>
      {problem ? <Notice tone="warn">{problem}</Notice> : <Text>Point the camera at the QR code that carries the case's CNR number. The case is then fetched from eCourts.</Text>}
      <Row>
        {permission && !permission.granted && !permission.canAskAgain && <Button fill title="Open settings" onPress={() => Linking.openSettings()} />}
        <Button fill icon="image" title="Choose picture" onPress={picture} />
      </Row>
    </Sheet>
  )
}
