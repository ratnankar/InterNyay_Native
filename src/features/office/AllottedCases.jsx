import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../../context/AppContext'
import useSeeMore from '../../hooks/useSeeMore'
import api from '../../services/api'
import { formatDay } from '../../utils/dateUtils'
import { getErrorMessage } from '../../utils/errorMessages'
import { onLiveRefresh } from '../../utils/liveRefresh'
import { Badge, Button, Card, Chips, Columns, Empty, InfoGrid, Notice, PageHeader, Row, Screen, SearchBar, SeeMore, Skeleton, Text, Toolbar } from '../../ui'

export default function AllottedCases() {
  const { currentUser, openAddCase } = useApp()
  const [rows, setRows] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [only, setOnly] = useState('pending')
  const load = useCallback(() => api.corporate.mine().then(r => { setRows(r || []); setError('') }).catch(e => setError(getErrorMessage(e, 'Could not load the allotted cases'))).finally(() => setLoaded(true)), [])
  useEffect(() => { load(); return onLiveRefresh(load) }, [load])
  const q = search.trim().toLowerCase()
  const shown = rows.filter(r => (only === 'all' || (only === 'added') === !!r.added) && (!q || [r.cnrNo, r.ccNo, r.courtName, r.accused].some(v => (v || '').toLowerCase().includes(q))))
  const { visible, remaining, showMore } = useSeeMore(shown, `${search}|${only}`, 30)
  const pending = rows.filter(r => !r.added).length
  return (
    <Screen onRefresh={load}>
      <PageHeader title="Allotted Cases" subtitle={`Cases ${currentUser?.corporateName || 'your corporate'} allotted to you${loaded ? ` • ${pending} not added yet` : ''}`} />
      <Chips filter options={[{ value: 'pending', label: 'Not added yet' }, { value: 'added', label: 'Added' }, { value: 'all', label: 'All' }]} value={only} onChange={setOnly} />
      <Toolbar><SearchBar value={search} onChange={setSearch} placeholder="Search CNR, CC no., accused or court" /></Toolbar>
      {!!error && <Notice tone="error" action="Try again" onAction={load}>{error}</Notice>}
      {!loaded && <Skeleton count={3} />}
      {loaded && shown.length === 0 && !error && <Empty icon="folder" title="Nothing here." />}
      <Columns>
        {visible.map(r => (
          <Card key={r.id}>
            <Row><Text variant="subheading" selectable style={{ flex: 1 }}>{r.cnrNo}</Text><Badge label={r.added ? 'Added' : 'Not added yet'} color={r.added ? '#0F6E56' : '#B7791F'} /></Row>
            <InfoGrid columns={2} rows={[{ label: 'CC No.', value: r.ccNo }, { label: 'Allotted', value: formatDay(r.allottedOn) }, { label: 'Next hearing', value: formatDay(r.nextDate) }, { label: 'Court', value: r.courtName, wide: true }, { label: 'Accused', value: r.accused, wide: true }]} />
            {!r.added && <Button small kind="gold" icon="plus" title="Add case" onPress={() => openAddCase(r.cnrNo)} />}
          </Card>
        ))}
      </Columns>
      <SeeMore remaining={remaining} onPress={showMore} />
    </Screen>
  )
}
