import { memo, useCallback, useMemo, useState } from 'react'
import { FlatList, Linking, RefreshControl, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { clientTypeLabel } from '../../constants/data'
import { useApp } from '../../context/AppContext'
import usePersistedState from '../../hooks/usePersistedState'
import useSessionState from '../../hooks/useSessionState'
import { Avatar } from '../../shell/Drawer'
import { caseNatureOf } from '../../utils/caseClassification'
import { caseClientIds, latestCase } from '../../utils/caseClients'
import { relationText } from '../../utils/clientMatch'
import { telLink } from '../../utils/jurisdiction'
import { refreshNow } from '../../utils/liveRefresh'
import { Badge, Bar, Button, Card, Cell, Chip, Divider, Empty, IconLine, makeStyles, NAV_CLEARANCE, PAGE_MAX, PAGE_PAD, PageHeader, Row, SearchBar, Select, Skeleton, Text, Toolbar, useColors, useLayout, useScrollTop } from '../../ui'

const SORTS = [['name', 'Name A–Z'], ['cases', 'Most Cases'], ['newest', 'Newest First'], ['oldest', 'Oldest First']]
const useStyles = makeStyles(() => ({ list: { padding: PAGE_PAD, gap: 10, width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center' } }))
const when = x => (x.createdAt ? new Date(x.createdAt).getTime() : Number(x.id) || 0)

const ClientCard = memo(function ClientCard({ client: x, cases, onOpen }) {
  const phone = x.whatsappPhone || x.additionalPhone || x.phone || ''
  const recent = latestCase(cases)
  return (
    <Card nested onPress={() => onOpen(x)}>
      <Row style={{ alignItems: 'flex-start' }}>
        <Avatar picture={x.profilePicture} size={38} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading" numberOfLines={2} accessibilityRole="button" onPress={() => onOpen(x)} style={{ fontSize: 14.5 }}>{x.name}</Text>
          {!!relationText(x) && <Text variant="small">{relationText(x)}</Text>}
          <Badge label={clientTypeLabel(x.type)} nature />
        </View>
      </Row>
      {!!(phone || x.email || x.address) && (
        <View style={{ gap: 7 }}>
          {!!x.email && <IconLine icon="mail" label={`Email ${x.name}`} onPress={() => Linking.openURL(`mailto:${x.email}`)}>{x.email}</IconLine>}
          {!!phone && <IconLine icon="phone" label={`Call ${x.name}`} onPress={() => Linking.openURL(telLink(phone))}>{phone}</IconLine>}
          {!!x.address && <IconLine icon="pin-map">{x.address}</IconLine>}
        </View>
      )}
      {recent && (
        <View>
          <Text variant="strong" numberOfLines={2}>{recent.title}</Text>
          <Text variant="small" numberOfLines={1}>{[recent.caseNo, recent.court].filter(Boolean).join(' · ')}</Text>
        </View>
      )}
      <View style={{ flexGrow: 1, justifyContent: 'flex-end', gap: 10 }}>
        <Divider />
        <Row gap={8}>
          <Row wrap gap={6} style={{ flex: 1 }}>{[...new Set(cases.map(caseNatureOf).filter(Boolean))].slice(0, 2).map(n => <Badge key={n} label={n} />)}</Row>
          <Text variant="small">{cases.length} case{cases.length !== 1 ? 's' : ''}</Text>
        </Row>
      </View>
    </Card>
  )
})

const NONE = []

export default function Clients() {
  const s = useStyles()
  const c = useColors()
  const insets = useSafeAreaInsets()
  const { columns } = useLayout()
  const top = useScrollTop()
  const { clients, cases, setShowAddClient, setSelectedClient, dataLoaded } = useApp()
  const [search, setSearch] = useSessionState('clients_search', '')
  const [sortBy, setSortBy] = usePersistedState('clients_sort', 'newest', SORTS.map(o => o[0]))
  const [refreshing, setRefreshing] = useState(false)
  const byClient = useMemo(() => {
    const map = new Map()
    cases.forEach(x => caseClientIds(x).forEach(id => map.set(Number(id), [...(map.get(Number(id)) || []), x])))
    return map
  }, [cases])
  const of = x => byClient.get(Number(x.id)) || NONE
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = q ? clients.filter(x => [x.name, x.email, x.whatsappPhone || x.phone, x.additionalPhone, x.address].some(v => (v || '').toLowerCase().includes(q))) : clients
    return [...list].sort((a, b) => (sortBy === 'cases' ? of(b).length - of(a).length : sortBy === 'newest' ? when(b) - when(a) : sortBy === 'oldest' ? when(a) - when(b) : (a.name || '').localeCompare(b.name || '')))
  }, [clients, search, sortBy, byClient])
  const open = useCallback(x => setSelectedClient(x), [])
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList key={columns} ref={top.ref} onScroll={top.onScroll} scrollEventThrottle={64} data={shown} numColumns={columns} columnWrapperStyle={columns > 1 ? { gap: 10 } : undefined} keyExtractor={x => String(x.id)} style={{ backgroundColor: c.bg }}
        contentContainerStyle={[s.list, { paddingBottom: insets.bottom + NAV_CLEARANCE }]} keyboardShouldPersistTaps="handled" initialNumToRender={8}
        renderItem={({ item }) => <Cell columns={columns}><ClientCard client={item} cases={of(item)} onOpen={open} /></Cell>}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); refreshNow(); setTimeout(() => setRefreshing(false), 900) }} tintColor={c.gold} colors={[c.gold]} />}
        ListHeaderComponent={(
          <View style={{ gap: 11 }}>
            <PageHeader title="Clients" subtitle="Your clients, their contact details and linked cases"><Button kind="gold" icon="plus" title="Add Client" onPress={() => setShowAddClient(true)} /></PageHeader>
            <View style={{ flexDirection: 'row' }}><Chip label="Total Clients" count={clients.length} /></View>
            <Toolbar>
              <Bar sizes={[2, 1]}>
                <SearchBar value={search} onChange={setSearch} placeholder="Search by name, email, phone, or address…" />
                <Select inline label="Sort" title="Sort by" value={sortBy} onChange={setSortBy} options={SORTS.map(([value, label]) => ({ value, label }))} />
              </Bar>
            </Toolbar>
          </View>
        )}
        ListEmptyComponent={!dataLoaded ? <Skeleton kind="client" count={3} /> : <Empty icon="user" title={clients.length === 0 ? 'No clients yet' : 'No clients match your search'} action={clients.length === 0 ? 'Add Client' : 'Clear search'} onAction={() => (clients.length === 0 ? setShowAddClient(true) : setSearch(''))} />} />
      {top.button}
    </View>
  )
}
