import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { readBase64 } from '../platform/files'
import { useColors } from './theme'

const source = require('../../assets/pdf-viewer.html')

const PdfView = forwardRef(function PdfView({ uri, forms = false, dateFormats, onPages, onPage, onError }, ref) {
  const c = useColors()
  const frame = useRef(null)
  const saves = useRef(new Map())
  const [loaded, setLoaded] = useState(false)
  const call = (...args) => frame.current?.contentWindow.postMessage({ internyayCall: args }, '*')

  useEffect(() => {
    const onMessage = e => {
      if (!e.data?.internyayPdf || e.source !== frame.current?.contentWindow) return
      const m = JSON.parse(e.data.internyayPdf)
      if (m.type === 'loaded') setLoaded(true)
      else if (m.type === 'ready') onPages?.(m.pages)
      else if (m.type === 'page') onPage?.(m.page)
      else if (m.type === 'error') onError?.(new Error(m.message))
      else if (m.type === 'saved') { saves.current.get(m.id)?.(m.data); saves.current.delete(m.id) }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  useEffect(() => {
    if (!loaded || !uri) return
    readBase64(uri).then(data => { call('reset'); call('chunk', data); call('open', { forms, dateFormats, dark: c.dark }) }).catch(e => onError?.(e))
  }, [loaded, uri, forms])

  useImperativeHandle(ref, () => ({ save: () => new Promise(resolve => { const id = String(Date.now()); saves.current.set(id, resolve); call('save', id) }) }), [])
  const src = typeof source === 'string' ? source : source.uri || source.default
  return <iframe ref={frame} src={src} title="PDF" style={{ border: 0, flex: 1, width: '100%', height: '100%' }} />
})

export default PdfView
