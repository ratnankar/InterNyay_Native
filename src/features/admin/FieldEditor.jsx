import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { BackHandler, View } from 'react-native'
import { Image } from 'expo-image'
import { router, useLocalSearchParams } from 'expo-router'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useApp } from '../../context/AppContext'
import { releaseFile } from '../../platform/files'
import RegionFinder from '../../platform/RegionFinder'
import api from '../../services/api'
import { DetailBar } from '../../shell/TopBar'
import { confirmDialog } from '../../utils/confirmDialog'
import { getErrorMessage } from '../../utils/errorMessages'
import { haptic } from '../../utils/haptics'
import { refreshNow } from '../../utils/liveRefresh'
import { Button, Card, Check, IconButton, Input, Loading, makeStyles, Notice, Row, Segmented, Select, Sheet, Text } from '../../ui'

const pairs = list => list.map(([value, label]) => ({ value, label }))
const TYPES = pairs([['text', 'Text (one line)'], ['date', 'Date'], ['textarea', 'Text box (many lines)'], ['checkbox', 'Tick box']])
const TODAY = ['today', "Today's date"]
const FILL = pairs([['', 'None'], TODAY, ['case.caseNo', 'Case no.'], ['case.firNo', 'FIR no.'], ['case.firSection', 'FIR section (U/S)'], ['case.policeStation', 'Police station'], ['case.clientName', 'Client name'], ['case.title', 'Case title (A v/s B)'], ['case.court', 'Court'], ['case.district', 'District'], ['case.judgeName', 'Judge name'], ['case.opposingParty', 'Opponent name']])
const DATE_FILL = pairs([['', 'None'], TODAY, ['case.filingDate', 'Filing date'], ['case.nextHearing', 'Next hearing date'], ['case.chequeDate', 'Cheque date'], ['case.memoDate', 'Memo date'], ['case.noticeDate', 'Notice date']])
const FORMATS = [['dd/mm/yyyy', '05/03/2026'], ['dd-mm-yyyy', '05-03-2026'], ['dd.mm.yyyy', '05.03.2026'], ['dd MMM yyyy', '05 Mar 2026'], ['dd MMMM yyyy', '05 March 2026'], ['yyyy-mm-dd', '2026-03-05'], ['mm/dd/yyyy', '03/05/2026']].map(([value, label]) => ({ value, label, note: value }))
const FONTS = pairs([['helvetica', 'Helvetica (sans-serif)'], ['times', 'Times (serif)'], ['courier', 'Courier (typewriter)']])
const MIN_W = 0.012
const MIN_H = 0.006
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const pct = v => `${v * 100}%`
const frame = r => ({ left: pct(r.x), top: pct(r.y), width: pct(r.w), height: pct(r.h) })
const inside = (r, x, y, pad = 0) => x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad

let nextId = 1
const withId = s => ({ ...s, fontFamily: s.fontFamily || 'helvetica', italic: !!s.italic, autoFill: (s.autoFill || '').startsWith('client.') ? '' : s.autoFill || '', _id: nextId++ })
const newBox = (page, box, type) => withId({ page, x: box.x, y: box.y, w: box.w, h: box.h, label: '', type, align: type === 'checkbox' ? 'left' : 'center', fontSize: 10, bold: false, italic: false, fontFamily: 'helvetica', autoFill: '' })

