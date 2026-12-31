import { useMemo, useState } from 'react'
import { FlatList, View } from 'react-native'
import { useApp } from '../../context/AppContext'
import usePersistedState from '../../hooks/usePersistedState'
import { readText } from '../../platform/files'
import { pickDocuments } from '../../platform/pick'
import { formatDate, formatDisplayDate, parseIsoDate } from '../../utils/dateUtils'
import { categoryLabel, cleanCnrText, IMPORT_CATEGORIES, parseMyCases } from '../../utils/myCasesImport'
import { Badge, Button, ButtonRow, Card, Chips, Empty, Notice, Row, SearchBar, Segmented, Select, Sheet, Text, Toggle } from '../../ui'

const HEARING = [['all', 'All hearings'], ['upcoming', 'Upcoming'], ['passed', 'Date passed'], ['none', 'No date']]
const RANGE = [['all', 'All upcoming'], ['today', 'Today'], ['tomorrow', 'Tomorrow'], ['week', 'Next 7 days'], ['month', 'This month']]

function matchesHearing(date, when, range) {
  if (when === 'all') return true
  const valid = date && !Number.isNaN(parseIsoDate(date).getTime())
  if (when === 'none') return !valid
  if (!valid) return false
  const now = new Date()
  const day = n => formatDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n))
  if (when === 'passed') return date < day(0)
  if (date < day(0)) return false
  if (range === 'today') return date === day(0)
  if (range === 'tomorrow') return date === day(1)
  if (range === 'week') return date <= day(7)
  if (range === 'month') return date.slice(0, 7) === day(0).slice(0, 7)
  return true
}

export default function ImportSheet({ items, onLoaded, onClear, onAdd, onClose }) {
  const { cases } = useApp()
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [category, setCategory] = usePersistedState('import_category', 'all', ['all', ...IMPORT_CATEGORIES.map(c => c.key)])
  const [when, setWhen] = usePersistedState('import_hearing', 'all', HEARING.map(h => h[0]))
  const [range, setRange] = usePersistedState('import_range', 'all', RANGE.map(r => r[0]))
  const [status, setStatus] = usePersistedState('import_status', 'pending', ['pending', 'decided', 'all'])
  const [onlyNew, setOnlyNew] = usePersistedState('import_only_new', true, [true, false])
  const [query, setQuery] = useState('')
  const saved = useMemo(() => new Set((cases || []).map(c => cleanCnrText(c.cnrNo)).filter(Boolean)), [cases])

  async function pick() {
    setProblem('')
    try {
      const [file] = await pickDocuments({ type: ['text/plain', 'application/json', 'application/octet-stream'] })
      if (!file) return
      setBusy(true)
      onLoaded(parseMyCases(await readText(file.uri)))
    } catch (e) {
      setProblem(e.message || 'Could not read this file')
    } finally {
      setBusy(false)
    }
  }

  const base = useMemo(() => (items || []).filter(i => (status === 'all' || (status === 'pending') === i.pending) && (!onlyNew || !saved.has(i.cnr))), [items, status, onlyNew, saved])
  const inCategory = base.filter(i => i.pending && (category === 'all' || i.category === category))
  const showWhen = status !== 'decided'
  const q = query.trim().toLowerCase()
  const visible = useMemo(() => base
    .filter(i => category === 'all' || i.category === category)
    .filter(i => !showWhen || when === 'all' || (i.pending && matchesHearing(i.nextDate, when, range)))
    .filter(i => !q || [i.cnr, i.petitioner, i.respondent, i.caseNo, i.type, i.court].some(v => String(v).toLowerCase().includes(q)))
    .sort((a, b) => (a.nextDate || '9999').localeCompare(b.nextDate || '9999')), [base, category, showWhen, when, range, q])

  if (!items) {
    return (
      <Sheet title="Import from eCourts" onClose={onClose}>
        <Text variant="heading">Upload the My Cases file</Text>
        <Text>Download your cases from the eCourts Services app or website (My Cases, then download) and upload the .txt file here. The cases are sorted into categories and you add them one by one. Only the CNR number is used: every case is read from eCourts again, as when you add a case by CNR.</Text>
        {!!problem && <Notice tone="error">{problem}</Notice>}
        <Button kind="gold" icon="upload" title="Choose file" busy={busy} onPress={pick} />
      </Sheet>
    )
  }
  const added = items.filter(i => saved.has(i.cnr)).length
  const header = (
    <View style={{ gap: 12, paddingBottom: 12 }}>
      <Text>{items.length} cases in the file, {added} already added, {items.length - added} not added yet</Text>
      <ButtonRow><Button fill small title="Upload another file" busy={busy} onPress={pick} /><Button fill small title="Clear list" onPress={onClear} /></ButtonRow>
      {!!problem && <Notice tone="error">{problem}</Notice>}
      <Segmented options={[{ value: 'pending', label: 'Pending' }, { value: 'decided', label: 'Decided' }, { value: 'all', label: 'All' }]} value={status} onChange={v => { setStatus(v); if (v === 'decided') { setWhen('all'); setRange('all') } }} />
      <Toggle label="Hide cases already added" checked={onlyNew} onChange={setOnlyNew} />
      <Select label="Case type" value={category} onChange={setCategory} options={[{ value: 'all', label: `All (${base.length})` }, ...IMPORT_CATEGORIES.map(c => ({ value: c.key, label: `${c.label} (${base.filter(i => i.category === c.key).length})` }))]} />
      {showWhen && <Chips options={HEARING.map(([value, label]) => ({ value, label, count: inCategory.filter(i => matchesHearing(i.nextDate, value, 'all')).length }))} value={when} onChange={v => { setWhen(v); setRange('all') }} />}
      {showWhen && when === 'upcoming' && <Chips options={RANGE.map(([value, label]) => ({ value, label, count: inCategory.filter(i => matchesHearing(i.nextDate, 'upcoming', value)).length }))} value={range} onChange={setRange} />}
      <SearchBar value={query} onChange={setQuery} placeholder="Search by party, case number, CNR or court" />
    </View>
  )
  return (
    <Sheet title="Import from eCourts" tall scroll={false} onClose={onClose}>
      <FlatList data={visible} keyExtractor={i => i.cnr} ListHeaderComponent={header} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 20, gap: 10 }} keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Empty title="No cases match these choices." />}
        renderItem={({ item: i }) => (
          <Card>
            <Text variant="strong">{i.petitioner || '—'} v. {i.respondent || '—'}</Text>
            <Row wrap gap={6}><Badge label={categoryLabel(i.category)} color="#8a6b1c" />{!i.pending && <Badge label={i.disposal || 'Decided'} />}</Row>
            <Text variant="small">{[i.type && `${i.type}${i.caseNo ? ` ${i.caseNo}` : ''}`, i.court, i.room].filter(Boolean).join(' · ')}</Text>
            <Text variant="small">CNR {i.cnr}{i.pending && i.nextDate ? ` · Next hearing ${formatDisplayDate(i.nextDate)}` : ''}{!i.pending && i.decisionDate ? ` · Decided ${formatDisplayDate(i.decisionDate)}` : ''}{i.pending && i.purpose ? ` · ${i.purpose}` : ''}</Text>
            {saved.has(i.cnr) ? <Badge label="Added" color="#0F6E56" /> : <Button small kind="gold" title="Add" onPress={() => onAdd(i)} />}
          </Card>
        )} />
    </Sheet>
  )
}
