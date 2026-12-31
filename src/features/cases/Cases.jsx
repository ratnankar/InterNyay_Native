import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, RefreshControl, View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CASE_NATURES, reliefOptions } from '../../constants/caseCatalog'
import { caseCourtParts, useCourts } from '../../constants/courts'
import { DISPOSAL_GROUP_COLORS, DISPOSAL_GROUPS, isClosedCase, STATUS_COLORS } from '../../constants/data'
import { useApp } from '../../context/AppContext'
import usePersistedState from '../../hooks/usePersistedState'
import useSessionState from '../../hooks/useSessionState'
import { caseNatureOf } from '../../utils/caseClassification'
import { disposalGroupOf, disposalOutcomeOf } from '../../utils/caseStatus'
import { formatDisplayDate, hearingCountdown } from '../../utils/dateUtils'
import { refreshNow } from '../../utils/liveRefresh'
import { fetchImported, forgetImported, loadImported, saveImported, uploadImported } from '../../utils/myCasesImport'
import { caseShareFields } from '../../utils/shareText'
import { Badge, Bar, Button, Card, CardIds, CardTitle, Cell, Chip, Chips, DateField, Divider, Empty, InfoGrid, makeStyles, NAV_CLEARANCE, PAGE_MAX, PAGE_PAD, PageHeader, radius, readable, Row, SearchBar, Select, Sheet, Skeleton, Text, Toolbar, useColors, useLayout, useScrollTop } from '../../ui'
import { summaryRows } from './CaseInfo'
import { matchesCase, presetRange, PRESETS, sortCases, SORTS, STATUSES, VIEWS } from './caseList'
import { lacksFileNumber, NoFileNumberSheet } from './FileNumbers'
import { HearingBox, NextHearingBox } from './HearingBits'
import ImportSheet from './ImportSheet'
import ScannerSheet from './ScannerSheet'
import ShareButton from './ShareSheet'
import useRefreshHearing from './useRefreshHearing'