const useStyles = makeStyles(c => ({
  page: { flex: 1, backgroundColor: c.bg },
  tools: { paddingHorizontal: 14, paddingVertical: 9, gap: 8, borderBottomWidth: 1, borderBottomColor: c.line, backgroundColor: c.surface },
  stage: { flex: 1, overflow: 'hidden', backgroundColor: c.surface2 },
  sheet: { position: 'absolute', left: 0, top: 0, backgroundColor: '#fff', transformOrigin: 'left top' },
  fill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  box: { position: 'absolute', borderWidth: 1, borderColor: '#2563eb', backgroundColor: 'rgba(37, 99, 235, 0.08)' },
  on: { borderColor: '#b8922f', borderWidth: 1.5, backgroundColor: 'rgba(212, 160, 23, 0.2)' },
  found: { position: 'absolute', borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(22, 163, 74, 0.8)', backgroundColor: 'rgba(22, 163, 74, 0.08)' },
  tag: { position: 'absolute', left: 0, top: 0, backgroundColor: '#2563eb', paddingHorizontal: 2 },
  grip: { position: 'absolute', right: -5, bottom: -5, width: 11, height: 11, borderRadius: 6, backgroundColor: '#b8922f', borderWidth: 1, borderColor: '#fff' },
  foot: { paddingHorizontal: 14, paddingTop: 10, gap: 9, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.surface },
}))

const Box = memo(function Box({ spec, number, active }) {
  const s = useStyles()
  return (
    <View style={[s.box, active && s.on, frame(spec)]}>
      <View style={[s.tag, active && { backgroundColor: '#b8922f' }]}><Text color="#fff" style={{ fontSize: 6, lineHeight: 8 }}>{number}</Text></View>
      {active && <View style={s.grip} />}
    </View>
  )
})

function FieldForm({ spec, number, onChange, onRemove, onClose }) {
  const date = spec.type === 'date'
  const fills = date ? DATE_FILL : FILL
  const known = fills.some(o => o.value === (spec.autoFill || ''))
  return (
    <Sheet title={`Field ${number}`} onClose={onClose} footer={<><Button fill kind="danger" icon="trash" title="Delete" onPress={onRemove} /><Button fill kind="gold" title="Done" onPress={onClose} /></>}>
      <Input label="Label (what it is)" value={spec.label} onChange={label => onChange({ label })} placeholder="e.g. Name of Applicant" />
      <Select label="Type" searchable={false} value={spec.type} options={TYPES} onChange={type => onChange({ type, ...(type === 'date' && !DATE_FILL.some(o => o.value === (spec.autoFill || '')) ? { autoFill: '' } : {}) })} />
      {date && <Select label="Date format" searchable={false} value={spec.dateFormat || 'dd/mm/yyyy'} options={FORMATS} onChange={dateFormat => onChange({ dateFormat })} />}
      {spec.type !== 'checkbox' && (
        <>
          <Segmented label="Text position" value={spec.align || 'left'} onChange={align => onChange({ align })} options={pairs([['left', 'Left'], ['center', 'Centre'], ['right', 'Right']])} />
          <Input label="Font size (pt)" keyboardType="decimal-pad" maxLength={4} value={spec.fontSize ?? 10} onChange={v => onChange({ fontSize: v.replace(/[^\d.]/g, '') })} hint="Enter 0 to fit the text to the box automatically." />
          <Select label="Font style" searchable={false} value={spec.fontFamily} options={FONTS} onChange={fontFamily => onChange({ fontFamily })} />
          <Row gap={20}><Check label="Bold" checked={!!spec.bold} onChange={bold => onChange({ bold })} /><Check label="Italic" checked={!!spec.italic} onChange={italic => onChange({ italic })} /></Row>
          <Select label="Auto-fill from case" searchable={false} value={known ? spec.autoFill || '' : 'other'} options={date ? fills : [...fills, { value: 'other', label: 'Other (type below)…' }]} onChange={v => onChange({ autoFill: v === 'other' ? 'case.' : v })} />
          {!date && !known && <Input label="Case detail" value={spec.autoFill} onChange={autoFill => onChange({ autoFill })} placeholder="case.propertyName" autoCapitalize="none" autoCorrect={false} />}
        </>
      )}
    </Sheet>
  )
}

export default function FieldEditor() {
  const s = useStyles()
  const insets = useSafeAreaInsets()
  const { id, name } = useLocalSearchParams()
  const { addToast } = useApp()
  const [pages, setPages] = useState([])
  const [images, setImages] = useState([])
  const [specs, setSpecs] = useState([])
  const [candidates, setCandidates] = useState([])
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState(null)
  const [draft, setDraft] = useState(null)
  const [drawAs, setDrawAs] = useState('text')
  const [open, setOpen] = useState('')
  const [busy, setBusy] = useState('load')
  const [error, setError] = useState('')
  const [dirty, setDirty] = useState(false)
  const [stage, setStage] = useState({ w: 0, h: 0 })
  const finder = useRef(null)
  const drag = useRef(null)
  const x = useSharedValue(0)
  const y = useSharedValue(0)
  const k = useSharedValue(1)

  useEffect(() => {
    let live = true
    const files = []
    async function start() {
      try {
        const [infos, list] = await Promise.all([api.legalForms.pages(id), api.legalForms.fieldSpecs(id, false)])
        if (!live) return
        setPages(infos)
        setSpecs(list.map(withId))
        for (let i = 0; i < infos.length && live; i++) {
          const file = await api.legalForms.pageImage(id, i)
          files.push(file)
          if (live) setImages([...files])
          if (i === 0) setBusy('')
        }
        const found = live ? await api.legalForms.fieldSpecs(id, true).catch(() => []) : []
        if (live) setCandidates(found.map(withId))
      } catch (e) {
        if (live) setError(getErrorMessage(e, 'Could not open the form'))
      } finally {
        if (live) setBusy('')
      }
    }
    start()
    return () => { live = false; files.forEach(releaseFile) }
  }, [id])

  async function leave() {
    if (dirty && !(await confirmDialog({ title: 'Unsaved changes', message: 'Discard your changes?', confirmLabel: 'Discard', cancelLabel: 'Keep editing', danger: true }))) return
    if (router.canGoBack()) router.back()
    else router.replace('/admin/forms')
  }
  const leaving = useRef(leave)
  leaving.current = leave
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { leaving.current(); return true })
    return () => sub.remove()
  }, [])

  const info = pages[page]
  const paper = { w: stage.w, h: info && stage.w ? (stage.w * info.height) / info.width : 0 }
  const here = useMemo(() => specs.filter(f => f.page === page), [specs, page])
  const free = useMemo(() => candidates.filter(c => c.page === page && c.w * c.h > 0 && !here.some(f => {
    const w = Math.min(c.x + c.w, f.x + f.w) - Math.max(c.x, f.x)
    const h = Math.min(c.y + c.h, f.y + f.h) - Math.max(c.y, f.y)
    return w > 0 && h > 0 && (w * h) / (c.w * c.h) > 0.4
  })), [candidates, here, page])
  const field = specs.find(f => f._id === selected)
  const numberOf = f => specs.indexOf(f) + 1

  const patch = (target, change) => { setSpecs(list => list.map(f => (f._id === target ? { ...f, ...change } : f))); setDirty(true) }
  const insert = f => { setSpecs(list => [...list, f]); setSelected(f._id); setDirty(true); haptic('snap') }
  const remove = target => { setSpecs(list => list.filter(f => f._id !== target)); setSelected(null); setOpen(''); setDirty(true) }
  const place = (tx, ty, scale, smooth) => {
    const nx = clamp(tx, stage.w - paper.w * scale, 0)
    const ny = clamp(ty, Math.min(0, stage.h - paper.h * scale), 0)
    x.value = smooth ? withTiming(nx) : nx
    y.value = smooth ? withTiming(ny) : ny
    k.value = smooth ? withTiming(scale) : scale
  }
  const turn = to => { setPage(to); setSelected(null); place(0, 0, 1) }
  const at = e => ({ px: (e.x - x.value) / k.value / paper.w, py: (e.y - y.value) / k.value / paper.h })

  async function tap(e) {
    const { px, py } = at(e)
    if (px < 0 || py < 0 || px > 1 || py > 1) return
    const hit = [...here].reverse().find(f => inside(f, px, py, 0.004))
    if (hit) { if (hit._id === selected) setOpen('field'); else setSelected(hit._id); return }
    if (selected != null) { setSelected(null); return }
    const known = free.filter(c => inside(c, px, py, 0.004)).sort((a, b) => a.w * a.h - b.w * b.h)[0]
    if (known) { insert(withId({ ...known, label: known.label || '', autoFill: known.autoFill || '' })); return }
    const region = await finder.current?.find(px, py)
    const type = drawAs !== 'text' ? drawAs : region?.h > 0.05 ? 'textarea' : 'text'
    const box = region || { x: clamp(px - 0.11, 0, 0.78), y: clamp(py - 0.008, 0, 0.984), w: 0.22, h: 0.016 }
    insert(newBox(page, type === 'checkbox' ? { x: region ? box.x : px, y: box.y, w: Math.min(box.w, 0.02), h: Math.min(box.h, 0.014) } : box, type))
  }

  function begin(e) {
    const { px, py } = at(e)
    const reach = 26 / k.value
    const corner = field && field.page === page && Math.abs(px - field.x - field.w) * paper.w < reach && Math.abs(py - field.y - field.h) * paper.h < reach
    if (corner) drag.current = { mode: 'size', id: field._id, start: field }
    else if (field && field.page === page && inside(field, px, py, 10 / k.value / paper.w)) drag.current = { mode: 'move', id: field._id, start: field }
    else drag.current = { mode: 'pan', x: x.value, y: y.value }
  }
  function moveTo(e) {
    const d = drag.current
    if (!d) return
    const dx = e.translationX / k.value / paper.w
    const dy = e.translationY / k.value / paper.h
    if (d.mode === 'pan') place(d.x + e.translationX, d.y + e.translationY, k.value)
    else if (d.mode === 'move') patch(d.id, { x: clamp(d.start.x + dx, 0, 1 - d.start.w), y: clamp(d.start.y + dy, 0, 1 - d.start.h) })
    else if (d.mode === 'size') patch(d.id, { w: clamp(d.start.w + dx, MIN_W, 1 - d.start.x), h: clamp(d.start.h + dy, MIN_H, 1 - d.start.y) })
  }
  const rectOf = e => { const { px, py } = at(e); const { fx, fy } = drag.current; const ax = clamp(px, 0, 1); const ay = clamp(py, 0, 1); return { x: Math.min(ax, fx), y: Math.min(ay, fy), w: Math.abs(ax - fx), h: Math.abs(ay - fy) } }

  const pan = Gesture.Pan().runOnJS(true).maxPointers(1).minDistance(6).onStart(begin).onUpdate(moveTo).onEnd(() => { drag.current = null })
  const draw = Gesture.Pan().runOnJS(true).maxPointers(1).activateAfterLongPress(280)
    .onStart(e => { const { px, py } = at(e); drag.current = { mode: 'draw', fx: clamp(px, 0, 1), fy: clamp(py, 0, 1) }; setSelected(null); setDraft({ x: px, y: py, w: 0, h: 0 }); haptic('commit') })
    .onUpdate(e => { if (drag.current?.mode === 'draw') setDraft(rectOf(e)) })
    .onEnd(e => {
      if (drag.current?.mode !== 'draw') return
      const box = rectOf(e)
      if (box.w >= MIN_W && box.h >= MIN_H) insert(newBox(page, drawAs === 'checkbox' ? { ...box, w: Math.max(box.w, 0.02), h: Math.max(box.h, 0.012) } : box, drawAs))
    })
    .onFinalize(() => { setDraft(null); if (drag.current?.mode === 'draw') drag.current = null })
  const pinch = Gesture.Pinch().runOnJS(true)
    .onStart(e => { drag.current = { mode: 'pinch', x: x.value, y: y.value, k: k.value, fx: e.focalX, fy: e.focalY } })
    .onUpdate(e => { const d = drag.current; if (d?.mode !== 'pinch') return; const next = clamp(d.k * e.scale, 1, 6); place(e.focalX - ((d.fx - d.x) * next) / d.k, e.focalY - ((d.fy - d.y) * next) / d.k, next) })
    .onEnd(() => { drag.current = null })
  const touch = Gesture.Tap().runOnJS(true).maxDuration(260).onEnd((e, ok) => { if (ok) tap(e) })
  const zoom = by => { const next = clamp(k.value * by, 1, 6); place(stage.w / 2 - ((stage.w / 2 - x.value) * next) / k.value, stage.h / 2 - ((stage.h / 2 - y.value) * next) / k.value, next, true) }
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: k.value }] }))

  async function redetect() {
    if (!(await confirmDialog({ title: 'Re-detect all boxes?', message: 'Replace all boxes with a fresh automatic detection? The boxes you placed or moved will be lost.', confirmLabel: 'Replace', danger: true }))) return
    setBusy('detect')
    try { setSpecs((await api.legalForms.fieldSpecs(id, true)).map(withId)); setSelected(null); setDirty(true) } catch (e) { addToast(getErrorMessage(e, 'Detection failed'), 'error') } finally { setBusy('') }
  }
  async function save() {
    if (!specs.length) { addToast('Add at least one field first', 'error'); return }
    setBusy('save')
    try {
      await api.legalForms.saveFields(id, specs.map(({ _id, ...f }) => ({ ...f, label: (f.label || '').trim(), fontSize: Number(f.fontSize) || 0, bold: !!f.bold, italic: !!f.italic, fontFamily: f.fontFamily || 'helvetica', autoFill: f.autoFill || '', dateFormat: f.type === 'date' ? f.dateFormat || 'dd/mm/yyyy' : null })))
      addToast('Fields saved')
      refreshNow()
      if (router.canGoBack()) router.back()
      else router.replace('/admin/forms')
    } catch (e) {
      addToast(getErrorMessage(e, 'Save failed'), 'error')
      setBusy('')
    }
  }
  return (
    <View style={s.page}>
      <DetailBar title="Mark fields" subtitle={name} onBack={leave} right={<><IconButton icon="minus" label="Zoom out" onPress={() => zoom(1 / 1.6)} /><IconButton icon="plus" label="Zoom in" onPress={() => zoom(1.6)} /></>} />
      <View style={s.tools}>
        <Row gap={8}><View style={{ flex: 1 }}><Select compact title="New fields are" searchable={false} value={drawAs} onChange={setDrawAs} options={TYPES} /></View><Button small title="Auto-detect" busy={busy === 'detect'} disabled={!!busy} onPress={redetect} /></Row>
        <Text variant="small">Tap a blank to mark it. Hold and drag to draw a box. Drag a chosen box to move it, or its corner to resize. Pinch to zoom.</Text>
      </View>
      {error ? <View style={{ padding: 16 }}><Notice tone="error" action="Go back" onAction={leave}>{error}</Notice></View> : (
        <GestureDetector gesture={Gesture.Simultaneous(pinch, Gesture.Race(draw, pan, touch))}>
          <View style={s.stage} onLayout={e => setStage({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} collapsable={false}>
            {paper.h > 0 && (
              <Animated.View style={[s.sheet, { width: paper.w, height: paper.h }, moved]}>
                {!!images[page] && <Image source={{ uri: images[page] }} style={s.fill} contentFit="fill" />}
                {free.map(c => <View key={`c${c._id}`} style={[s.found, frame(c)]} />)}
                {here.map(f => <Box key={f._id} spec={f} number={numberOf(f)} active={f._id === selected} />)}
                {draft && <View style={[s.box, s.on, frame(draft)]} />}
              </Animated.View>
            )}
            {(busy === 'load' || (!images[page] && !error)) && <Loading text="Loading the page…" />}
          </View>
        </GestureDetector>
      )}
      <View style={[s.foot, { paddingBottom: insets.bottom + 10 }]}>
        {field && <Row gap={8}><Text variant="strong" numberOfLines={1} style={{ flex: 1 }}>{numberOf(field)}. {field.label || 'No label'}</Text><Button small icon="edit" title="Edit" onPress={() => setOpen('field')} /><Button small kind="danger" icon="trash" title="Delete" onPress={() => remove(field._id)} /></Row>}
        <Row gap={8}>
          {pages.length > 1 && <><IconButton bordered small icon="chevron-left" label="Previous page" disabled={page === 0} onPress={() => turn(page - 1)} /><Text variant="smallStrong">{page + 1}/{pages.length}</Text><IconButton bordered small icon="chevron-right" label="Next page" disabled={page >= pages.length - 1} onPress={() => turn(page + 1)} /></>}
          <Button fill small title={`All fields (${specs.length})`} onPress={() => setOpen('list')} />
          <Button fill small kind="gold" title="Save fields" busy={busy === 'save'} disabled={!!busy} onPress={save} />
        </Row>
      </View>
      <RegionFinder ref={finder} uri={images[page]} />
      {open === 'field' && field && <FieldForm spec={field} number={numberOf(field)} onChange={change => patch(field._id, change)} onRemove={() => remove(field._id)} onClose={() => setOpen('')} />}
      {open === 'list' && (
        <Sheet title={`All fields (${specs.length})`} tall onClose={() => setOpen('')}>
          {specs.length === 0 && <Text>No fields yet. Tap a blank on the page to add one.</Text>}
          {specs.map((f, i) => <Card key={f._id} style={{ paddingVertical: 11 }} label={`Field ${i + 1}`} onPress={() => { if (f.page !== page) turn(f.page); setSelected(f._id); setOpen('field') }}><Text variant="strong">{i + 1}. {f.label || 'No label'}</Text><Text variant="small">{[TYPES.find(t => t.value === f.type)?.label, pages.length > 1 && `Page ${f.page + 1}`, f.autoFill].filter(Boolean).join(' · ')}</Text></Card>)}
        </Sheet>
      )}
    </View>
  )
}
