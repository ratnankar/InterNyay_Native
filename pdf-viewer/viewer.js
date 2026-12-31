import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import * as worker from 'pdfjs-dist/legacy/build/pdf.worker.mjs'

globalThis.pdfjsWorker = worker

const MAX_PIXELS = 4_000_000
const AUTO_FIELD_FONT = 10
const root = document.getElementById('pages')
const message = document.getElementById('message')
const send = (type, data = {}) => {
  const text = JSON.stringify({ type, ...data })
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(text)
  else window.parent.postMessage({ internyayPdf: text }, '*')
}

const linkService = {
  externalLinkEnabled: true,
  eventBus: { dispatch() {}, on() {}, off() {} },
  page: 1,
  rotation: 0,
  addLinkAttributes(link, url) {
    link.href = url
    link.onclick = e => { e.preventDefault(); send('link', { url }) }
  },
  getDestinationHash: () => '#',
  getAnchorUrl: () => '#',
  goToDestination() {},
  goToPage() {},
  executeNamedAction() {},
  executeSetOCGState() {},
  isPageVisible: () => true,
  isPageCached: () => true,
}

let chunks = []
let pdf = null
let forms = false
let dateFormats = {}
let typing = false
let views = []

const bytesOf = base64 => {
  const raw = atob(base64)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i)
  return out
}

const base64Of = bytes => {
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

function applyDateFormat(digits, format) {
  let out = ''
  let used = 0
  for (const ch of format) {
    if (used >= digits.length) break
    if (/[a-z]/i.test(ch)) out += digits[used++]
    else out += ch
  }
  return out
}

function evenOutFieldSizes(layer, annotations) {
  for (const a of annotations) {
    if (a.fieldType !== 'Tx' || !a.defaultAppearanceData) continue
    const el = layer.querySelector(`[data-annotation-id="${CSS.escape(String(a.id))}"] :is(input, textarea)`)
    if (el) el.style.fontSize = `calc(${a.defaultAppearanceData.fontSize || AUTO_FIELD_FONT}px * var(--total-scale-factor))`
  }
}

async function drawForm(view, page, viewport, scale) {
  const annotations = await page.getAnnotations({ intent: 'display' })
  view.layer.replaceChildren()
  view.layer.style.setProperty('--scale-factor', String(scale))
  view.layer.style.setProperty('--total-scale-factor', String(scale))
  const layer = new pdfjs.AnnotationLayer({
    div: view.layer, page, viewport: viewport.clone({ dontFlip: true }),
    accessibilityManager: null, annotationCanvasMap: null, annotationEditorUIManager: null, structTreeLayer: null,
  })
  await layer.render({
    annotations, imageResourcesPath: '', renderForms: forms, linkService, downloadManager: null,
    annotationStorage: pdf.annotationStorage, enableScripting: false, hasJSActions: false, fieldObjects: null,
  })
  if (forms) evenOutFieldSizes(view.layer, annotations)
}

async function draw(view) {
  if (view.state) return
  view.state = 'drawing'
  try {
    const page = await pdf.getPage(view.number)
    const base = page.getViewport({ scale: 1 })
    const width = view.box.clientWidth
    const scale = width / base.width
    const viewport = page.getViewport({ scale })
    view.box.style.height = `${Math.floor(viewport.height)}px`
    const density = Math.max(1, Math.min(2.5, (window.devicePixelRatio || 1) * 1.3, Math.sqrt(MAX_PIXELS / (width * viewport.height))))
    const sharp = page.getViewport({ scale: scale * density })
    view.canvas.width = Math.floor(sharp.width)
    view.canvas.height = Math.floor(sharp.height)
    view.task = page.render({
      canvasContext: view.canvas.getContext('2d'), viewport: sharp,
      annotationMode: forms ? pdfjs.AnnotationMode.ENABLE_FORMS : pdfjs.AnnotationMode.ENABLE,
    })
    await view.task.promise
    await drawForm(view, page, viewport, scale)
    view.state = 'drawn'
  } catch (e) {
    view.state = ''
    if (e?.name !== 'RenderingCancelledException') send('pageError', { page: view.number, message: String(e?.message || e) })
  }
}

function clear(view) {
  if (forms || view.state !== 'drawn') return
  view.canvas.width = 0
  view.canvas.height = 0
  view.layer.replaceChildren()
  view.state = ''
}

const near = new IntersectionObserver(entries => entries.forEach(e => {
  const view = views[Number(e.target.dataset.page) - 1]
  if (e.isIntersecting) draw(view)
  else clear(view)
}), { rootMargin: '900px 0px' })

const current = new IntersectionObserver(entries => entries.forEach(e => {
  if (e.isIntersecting) send('page', { page: Number(e.target.dataset.page) })
}), { rootMargin: '-45% 0px -45% 0px' })

async function build() {
  const first = (await pdf.getPage(1)).getViewport({ scale: 1 })
  const ratio = first.height / first.width
  root.replaceChildren()
  views = Array.from({ length: pdf.numPages }, (_, i) => {
    const box = document.createElement('div')
    box.className = 'page'
    box.dataset.page = String(i + 1)
    const canvas = document.createElement('canvas')
    const layer = document.createElement('div')
    layer.className = 'annotationLayer'
    box.append(canvas, layer)
    root.append(box)
    box.style.height = `${Math.floor(box.clientWidth * ratio)}px`
    return { number: i + 1, box, canvas, layer, state: '' }
  })
  views.forEach(v => { near.observe(v.box); current.observe(v.box) })
}

let lastWidth = 0
window.addEventListener('resize', () => {
  if (!pdf || root.clientWidth === lastWidth) return
  lastWidth = root.clientWidth
  views.forEach(v => { v.state = ''; draw(v) })
})

root.addEventListener('input', e => {
  const t = e.target
  if (typing || !(t instanceof HTMLInputElement)) return
  const format = dateFormats[t.name]
  if (!format) return
  const next = applyDateFormat(t.value.replace(/\D/g, ''), format)
  if (next === t.value) return
  t.value = next
  typing = true
  t.dispatchEvent(new Event('input', { bubbles: true }))
  typing = false
})

window.internyay = {
  reset() { chunks = [] },
  chunk(text) { chunks.push(text) },
  async open(options) {
    try {
      message.hidden = false
      message.textContent = 'Loading PDF…'
      forms = !!options.forms
      dateFormats = options.dateFormats || {}
      document.documentElement.dataset.dark = options.dark ? 'true' : 'false'
      const data = bytesOf(chunks.join(''))
      chunks = []
      near.disconnect()
      current.disconnect()
      if (pdf) await pdf.destroy()
      pdf = await pdfjs.getDocument({ data, isEvalSupported: false, enableXfa: false }).promise
      lastWidth = root.clientWidth
      await build()
      message.hidden = true
      window.scrollTo(0, 0)
      send('ready', { pages: pdf.numPages })
    } catch (e) {
      message.textContent = 'This PDF could not be shown.'
      send('error', { message: String(e?.message || e) })
    }
  },
  async save(id) {
    try {
      document.activeElement?.blur?.()
      send('saved', { id, data: base64Of(await pdf.saveDocument()) })
    } catch (e) {
      send('saved', { id, error: String(e?.message || e) })
    }
  },
}
window.addEventListener('message', e => {
  const call = e.data?.internyayCall
  if (call) window.internyay[call[0]](...call.slice(1))
})
send('loaded')
