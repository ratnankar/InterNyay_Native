import { useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCourts } from '../../constants/courts'
import { MEDIATION_DISPOSED, MEDIATION_FAILED, MEDIATION_PENDING, MEDIATION_SETTLED, MISC_ALLOWED, MISC_APP_NAME, MISC_DISALLOWED, MISC_DISPOSED, MISC_PENDING, MISC_WITHDRAWN } from '../../constants/data'
import { useApp } from '../../context/AppContext'
import usePersistedState from '../../hooks/usePersistedState'
import useSessionState from '../../hooks/useSessionState'
import api from '../../services/api'
import { getErrorMessage } from '../../utils/errorMessages'
import { Button, Cell, Chips, Empty, NAV_CLEARANCE, PAGE_MAX, PAGE_PAD, PageHeader, readable, SearchBar, Skeleton, Tabs, Toolbar, useColors, useLayout, useScrollTop } from '../../ui'
import AddApplication from './AddApplication'
import ApplicationSheet from './ApplicationSheet'
import { ApplicationCard, MediationCard, TINTS } from './cards'
import MediationSheet, { AddMediation } from './MediationSheets'
import { MiscNextHearingSheet } from './MiscHearings'
import usePagedList from './usePagedList'

const VIEWS = {
  applications: {
    source: api.miscApplications, store: 'misc', disposed: MISC_DISPOSED, pending: MISC_PENDING, add: 'Add Application', noun: 'applications', placeholder: 'Search by application, case, case or file number, or client…',
    subtitle: 'Applications filed in your cases, with their hearing dates, orders and documents',
    status: [['', 'All', 'all'], [MISC_PENDING, 'Pending', 'pending'], [MISC_DISPOSED, 'Disposed Off', 'disposed']],
    outcome: [['', 'All', 'disposed'], [MISC_ALLOWED, 'Allowed', 'allowed'], [MISC_DISALLOWED, 'Disallowed', 'disallowed'], [MISC_WITHDRAWN, 'Withdrawn', 'withdrawn']],
    count: (counts, key) => counts[key] ?? 0,
  },
  mediations: {
    source: api.mediations, store: 'mediation', disposed: MEDIATION_DISPOSED, pending: MEDIATION_PENDING, add: 'Add Mediation', noun: 'mediations', placeholder: 'Search by title, case, client or mediator…',
    subtitle: 'Mediations with their hearing dates, mediators, outcomes and documents',
    status: [['', 'All', 'all'], [MEDIATION_PENDING, 'Pending', 'pending'], [MEDIATION_DISPOSED, 'Disposed Off', 'disposed']],
    outcome: [['', 'All', 'disposed'], [MEDIATION_SETTLED, 'Settled', 'settled'], [MEDIATION_FAILED, 'Failed', 'failed']],
    count: (counts, key) => (key === 'disposed' ? (counts.settled ?? 0) + (counts.failed ?? 0) : counts[key] ?? 0),
  },
}