const useStyles = makeStyles(() => ({
  list: { padding: PAGE_PAD, gap: 10, width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center' },
  header: { gap: 11, paddingBottom: 2 },
  action: { paddingHorizontal: 9, gap: 6 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
}))

const COMPACT = ['Court', 'Court No', 'File No', 'Case Stage']

const CaseCard = memo(function CaseCard({ c, view, onOpen, onRefresh }) {
  const colors = useColors()
  const accent = readable(STATUS_COLORS[c.status] || '#6b7385', colors)
  const open = () => onOpen(c)
  const status = <Badge dot label={[c.status, disposalOutcomeOf(c)].filter(Boolean).join(' · ')} color={STATUS_COLORS[c.status]} />
  const upcoming = !!c.nextHearing && !isClosedCase(c)
  const count = upcoming ? hearingCountdown(c.nextHearing) : null
  if (view === 'list') {
    const { court } = caseCourtParts(c)
    return (
      <Card onPress={open} accent={accent} label={c.title} style={{ paddingVertical: 10, gap: 3, borderRadius: radius.card }}>
        <Row style={{ alignItems: 'flex-start' }}>
          <Text variant="strong" numberOfLines={2} style={{ flex: 1 }}>{c.title}</Text>
          {upcoming && <View style={{ alignItems: 'flex-end' }}><Text variant="smallStrong" color={colors.text}>{formatDisplayDate(c.nextHearing)}</Text><Text variant="small">{count?.text}</Text></View>}
        </Row>
        <Text variant="small" numberOfLines={1}>{[c.caseNo, court, c.courtNo && `No. ${c.courtNo}`, c.fileNo && `File ${c.fileNo}`].filter(Boolean).join(' · ')}</Text>
      </Card>
    )
  }
  return (
    <Card nested onPress={open} style={{ borderRadius: radius.card }}>
      <Row gap={6} style={{ marginBottom: -3, marginTop: -3 }}>
        <View style={{ flex: 1, justifyContent: 'center', minHeight: 30 }}>{status}</View>
        <ShareButton title={c.title} getFields={() => caseShareFields(c)} />
      </Row>
      <CardTitle accent={accent} onPress={open}>{c.title}</CardTitle>
      <CardIds caseNo={c.caseNo} cnrNo={c.cnrNo} />
      <Divider />
      <InfoGrid blanks columns={2} rows={view === 'compact' ? summaryRows(c).filter(r => COMPACT.includes(r.label)) : summaryRows(c)} />
      <View style={{ flexGrow: 1, justifyContent: 'flex-end' }}>
        {upcoming ? <NextHearingBox date={c.nextHearing} onRefresh={() => onRefresh(c)} busyPath={`/cases/${c.id}/refresh-hearing`} />
          : isClosedCase(c) ? <HearingBox quiet label={c.status} value={c.decisionDate ? formatDisplayDate(c.decisionDate) : 'Date not recorded'} />
            : <HearingBox quiet label="Next Hearing" value="Not scheduled" />}
      </View>
    </Card>
  )
})

function useFilters(filteredCases) {
  const [court, setCourt] = usePersistedState('cases_filter_court', 'All')
  const [nature, setNature] = usePersistedState('cases_filter_nature', 'All')
  const [relief, setRelief] = usePersistedState('cases_filter_relief', 'All')
  const [type, setType] = usePersistedState('cases_filter_case_type', 'All')
  const [from, setFrom] = usePersistedState('cases_filter_date_from', '')
  const [to, setTo] = usePersistedState('cases_filter_date_to', '')
  const [preset, setPreset] = usePersistedState('cases_filter_date_preset', '')
  useEffect(() => {
    if (!preset) return
    if (!PRESETS.some(([k]) => k === preset)) { setPreset(''); return }
    const [a, b] = presetRange(preset)
    if (a !== from) setFrom(a)
    if (b !== to) setTo(b)
  }, [preset, from, to])
  const clearDates = () => { setFrom(''); setTo(''); setPreset('') }
  const changeNature = v => { setNature(v); setRelief('All') }
  const clear = () => { setCourt('All'); changeNature('All'); setType('All'); clearDates() }
  const applyPreset = key => {
    if (preset === key) { clearDates(); return }
    const [a, b] = presetRange(key)
    setFrom(a); setTo(b); setPreset(key)
  }
  const chips = [
    court !== 'All' && ['Court', court, () => setCourt('All')],
    nature !== 'All' && ['Case Nature', nature, () => changeNature('All')],
    relief !== 'All' && ['Relief Sought', relief, () => setRelief('All')],
    type !== 'All' && ['Case Type', type, () => setType('All')],
    (from || to) && ['Hearing Date', PRESETS.find(([k]) => k === preset)?.[1] || `${from ? formatDisplayDate(from) : '…'} → ${to ? formatDisplayDate(to) : '…'}`, clearDates],
  ].filter(Boolean)
  const test = c => (court === 'All' || c.court === court) && (nature === 'All' || caseNatureOf(c) === nature) && (relief === 'All' || (c.reliefSought || '') === relief)
    && (type === 'All' || (c.caseType || '') === type) && (!from || (c.nextHearing && c.nextHearing >= from)) && (!to || (c.nextHearing && c.nextHearing <= to))
  const inUse = get => [...new Set(filteredCases.map(get).filter(Boolean))].sort()
  return { court, setCourt, nature, changeNature, relief, setRelief, type, setType, from, setFrom, to, setTo, preset, setPreset, applyPreset, chips, clear, test, inUse, signature: [court, nature, relief, type, from, to].join('|') }
}

function FilterSheet({ f, onClose }) {
  const { courtNames, highCourts } = useCourts()
  const known = [...courtNames, ...highCourts]
  const courts = [...known, ...f.inUse(c => c.court).filter(n => !known.includes(n))]
  const natures = f.inUse(caseNatureOf)
  const pick = (all, list) => [{ value: 'All', label: all }, ...list]
  return (
    <Sheet title="Filter cases" onClose={onClose} footer={<><Button fill title="Clear filters" disabled={!f.chips.length} onPress={f.clear} /><Button fill kind="gold" title="Show cases" onPress={onClose} /></>}>
      <Select label="Court" value={f.court} onChange={f.setCourt} options={pick('All Courts', courts)} />
      <Select label="Case Nature" value={f.nature} onChange={f.changeNature} options={pick('All Case Natures', natures.length ? natures : CASE_NATURES)} />
      <Select label="Relief Sought" value={f.relief} onChange={f.setRelief} options={pick('All Reliefs Sought', f.nature !== 'All' ? reliefOptions(f.nature) : f.inUse(c => c.reliefSought))} />
      <Select label="Case Type" value={f.type} onChange={f.setType} options={pick('All Case Types', f.inUse(c => c.caseType))} />
      <Text variant="label">Hearing date</Text>
      <Chips options={PRESETS.map(([value, label]) => ({ value, label }))} value={f.preset} onChange={f.applyPreset} />
      <DateField label="From" value={f.from} onChange={v => { f.setFrom(v); f.setPreset('') }} />
      <DateField label="To" value={f.to} onChange={v => { f.setTo(v); f.setPreset('') }} />
    </Sheet>
  )
}

export default function Cases() {
  const s = useStyles()
  const c = useColors()
  const insets = useSafeAreaInsets()
  const { columns, wide } = useLayout()
  const top = useScrollTop()
  const { cases, clients, filteredCases, filterStatus, setFilterStatus, showAddCase, openAddCase, currentUser, dataLoaded, openCase } = useApp()
  const refreshHearing = useRefreshHearing()
  const userId = currentUser?.id != null ? String(currentUser.id) : ''
  const [search, setSearch] = useSessionState('cases_search', '')
  const [sortBy, setSortBy] = usePersistedState('cases_sort', 'courtNo', SORTS.map(o => o[0]))
  const [view, setView] = usePersistedState('cases_view', 'cards', VIEWS.map(o => o[0]))
  const [chosen, setOutcome] = usePersistedState('cases_outcome', '', ['', ...DISPOSAL_GROUPS])
  const [sheet, setSheet] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [imported, setImported] = useState(() => loadImported(userId || undefined))
  const backToImport = useRef(false)
  const f = useFilters(filteredCases)

  useEffect(() => {
    if (!userId) return undefined
    let live = true
    setImported(loadImported(userId))
    fetchImported().then(list => {
      if (!live) return
      if (list) { setImported(list); saveImported(list, userId) } else {
        const local = loadImported(userId)
        if (local) uploadImported(local)
      }
    })
    return () => { live = false }
  }, [userId])
  useEffect(() => {
    if (showAddCase || !backToImport.current) return
    backToImport.current = false
    setSheet('import')
  }, [showAddCase])

  const chooseStatus = status => { setFilterStatus(status); if (userId) localStorage.setItem(`internyay_case_status_${userId}`, status) }
  const counts = useMemo(() => {
    const out = Object.fromEntries(STATUSES.map(x => [x, 0]))
    out.All = cases.length
    cases.forEach(x => { const st = x.status || 'Pending'; if (out[st] !== undefined) out[st] += 1 })
    return out
  }, [cases])
  const outcomes = useMemo(() => cases.reduce((m, x) => { const g = disposalGroupOf(x); if (g) m[g] = (m[g] || 0) + 1; return m }, {}), [cases])
  const outcome = filterStatus === 'Decided' && outcomes[chosen] ? chosen : ''
  const missing = useMemo(() => cases.filter(lacksFileNumber).length, [cases])
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return sortCases(filteredCases.filter(x => (!q || matchesCase(x, q, clients)) && (!outcome || disposalGroupOf(x) === outcome) && f.test(x)), sortBy)
  }, [filteredCases, search, sortBy, clients, outcome, f.signature])

  const open = useCallback(x => openCase(x), [])
  const refreshOne = useCallback(x => refreshHearing(x), [])
  const n = view === 'list' ? 1 : columns
  const render = useCallback(({ item }) => <Cell columns={n}><CaseCard c={item} view={view} onOpen={open} onRefresh={refreshOne} /></Cell>, [view, n, open, refreshOne])
  function pull() { setRefreshing(true); refreshNow(); setTimeout(() => setRefreshing(false), 900) }

  const header = (
    <View style={s.header}>
      <PageHeader title="Case Management" subtitle="Track your cases, hearings and case details in one place">
        <Button icon="upload" title={wide ? 'Import from eCourts' : 'Import'} label="Import from eCourts" style={s.action} onPress={() => setSheet('import')} />
        <Button icon="qr-scan" title="Scan QR" style={s.action} onPress={() => setSheet('scan')} />
        <Button kind="gold" icon="plus" title="Add Case" style={s.action} onPress={() => openAddCase()} />
      </PageHeader>
      <Chips filter options={STATUSES.map(value => ({ value, label: value === 'All' ? 'All Cases' : value, count: counts[value], color: value === 'All' ? undefined : readable(STATUS_COLORS[value], c) }))} value={filterStatus} onChange={chooseStatus} />
      {filterStatus === 'Decided' && <Chips filter options={['', ...DISPOSAL_GROUPS.filter(g => outcomes[g])].map(value => ({ value, label: value || 'All decided', count: value ? outcomes[value] : counts.Decided, color: value ? readable(DISPOSAL_GROUP_COLORS[value], c) : undefined }))} value={outcome} onChange={setOutcome} />}
      <Toolbar>
        <Bar sizes={[1, 0]}>
          <SearchBar value={search} onChange={setSearch} placeholder="Search cases, CNR, court, judge, client…" />
          <Row gap={8}>
            <Button grow icon="filter" title={f.chips.length ? `Filter (${f.chips.length})` : 'Filter'} onPress={() => setSheet('filter')} />
            <Button grow icon="file" title={`No File No.${missing ? ` (${missing})` : ''}`} onPress={() => setSheet('nofile')} />
          </Row>
        </Bar>
        <Row gap={8}>
          <View style={{ flex: 1 }}><Select inline label="View" value={view} onChange={setView} options={VIEWS.map(([value, label, icon]) => ({ value, label, icon }))} /></View>
          <View style={{ flex: 1.15 }}><Select inline label="Sort" title="Sort by" value={sortBy} onChange={setSortBy} options={SORTS.map(([value, label]) => ({ value, label }))} /></View>
        </Row>
      </Toolbar>
      {f.chips.length > 0 && <View style={s.facts}>{f.chips.map(([label, value, remove]) => <Chip key={label} active label={`${label}: ${value}`} onRemove={remove} />)}</View>}
    </View>
  )

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList key={n} ref={top.ref} onScroll={top.onScroll} scrollEventThrottle={64} data={shown} numColumns={n} columnWrapperStyle={n > 1 ? { gap: 10 } : undefined} keyExtractor={x => String(x.id)} renderItem={render} ListHeaderComponent={header}
        contentContainerStyle={[s.list, { paddingBottom: insets.bottom + NAV_CLEARANCE }]} keyboardShouldPersistTaps="handled" initialNumToRender={6} windowSize={9} removeClippedSubviews
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pull} tintColor={c.gold} colors={[c.gold]} />}
        ListEmptyComponent={!dataLoaded ? <Skeleton count={4} height={150} /> : cases.length === 0
          ? <Empty title="No cases yet" note="Add your first case to start tracking hearings and documents." action="Add Case" onAction={() => openAddCase()} />
          : <Empty title="No cases found" note={`${filterStatus !== 'All' ? `Showing ${outcome || filterStatus} cases only. ` : ''}Nothing matches your current search or filters.`}
            action={search ? 'Clear search' : f.chips.length ? 'Clear filters' : 'Show all cases'} onAction={() => (search ? setSearch('') : f.chips.length ? f.clear() : chooseStatus('All'))} />} />
      {top.button}
      {sheet === 'filter' && <FilterSheet f={f} onClose={() => setSheet('')} />}
      {sheet === 'nofile' && <NoFileNumberSheet onClose={() => setSheet('')} onOpenCase={x => { setSheet(''); router.push(`/cases/${x.id}`) }} />}
      {sheet === 'scan' && <ScannerSheet onClose={() => setSheet('')} onScan={cnr => { setSheet(''); openAddCase(cnr) }} />}
      {sheet === 'import' && (
        <ImportSheet items={imported} onClose={() => setSheet('')} onLoaded={list => { setImported(list); saveImported(list, userId); uploadImported(list) }}
          onClear={() => { setImported(null); forgetImported(userId) }} onAdd={item => { backToImport.current = true; setSheet(''); openAddCase(item.cnr) }} />
      )}
    </View>
  )
}
