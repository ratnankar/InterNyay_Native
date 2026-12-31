import { useMemo } from 'react'
import { Linking } from 'react-native'
import { useConsumerJurisdiction, useDrtJurisdiction } from '../../hooks/useJurisdictionDirectory'
import usePersistedState from '../../hooks/usePersistedState'
import useSeeMore from '../../hooks/useSeeMore'
import useSessionState from '../../hooks/useSessionState'
import { CONSUMER_PECUNIARY_OPTIONS, DRT_AMOUNT_OPTIONS } from '../../constants/jurisdiction'
import { buildConsumerModel, buildDrtModel, findConsumerCommissionByStation, findDrtTribunalByStation, mapsLink, telLink } from '../../utils/jurisdiction'
import { Badge, Button, Card, Chips, Empty, Notice, Row, SeeMore, Select, Skeleton, Text } from '../../ui'

function Place({ row, highlight }) {
  return (
    <Card style={highlight && { borderColor: '#C9A84C', borderWidth: 2 }}>
      <Text variant="subheading">{row.name}</Text>
      {!!row.amount && <Badge label={row.amount} color="#8a6b1c" />}
      <Text>{row.location}</Text>
      <Row gap={8} wrap>
        <Button small icon="pin-map" title="Open in Maps" onPress={() => Linking.openURL(mapsLink(row.location))} />
        {!!row.phone && <Button small icon="phone" title={row.phone} onPress={() => Linking.openURL(telLink(row.phone))} />}
      </Row>
    </Card>
  )
}

function List({ rows }) {
  const { visible, remaining, showMore } = useSeeMore(rows, rows.length, 25)
  return <>{visible.map(r => <Place key={r.id ?? r.sno} row={r} />)}<SeeMore remaining={remaining} onPress={showMore} /></>
}

function Finder({ title, limitLabel, limits, limit, onLimit, needsStation, station, onStation, stations, result, missing, onReset }) {
  return (
    <Card>
      <Text variant="heading">{title}</Text>
      <Text variant="label">{limitLabel}</Text>
      <Chips options={limits.map(o => ({ value: o.id, label: o.label }))} value={limit} onChange={onLimit} />
      {!!needsStation && <Select label="Police station" searchable clearable value={station} options={stations} onChange={onStation} placeholder="Choose a police station" allowCustom />}
      {result === 'notfound' && <Notice tone="warn">{missing}</Notice>}
      {!!result && result !== 'notfound' && <>{!!result.note && <Notice tone="success">{result.note}</Notice>}<Place highlight row={result.place} /></>}
      {!!(limit || station) && <Button small title="Start Over" onPress={onReset} />}
    </Card>
  )
}

function useDirectoryState({ directory, loading, error, reload }, empty, text) {
  if (!directory) return error ? <Notice tone="error" action="Retry" onAction={reload}>{error}</Notice> : loading ? <Skeleton count={3} /> : null
  return empty ? <Empty icon="pin-map" title={text} /> : null
}

function Drt() {
  const source = useDrtJurisdiction()
  const model = useMemo(() => buildDrtModel(source.directory), [source.directory])
  const [amount, setAmount] = useSessionState('qa_drt_amount', null)
  const [station, setStation] = useSessionState('qa_drt_station', '')
  const state = useDirectoryState(source, model.isEmpty, 'DRT jurisdiction data has not been added yet.')
  if (state || !source.directory) return state
  const match = station ? findDrtTribunalByStation(model, station) : null
  const result = amount === 'gte100' && model.highValue ? { place: model.highValue, note: model.highValue.note } : amount === 'lt100' && station ? (match ? { place: match, note: `${station.trim()} falls under ${match.districtsLabel}.` } : 'notfound') : null
  return (
    <>
      <Finder title="Search by amount of debt" limitLabel="Amount of Debt" limits={DRT_AMOUNT_OPTIONS} limit={amount} onLimit={v => { setAmount(v); setStation('') }} needsStation={amount === 'lt100'} station={station} onStation={setStation} stations={model.stationOptions} result={result}
        missing={`“${station.trim()}” doesn't match a police station in either DRT jurisdiction list. Check the spelling, or pick one from the list.`} onReset={() => { setAmount(null); setStation('') }} />
      <Text variant="heading">Gazette Notification — Debts Recovery Tribunal Jurisdiction, Delhi</Text>
      <List rows={model.rows} />
      {!!model.appellate && <><Text variant="heading">Debts Recovery Appellate Tribunal</Text><Place row={model.appellate} /></>}
    </>
  )
}

function Consumer() {
  const source = useConsumerJurisdiction()
  const model = useMemo(() => buildConsumerModel(source.directory), [source.directory])
  const [limit, setLimit] = useSessionState('qa_consumer_pecuniary', null)
  const [station, setStation] = useSessionState('qa_consumer_station', '')
  const state = useDirectoryState(source, model.isEmpty, 'Consumer commission jurisdiction data has not been added yet.')
  if (state || !source.directory) return state
  const match = station ? findConsumerCommissionByStation(model, station) : null
  const result = limit === '1to10' && model.state ? { place: model.state } : limit === 'above10' && model.national ? { place: model.national } : limit === 'upto1' && station ? (match ? { place: match, note: `${station.trim()} falls under ${match.name}.` } : 'notfound') : null
  return (
    <>
      <Finder title="Search by pecuniary jurisdiction" limitLabel="Pecuniary Jurisdiction Limit" limits={CONSUMER_PECUNIARY_OPTIONS} limit={limit} onLimit={v => { setLimit(v); setStation('') }} needsStation={limit === 'upto1'} station={station} onStation={setStation} stations={model.stationOptions} result={result}
        missing={`“${station.trim()}” doesn't match a police station in any District Commission's jurisdiction. Check the spelling, or pick one from the list.`} onReset={() => { setLimit(null); setStation('') }} />
      <Text variant="heading">District Consumer Disputes Redressal Commissions, Delhi</Text>
      <List rows={model.districts} />
      {!!model.state && <><Text variant="heading">Delhi State Consumer Commission (SCDRC)</Text><Place row={model.state} /></>}
      {!!model.national && <><Text variant="heading">National Consumer Commission (NCDRC)</Text><Place row={model.national} /></>}
    </>
  )
}

const TYPES = [{ value: 'consumer', label: 'Consumer', icon: 'cart' }, { value: 'drt', label: 'DRT', icon: 'court' }, { value: 'civil', label: 'Civil Court', icon: 'scale' }, { value: 'criminal', label: 'Criminal', icon: 'lock' }]

export default function Jurisdiction() {
  const [type, setType] = usePersistedState('qa_jurisdiction_category', 'consumer', TYPES.map(t => t.value))
  return (
    <>
      <Chips options={TYPES} value={type} onChange={setType} />
      {type === 'consumer' && <Consumer />}
      {type === 'drt' && <Drt />}
      {['civil', 'criminal'].includes(type) && <Empty icon="pin-map" title={`${TYPES.find(t => t.value === type).label} jurisdiction data hasn't been added yet — check back soon.`} />}
    </>
  )
}