function RecordList({ name, wanted, header }) {
  const v = VIEWS[name]
  const c = useColors()
  const insets = useSafeAreaInsets()
  const { columns } = useLayout()
  const top = useScrollTop()
  const { addToast } = useApp()
  const [search, setSearch] = useSessionState(`${v.store}_search`, '')
  const [status, setStatus] = usePersistedState(`${v.store}_status`, '', v.status.map(x => x[0]))
  const [outcome, setOutcome] = usePersistedState(`${v.store}_outcome`, '', v.outcome.map(x => x[0]))
  const list = usePagedList(v.source, { search, status, outcome: status === v.disposed ? outcome : '' }, `Could not load the ${v.noun}`)
  const [openId, setOpenId] = useState(null)
  const [extra, setExtra] = useState(null)
  const [adding, setAdding] = useState(false)
  const [updating, setUpdating] = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const apps = name === 'applications'

  useEffect(() => {
    if (!wanted) return
    setOpenId(Number(wanted))
    v.source.get(wanted).then(setExtra).catch(e => addToast(getErrorMessage(e, `Could not open the ${apps ? 'application' : 'mediation'}`), 'error'))
    router.setParams({ openId: undefined, mediationId: undefined })
  }, [wanted])

  const opened = list.items.find(x => Number(x.id) === Number(openId)) || (extra && Number(extra.id) === Number(openId) ? extra : null)
  const change = item => { list.replace(item); setExtra(prev => (prev && prev.id === item.id ? item : prev)) }
  const drop = id => { list.drop(id); setExtra(null); setOpenId(null) }
  function created(item) {
    setAdding(false)
    if (!search && (!status || (!apps && status === v.pending))) list.prepend(item)
    else list.reload()
    setExtra(item)
    setOpenId(item.id)
  }
  const chips = rows => rows.map(([value, label, key]) => ({ value, label, count: list.counts ? v.count(list.counts, key) : undefined, color: value ? readable(TINTS[value] || TINTS[key], c) : undefined }))
  const filtered = !!search || !!status
  return (
    <>
      <FlatList key={columns} ref={top.ref} onScroll={top.onScroll} scrollEventThrottle={64} data={list.items} numColumns={columns} columnWrapperStyle={columns > 1 ? { gap: 10 } : undefined} keyExtractor={x => String(x.id)} style={{ backgroundColor: c.bg }}
        contentContainerStyle={{ padding: PAGE_PAD, gap: 10, paddingBottom: insets.bottom + NAV_CLEARANCE, width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center' }} keyboardShouldPersistTaps="handled"
        onEndReached={list.more} onEndReachedThreshold={0.6} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await list.reload(); setRefreshing(false) }} tintColor={c.gold} colors={[c.gold]} />}
        renderItem={({ item }) => <Cell columns={columns}>{apps ? <ApplicationCard app={item} onOpen={setOpenId} onUpdate={setUpdating} /> : <MediationCard mediation={item} onOpen={setOpenId} />}</Cell>}
        ListHeaderComponent={(
          <View style={{ gap: 11 }}>
            {header(v, () => setAdding(true))}
            <Chips filter options={chips(v.status)} value={status} onChange={x => { setStatus(x); if (x !== v.disposed) setOutcome('') }} />
            {status === v.disposed && <Chips filter options={chips(v.outcome)} value={outcome} onChange={setOutcome} />}
            <Toolbar><SearchBar value={search} onChange={setSearch} placeholder={v.placeholder} /></Toolbar>
          </View>
        )}
        ListFooterComponent={list.loading && list.items.length > 0 ? <ActivityIndicator color={c.gold} style={{ padding: 18 }} /> : null}
        ListEmptyComponent={list.loading ? <Skeleton kind="application" count={3} /> : <Empty icon="folders" title={filtered ? `No ${v.noun} match your search.` : `No ${v.noun} yet.`} action={filtered ? 'Clear search and filters' : v.add} onAction={() => { if (!filtered) setAdding(true); else { setSearch(''); setStatus(''); setOutcome('') } }} />} />
      {top.button}
      {adding && (apps ? <AddApplication onClose={() => setAdding(false)} onCreated={created} /> : <AddMediation onClose={() => setAdding(false)} onCreated={created} />)}
      {updating && <MiscNextHearingSheet app={updating} onChange={change} onClose={() => setUpdating(null)} />}
      {!!opened && (apps ? <ApplicationSheet key={opened.id} app={opened} onChange={change} onDeleted={drop} onClose={() => setOpenId(null)} /> : <MediationSheet key={opened.id} mediation={opened} onChange={change} onDeleted={drop} onClose={() => setOpenId(null)} />)}
    </>
  )
}

export default function MiscApplications() {
  useCourts()
  const { openId, mediationId } = useLocalSearchParams()
  const [view, setView] = usePersistedState('misc_view', 'applications', Object.keys(VIEWS))
  useEffect(() => { if (openId) setView('applications'); else if (mediationId) setView('mediations') }, [openId, mediationId])
  const current = openId ? 'applications' : mediationId ? 'mediations' : view
  return (
    <RecordList key={current} name={current} wanted={current === 'applications' ? openId : mediationId}
      header={(v, add) => (
        <>
          <PageHeader title={MISC_APP_NAME.full} subtitle={v.subtitle}><Button kind="gold" icon="plus" title={v.add} onPress={add} /></PageHeader>
          <Tabs options={[{ value: 'applications', label: 'Applications' }, { value: 'mediations', label: 'Mediations' }]} value={current} onChange={setView} />
        </>
      )} />
  )
}
