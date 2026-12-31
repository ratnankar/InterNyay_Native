import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { getBuildings, getCourtNos, getDistricts, getFloors, hasNamedDistricts, isOwnDistrict, useCourts } from '../../constants/courts'
import { PDF_SECTIONS } from '../../constants/pdfSections'
import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDay } from '../../utils/dateUtils'
import { Badge, Button, Card, Check, DateField, Field, IconButton, Loading, Row, SearchBar, Section, Select, Sheet, Text } from '../../ui'
import { useRecords, useTask } from './kit'
import useFilePicker from '../documents/useFilePicker'

export const firstDistrict = court => getDistricts(court)[0] || ''
const withCurrent = (list, value) => (value && !list.includes(value) ? [...list, value] : list)

export function CourtDistrict({ court, district, onChange, allowNoDistrict }) {
  const { courtNames } = useCourts()
  return (
    <>
      <Select label="Court" required value={court} options={withCurrent(courtNames, court)} onChange={v => onChange({ court: v, district: firstDistrict(v) })} placeholder="Court" />
      {hasNamedDistricts(court) ? <Select label="District" value={district} clearable={allowNoDistrict} options={withCurrent(getDistricts(court), district)} onChange={v => onChange({ court, district: v })} placeholder={allowNoDistrict ? 'No district' : 'District'} hint={allowNoDistrict && !district ? 'No district chosen: no court number is moved into a district.' : ''} />
        : !!court && <Text variant="small">{court} has no district of its own.</Text>}
    </>
  )
}

export function CourtPlace({ court, district, building = '', floor = '', courtNo = '', onChange }) {
  useCourts()
  const floors = withCurrent(getFloors(court, district, building), floor)
  const numbers = withCurrent(getCourtNos(court, district, building, floor), courtNo)
  return (
    <>
      <Select label="Building" clearable value={building} options={withCurrent(getBuildings(court, district), building)} placeholder="No building" onChange={v => onChange({ building: v, floor: '', courtRoomNo: '' })} />
      {floors.length > 0 && <Select label="Floor" clearable value={floor} options={floors} placeholder="No floor" onChange={v => onChange({ floor: v, courtRoomNo: '' })} />}
      <Select label="Court number" clearable value={courtNo} options={numbers} placeholder="No court number" hint={numbers.length ? '' : 'No court numbers are listed here yet. Add them under Admin › Courts.'} onChange={v => onChange({ courtRoomNo: v })} />
    </>
  )
}

export const judgeSub = j => [j.designation, j.district && j.district !== j.court ? `${j.district} (${j.court})` : j.court, j.courtRoomNo && `Court No. ${j.courtRoomNo}`].filter(Boolean).join(' · ')

export function JudgeSelect({ label, required, value, onChange, district = '', error, hint }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [rows, setRows] = useState([])
  const [state, setState] = useState('')
  const ticket = useRef(0)
  const term = query.trim()
  useEffect(() => {
    const id = ++ticket.current
    if (!open || !term) { setRows([]); setState(''); return undefined }
    setState('loading')
    const timer = setTimeout(() => {
      api.judgesList.search({ q: term, limit: 20, district: district || undefined })
        .then(r => { if (id === ticket.current) { setRows(Array.isArray(r) ? r : []); setState('done') } })
        .catch(() => { if (id === ticket.current) { setRows([]); setState('failed') } })
    }, 200)
    return () => clearTimeout(timer)
  }, [term, district, open])
  return (
    <Field label={label} required={required} error={error} hint={hint}>
      {value ? (
        <Card style={{ paddingVertical: 11 }}><Row><View style={{ flex: 1 }}><Text variant="strong">{value.name}</Text><Text variant="small">{judgeSub(value)}</Text></View><IconButton small icon="close" label={`Remove ${value.name}`} onPress={() => onChange(null)} /></Row></Card>
      ) : <Button icon="search" title="Choose from the Judges List" onPress={() => { setQuery(''); setOpen(true) }} />}
      {open && (
        <Sheet title={label} tall onClose={() => setOpen(false)}>
          <SearchBar autoFocus value={query} onChange={setQuery} placeholder="Type the judge’s name…" />
          {state === 'loading' && <Loading text="Searching…" />}
          {state === 'failed' && <Text>Could not search the Judges List. Try again.</Text>}
          {state === 'done' && rows.length === 0 && <Text>No judge found for “{term}”{district ? ` in ${district}` : ''}.</Text>}
          {rows.map(j => <Card key={j.id} label={j.name} onPress={() => { onChange(j); setOpen(false) }}><Text variant="strong">{j.name}</Text><Text variant="small">{judgeSub(j)}</Text></Card>)}
        </Sheet>
      )}
    </Field>
  )
}

