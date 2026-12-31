import { useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'
import { PDF_SECTIONS } from '../../constants/pdfSections'
import { hasNamedDistricts, useCourts } from '../../constants/courts'
import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { formatDay } from '../../utils/dateUtils'
import { getErrorMessage } from '../../utils/errorMessages'
import { onLiveRefresh } from '../../utils/liveRefresh'
import { parseDateList, validityStatus, validityText } from '../../utils/rosterUtils'
import { Badge, Button, Card, Chips, Icon, makeStyles, Row, Text, useColors } from '../../ui'

export function CourtFilter({ court, setCourt, district, setDistrict, withAll, right }) {
  const { courtNames, hierarchy } = useCourts()
  const named = court !== 'All' && hasNamedDistricts(court)
  const courts = withAll ? [{ value: 'All', label: 'All Courts' }, ...courtNames] : courtNames
  return (
    <View style={{ gap: 7 }}>
      <Chips filter options={courts} value={court} onChange={v => { setCourt(v); setDistrict(v === 'All' ? 'All' : hierarchy[v][0]) }} />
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
  if (!pdf) return null
  async function open() {
    setBusy(true)
    try { setDocPreview({ url: await api.districtPdfs.fileUrl(meta.value, district), title: `${meta.label} — ${district}` }) } catch (e) { addToast(getErrorMessage(e, 'Could not open the PDF'), 'error') } finally { setBusy(false) }
  }
  return (
    <Card>
      <Row><Icon name="pdf" color="#C62828" /><View style={{ flex: 1 }}><Text variant="strong">{district} — {meta.label} PDF</Text>{!!pdf.updatedAt && <Text variant="small">Updated {formatDay(pdf.updatedAt)}</Text>}</View><Button small title="View" busy={busy} onPress={open} /></Row>
    </Card>
  )
}

const VALIDITY = { active: ['Active', '#0F6E56'], upcoming: ['Upcoming', '#2B6CB0'], expired: ['Expired', '#A32D2D'] }

export function Validity({ entry }) {
  const text = validityText(entry)
  if (!text) return null
  const [label, color] = VALIDITY[validityStatus(entry)] || []
  return <Row wrap gap={8}><Text variant="small">{text}</Text>{!!label && <Badge label={label} color={color} />}</Row>
}

const useStyles = makeStyles(() => ({ dates: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 } }))

export function DateChips({ label, value, color }) {
  const s = useStyles()
  const c = useColors()
  const { dates } = parseDateList(value)
  return <View style={{ gap: 5 }}><Text variant="small" color={c.muted}>{label}</Text>{dates.length ? <View style={s.dates}>{dates.map(d => <Badge key={d} label={formatDay(d)} color={color} />)}</View> : <Text>—</Text>}</View>
}
