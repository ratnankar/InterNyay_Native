import { useMemo, useState } from 'react'
import { NOTIFICATION_SOURCES } from '../../constants/notifications'
import useNotifications from '../../hooks/useNotifications'
import useSessionState from '../../hooks/useSessionState'
import { Bar, Columns, Empty, Notice, PageHeader, Screen, SearchBar, Select, Skeleton } from '../../ui'
import ArchiveTree from '../documents/ArchiveTree'
import { NotificationRow, NotificationSheet } from './notifications'

export default function NotificationsPage() {
  const { source, setSource, items, loading, error, refetch } = useNotifications()
  const [search, setSearch] = useSessionState('notifications_search', '')
  const [selected, setSelected] = useState(null)
  const q = search.trim().toLowerCase()
  const visible = useMemo(() => (q ? items.filter(n => [n.title, n.source, n.message].some(v => (v || '').toLowerCase().includes(q))) : items), [items, q])
  return (
    <Screen onRefresh={refetch}>
      <PageHeader title="Notifications & Circulations" subtitle={loading ? 'Loading…' : `${visible.length} notification${visible.length !== 1 ? 's' : ''}${q || source !== 'All' ? ' match your filters' : ''}`} />
      <Bar sizes={[2, 1]}>
        <SearchBar value={search} onChange={setSearch} placeholder="Search by title, source or message" />
        <Select compact title="Source" icon="filter" value={source} onChange={setSource} options={NOTIFICATION_SOURCES} />
      </Bar>
      {loading ? <Skeleton count={5} />
        : error ? <Notice tone="error" action="Retry" onAction={refetch}>{error}</Notice>
          : visible.length === 0 ? (
            <Empty icon="bell" title="No notifications found" note={items.length === 0 ? 'Nothing has been published for this source yet.' : 'Try a different search or source.'}
              action={q ? 'Clear search' : source !== 'All' ? 'Show all sources' : null} onAction={() => (q ? setSearch('') : setSource('All'))} />
          ) : <ArchiveTree stateKey="notifs" items={visible} getDate={n => n.date} forceOpen={!!q} renderItems={list => <Columns>{list.map(n => <NotificationRow key={n.id} item={n} full onPress={() => setSelected(n)} />)}</Columns>} />}
      {selected && <NotificationSheet item={selected} onClose={() => setSelected(null)} />}
    </Screen>
  )
}