export function ValidityFields({ form, onChange, error }) {
  return (
    <Field label="Valid" error={error}>
      <DateField label="From date" value={form.fromDate} onChange={fromDate => onChange({ fromDate })} />
      {!form.furtherOrder && <DateField label="Till date" value={form.tillDate} min={form.fromDate || undefined} onChange={tillDate => onChange({ tillDate })} />}
      <Check checked={form.furtherOrder} label="Further order — valid till further orders (no end date)" onChange={furtherOrder => onChange({ furtherOrder, ...(furtherOrder ? { tillDate: '' } : {}) })} />
    </Field>
  )
}

export function DateList({ label, addLabel, dates, onChange, error }) {
  const filled = dates.filter(Boolean)
  return (
    <Field label={`${label}${filled.length ? ` (${filled.length})` : ''}`} error={error} hint={new Set(filled).size !== filled.length ? 'The same date is added twice — it will be saved once.' : ''}>
      {dates.map((d, i) => <Row key={i}><View style={{ flex: 1 }}><DateField value={d} clearable={false} onChange={v => onChange(dates.map((x, n) => (n === i ? v : x)))} /></View><IconButton icon="close" label={`Remove ${label} ${i + 1}`} onPress={() => onChange(dates.filter((_, n) => n !== i))} /></Row>)}
      <Button small icon="plus" title={addLabel} onPress={() => onChange([...dates, ''])} />
    </Field>
  )
}

const sizeLabel = b => (!b ? '' : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

function DistrictRow({ meta, court, district, pdf, reload }) {
  const { setDocPreview } = useApp()
  const [busy, run] = useTask()
  const picker = useFilePicker({ types: ['application/pdf'], photos: false, onPick: async ([f]) => { if (await run('up', () => api.districtPdfs.upload(meta.value, district, f), { done: `${district} — ${meta.label} PDF saved`, problem: 'Upload failed' })) reload(true) } })
  async function remove() {
    if (!(await confirmDialog(`Remove the ${meta.label} PDF for ${district}?`))) return
    if (await run('rm', () => api.districtPdfs.remove(meta.value, district), { done: 'PDF removed', problem: 'Delete failed' })) reload(true)
  }
  return (
    <View style={{ gap: 7 }}>
      <Row wrap gap={7}><Text variant="strong">{isOwnDistrict(court, district) ? court : `${district} · ${court}`}</Text>{pdf && <Badge label="Uploaded" color="#0F6E56" />}</Row>
      <Text variant="small">{pdf ? [pdf.fileName || 'PDF', sizeLabel(pdf.sizeBytes), pdf.updatedAt && formatDay(pdf.updatedAt)].filter(Boolean).join(' · ') : 'No PDF uploaded'}</Text>
      <Row gap={8} wrap>
        {pdf && <Button small title="View" busy={busy === 'view'} onPress={() => run('view', async () => setDocPreview({ url: await api.districtPdfs.fileUrl(meta.value, district), title: `${meta.label} — ${district}` }), { problem: 'Could not open the PDF' })} />}
        <Button small icon="upload" title={pdf ? 'Replace' : 'Upload'} busy={busy === 'up'} onPress={picker.open} />
        {pdf && <Button small kind="danger" title="Delete" busy={busy === 'rm'} onPress={remove} />}
      </Row>
    </View>
  )
}

export function DistrictPdfs({ section }) {
  const { courtNames, districtNames, hierarchy } = useCourts()
  const meta = PDF_SECTIONS[section]
  const { rows, load } = useRecords(() => api.districtPdfs.list(meta.value), `Could not load the ${meta.label} PDFs`, [meta])
  const byDistrict = Object.fromEntries(rows.map(p => [p.district, p]))
  return (
    <Section icon="pdf" title={`${meta.label} PDFs`} summary={`One for each district · ${rows.length} of ${districtNames.length} uploaded`}>
      <Text variant="small">Every district has its own {meta.label} PDF. It appears at the top of that district’s page for everyone. Uploading again replaces it.</Text>
      {courtNames.flatMap(court => (hierarchy[court] || []).map(district => <DistrictRow key={`${court}|${district}`} meta={meta} court={court} district={district} pdf={byDistrict[district]} reload={load} />))}
    </Section>
  )
}
