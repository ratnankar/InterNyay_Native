import { useMemo, useState } from 'react'
import { View } from 'react-native'
import usePoliceDirectory from '../../hooks/usePoliceDirectory'
import { buildStationIndex, districtOptions, searchStations } from '../../utils/policeDirectory'
import { Button, Chip, Field, Loading, Row, SearchBar, Select, Sheet, Strip, Text } from '../../ui'

const MAX = 40

function StationSheet({ title, index, options, loading, isChosen, onAdd, onClose, typed }) {
  const [query, setQuery] = useState('')
  const [district, setDistrict] = useState('all')
  const all = useMemo(() => searchStations(index, query, district), [index, query, district])
  const left = all.filter(e => !isChosen(e))
  const text = query.trim()
  const custom = typed && text.length > 1 && !all.some(e => e.station.toLowerCase() === text.toLowerCase())
  const bulk = left.length > 0 && left.length <= 60 && (district !== 'all' || !!text)
  return (
    <Sheet title={title} tall onClose={onClose} footer={<Button fill kind="gold" title="Done" onPress={onClose} />}>
      <SearchBar value={query} onChange={setQuery} placeholder="Saket, Kalkaji, 110017…" />
      <Select compact title="Police district" value={district} onChange={setDistrict} options={options.map(o => ({ value: o.id, label: o.name }))} />
      {bulk && <Button icon="plus" title={`Add all ${left.length} shown`} onPress={() => { onAdd(left); setQuery('') }} />}
      {!!custom && <Button icon="plus" title={`Add “${text}” as typed`} onPress={() => { onAdd([{ station: text }]); setQuery('') }} />}
      {loading && <Loading text="Loading police stations…" />}
      {!loading && left.length === 0 && !custom && <Text>{all.length ? 'Every matching station is already added.' : 'No police station matches that search.'}</Text>}
      {left.slice(0, MAX).map(e => <Row key={e.key}><View style={{ flex: 1 }}><Text variant="strong">PS {e.station}</Text><Text variant="small">{e.district} District · {e.subDivision} Sub-Division</Text></View><Button small icon="plus" title="Add" onPress={() => onAdd([e])} /></Row>)}
      {left.length > MAX && <Text variant="small">Showing {MAX} of {left.length}. Type more to narrow down.</Text>}
    </Sheet>
  )
}

function Stations({ label, hint, chosen, onRemove, onClear, ...sheet }) {
  const { directory, loading } = usePoliceDirectory()
  const [open, setOpen] = useState(false)
  const [all, setAll] = useState(false)
  const index = useMemo(() => buildStationIndex(directory), [directory])
  const options = useMemo(() => districtOptions(directory), [directory])
  const items = chosen(index)
  return (
    <Field label={`${label}${items.length ? ` (${items.length})` : ''}`} hint={hint}>
      {items.length > 0 && <Strip contentContainerStyle={{ gap: 7 }}>{(all ? items : items.slice(0, 12)).map(i => <Chip key={i.id} label={i.name} onRemove={() => onRemove(i.id)} />)}{items.length > 12 && <Button small kind="ghost" title={all ? 'Show less' : `+${items.length - 12} more`} onPress={() => setAll(v => !v)} />}</Strip>}
      <Row gap={8} wrap><Button small icon="search" title="Add police stations" onPress={() => setOpen(true)} />{items.length > 1 && <Button small kind="ghost" title="Clear all" onPress={onClear} />}</Row>
      {open && <StationSheet title={label} index={index} options={options} loading={loading && !directory} onClose={() => setOpen(false)} {...sheet} />}
    </Field>
  )
}

export function StationLinks({ value, onChange, hint }) {
  const ids = value || []
  return (
    <Stations label="Police stations" hint={hint} chosen={index => { const names = new Map(index.map(e => [e.stationId, e.station])); return ids.map(id => ({ id, name: names.get(id) || `Station #${id}` })) }}
      isChosen={e => ids.includes(e.stationId)} onAdd={list => onChange([...ids, ...list.map(e => e.stationId)])} onRemove={id => onChange(ids.filter(x => x !== id))} onClear={() => onChange([])} />
  )
}

export function StationNames({ label = 'Jurisdiction', value, onChange, hint }) {
  const names = [...new Set(String(value || '').split(',').map(x => x.trim()).filter(Boolean))]
  const has = name => names.some(n => n.toLowerCase() === name.toLowerCase())
  return (
    <Stations typed label={label} hint={hint} chosen={() => names.map(n => ({ id: n, name: n }))} isChosen={e => has(e.station)}
      onAdd={list => onChange([...names, ...list.map(e => e.station).filter(n => !has(n))].join(', '))} onRemove={name => onChange(names.filter(n => n !== name).join(', '))} onClear={() => onChange('')} />
  )
}
