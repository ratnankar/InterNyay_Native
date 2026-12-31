import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { WebView } from 'react-native-webview'
import { fileInfo, readBase64 } from './files'
import { REGION_SCRIPT } from './regionScript'

const HTML = `<!doctype html><html><body><script>${REGION_SCRIPT}
var page = null, buffer = ''
var send = function (m) { window.ReactNativeWebView.postMessage(JSON.stringify(m)) }
window.finder = {
  part: function (t) { buffer += t },
  open: function (type) { var src = 'data:' + type + ';base64,' + buffer; buffer = ''; page = null; load(src).then(function (p) { page = p }).catch(function () {}) },
  find: function (id, x, y) { send({ id: id, box: page ? region(page, x, y) : null }) }
}
send({ ready: true })
</script></body></html>`
const CHUNK = 300_000

const styles = StyleSheet.create({ hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 } })

export default forwardRef(function RegionFinder({ uri }, ref) {
  const web = useRef(null)
  const waiting = useRef(new Map())
  const next = useRef(1)
  const [ready, setReady] = useState(false)
  const run = code => web.current?.injectJavaScript(`${code};true;`)
  useEffect(() => {
    if (!ready || !uri) return undefined
    let live = true
    readBase64(uri).then(data => {
      if (!live) return
      for (let i = 0; i < data.length; i += CHUNK) run(`finder.part("${data.slice(i, i + CHUNK)}")`)
      run(`finder.open("${fileInfo(uri).type.startsWith('image/') ? fileInfo(uri).type : 'image/png'}")`)
    }).catch(() => {})
    return () => { live = false }
  }, [ready, uri])
  useImperativeHandle(ref, () => ({
    find: (x, y) => new Promise(resolve => {
      if (!ready) { resolve(null); return }
      const id = next.current++
      const timer = setTimeout(() => { waiting.current.delete(id); resolve(null) }, 1500)
      waiting.current.set(id, box => { clearTimeout(timer); resolve(box) })
      run(`finder.find(${id},${x},${y})`)
    }),
  }), [ready])
  function onMessage(e) {
    const message = JSON.parse(e.nativeEvent.data)
    if (message.ready) { setReady(true); return }
    waiting.current.get(message.id)?.(message.box)
    waiting.current.delete(message.id)
  }
  return <View style={styles.hidden} pointerEvents="none"><WebView ref={web} originWhitelist={['*']} source={{ html: HTML }} onMessage={onMessage} /></View>
})
