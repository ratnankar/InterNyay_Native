import { useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'
import { PDF_SECTIONS } from '../../constants/pdfSections'
import { hasNamedDistricts, useCourts, courtsInState, firstCourtIn, stateOf } from '../../constants/courts'
import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { formatDay } from '../../utils/dateUtils'
import { getErrorMessage } from '../../utils/errorMessages'
import { onLiveRefresh } from '../../utils/liveRefresh'
import { parseDateList, validityStatus, validityText } from '../../utils/rosterUtils'
import { Badge, Button, Chips, Icon, makeStyles, Row, Text, useColors } from '../../ui'

const useStyles = makeStyles(c => ({
  dates: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pdf: { gap: 9, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: c.line, backgroundColor: c.dark ? 'rgba(201, 168, 76, 0.14)' : '#fdf6e3' },
}))

export function CourtFilter({ court, setCourt, district, setDistrict, withAll, right }) {
  const { courtNames, hierarchy, states } = useCourts()
  const named = court !== 'All' && hasNamedDistricts(court) && hierarchy[court].length > 1
  const state = court === 'All' ? '' : stateOf(court)
  const inState = courtsInState(courtNames, state)
  const courts = withAll ? [{ value: 'All', label: 'All' }, ...inState] : inState
  const pickCourt = v => { setCourt(v); setDistrict(v === 'All' ? 'All' : hierarchy[v][0]) }
  return (
    <View style={{ gap: 7 }}>
      {states.length > 1 && <Chips filter options={states} value={state} onChange={s => { const first = firstCourtIn(s); if (first) pickCourt(first) }} />}
      <Chips filter options={courts} value={court} onChange={pickCourt} />
      {(named || right) && (
        <Row gap={6} style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>{named && <Chips options={hierarchy[court]} value={district} onChange={setDistrict} />}</View>
          {right}
        </Row>
      )}
    </View>
  )
}

export function useLoader(fetch, deps, ready, problem) {
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const load = useCallback(async (silent = false) => {
    if (!silent) { setLoading(true); setError('') }
    try { const r = await fetch(); setData(Array.isArray(r) ? r : r?.content || []) } catch (e) { if (!silent) setError(getErrorMessage(e, problem)) } finally { if (!silent) setLoading(false) }
  }, deps)
  useEffect(() => { if (ready) load() }, [load, ready])
  useEffect(() => onLiveRefresh(() => { if (ready) load(true) }), [load, ready])
  return { data, loading, error, load }
}

export const placeParams = (court, district) => ({ court: court !== 'All' ? court : undefined, district: district !== 'All' ? district : undefined })

export function DistrictPdf({ section, district }) {
  const { addToast, setDocPreview } = useApp()
  const meta = PDF_SECTIONS[section]
  const [pdfs, setPdfs] = useState({})
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    api.districtPdfs.list(meta.value).then(rows => { if (live) setPdfs(Object.fromEntries((Array.isArray(rows) ? rows : []).map(r => [r.district, r]))) }).catch(() => {})
    return () => { live = false }
  }, [meta])
  const pdf = pdfs[district]
  const s = useStyles()
  const c = useColors()
  if (!pdf) return null
  async function open() {
    setBusy(true)
    try { setDocPreview({ url: await api.districtPdfs.fileUrl(meta.value, district), title: `${meta.label} — ${district}` }) } catch (e) { addToast(getErrorMessage(e, 'Could not open the PDF'), 'error') } finally { setBusy(false) }
  }
  return (
    <View style={s.pdf}>
      <Row gap={7} style={{ alignItems: 'flex-start' }}>
        <Icon name="pdf" size={14} color={c.dark ? '#eef2f9' : '#0a1628'} />
        <Text variant="smallStrong" color={c.text} style={{ flex: 1 }}>{district} — {meta.label} PDF{!!pdf.updatedAt && <Text variant="small">{'  '}updated {formatDay(pdf.updatedAt)}</Text>}</Text>
      </Row>
      <Button small title="View" busy={busy} onPress={open} style={{ alignSelf: 'flex-start' }} />
    </View>
  )
}

const VALIDITY = { active: ['Active', '#0F6E56'], upcoming: ['Upcoming', '#2B6CB0'], expired: ['Expired', '#A32D2D'] }

export function Validity({ entry }) {
  const text = validityText(entry)
  if (!text) return null
  const [label, color] = VALIDITY[validityStatus(entry)] || []
  return <Row wrap gap={8}><Text variant="small">{text}</Text>{!!label && <Badge label={label} color={color} />}</Row>
}

export function DateChips({ label, value, color }) {
  const s = useStyles()
  const c = useColors()
  const { dates } = parseDateList(value)
  return <View style={{ gap: 5 }}><Text variant="small" color={c.muted}>{label}</Text>{dates.length ? <View style={s.dates}>{dates.map(d => <Badge key={d} label={formatDay(d)} color={color} />)}</View> : <Text>—</Text>}</View>
}
