import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native'
import { Asset } from 'expo-asset'
import { WebView } from 'react-native-webview'
import { readBase64, readText } from '../platform/files'
import { useColors } from './theme'

const CHUNK = 400_000
let page

const loadPage = () => {
  page ||= Asset.fromModule(require('../../assets/pdf-viewer.html')).downloadAsync().then(a => readText(a.localUri || a.uri)).catch(e => { page = null; throw e })
  return page
}

const PdfView = forwardRef(function PdfView({ uri, forms = false, dateFormats, onPages, onPage, onError }, ref) {
  const c = useColors()
  const web = useRef(null)
  const saves = useRef(new Map())
  const [html, setHtml] = useState('')
  const [loaded, setLoaded] = useState(false)
  const call = (name, ...args) => web.current?.injectJavaScript(`window.internyay.${name}(${args.map(a => JSON.stringify(a)).join(',')});true;`)

  useEffect(() => { loadPage().then(setHtml).catch(e => onError?.(e)) }, [])

  useEffect(() => {
    if (!loaded || !uri) return undefined
    let alive = true
    readBase64(uri).then(data => {
      if (!alive) return
      call('reset')
      for (let i = 0; i < data.length; i += CHUNK) call('chunk', data.slice(i, i + CHUNK))
      call('open', { forms, dateFormats, dark: c.dark })
    }).catch(e => { if (alive) onError?.(e) })
    return () => { alive = false }
  }, [loaded, uri, forms])

  useImperativeHandle(ref, () => ({
    save: () => new Promise((resolve, reject) => {
      const id = String(Date.now())
      saves.current.set(id, { resolve, reject })
      call('save', id)
    }),
  }), [])

  function onMessage(e) {
    const m = JSON.parse(e.nativeEvent.data)
    if (m.type === 'loaded') setLoaded(true)
    else if (m.type === 'ready') onPages?.(m.pages)
    else if (m.type === 'page') onPage?.(m.page)
    else if (m.type === 'error') onError?.(new Error(m.message))
    else if (m.type === 'link') Linking.openURL(m.url).catch(() => {})
    else if (m.type === 'saved') {
      const waiting = saves.current.get(m.id)
      saves.current.delete(m.id)
      if (m.error) waiting?.reject(new Error(m.error))
      else waiting?.resolve(m.data)
    }
  }

  if (!html) return <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator color={c.gold} /></View>
  return (
    <WebView ref={web} source={{ html, baseUrl: 'https://internyay.local/' }} originWhitelist={['*']} onMessage={onMessage} style={{ flex: 1, backgroundColor: c.bg }}
      setBuiltInZoomControls setDisplayZoomControls={false} hideKeyboardAccessoryView={false} keyboardDisplayRequiresUserAction={false} overScrollMode="never"
      onShouldStartLoadWithRequest={r => r.url === 'about:blank' || r.url.startsWith('https://internyay.local')} />
  )
})

export default PdfView
