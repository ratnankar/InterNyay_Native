import { useEffect, useMemo } from 'react'
import { Linking, View } from 'react-native'
import usePersistedState from '../../hooks/usePersistedState'
import usePoliceDirectory from '../../hooks/usePoliceDirectory'
import useSeeMore from '../../hooks/useSeeMore'
import useSessionState from '../../hooks/useSessionState'
import { buildSourceNote, buildStationIndex, districtOptions, searchStations } from '../../utils/policeDirectory'
import { Badge, Divider, Empty, LinkText, Notice, Row, SearchBar, Section, SeeMore, Select, Skeleton, Text, Toolbar, useColors } from '../../ui'

function Line({ label, value, href }) {
  const c = useColors()
  if (!value || value === '—') return null
  return <Row style={{ alignItems: 'flex-start' }} gap={10}><Text variant="small" style={{ width: 58 }}>{label}</Text><Text style={{ flex: 1 }} color={href ? c.onhold : c.text} selectable={!href} accessibilityRole={href ? 'link' : undefined} onPress={href ? () => Linking.openURL(href) : undefined}>{value}</Text></Row>
}

const phone = v => (v ? `tel:${String(v).split(/[·/,]/)[0].replace(/\s/g, '')}` : '')

function Officer({ badge, color, title, address, addressLabel = 'Office', tel, email, note }) {
  return (
    <View style={{ gap: 6 }}>
      <Row wrap gap={8}><Badge label={badge} color={color} /><Text variant="strong" style={{ flexShrink: 1 }}>{title}</Text></Row>
      <Line label={addressLabel} value={address} />
      <Line label="Phone" value={tel} href={phone(tel)} />
      <Line label="E-mail" value={email} href={email && `mailto:${email}`} />
      {!!note && <LinkText text={note} />}
      <Divider />
    </View>
  )
}

const office = o => ({ title: o.post, address: o.address, tel: o.phone, email: o.email })

export default function Police() {
  const { directory, loading, error, reload } = usePoliceDirectory()
  const [query, setQuery] = useSessionState('qa_police_query', '')
  const [district, setDistrict] = usePersistedState('qa_police_district', 'all')
  const [open, setOpen] = useSessionState('qa_police_open', null)
  const index = useMemo(() => buildStationIndex(directory), [directory])
  const options = useMemo(() => districtOptions(directory), [directory])
  const results = useMemo(() => searchStations(index, query, district), [index, query, district])
  useEffect(() => { if (directory && district !== 'all' && !options.some(o => o.id === district)) setDistrict('all') }, [directory, options, district])
  const { visible, remaining, showMore } = useSeeMore(results, `${query}|${district}`, 30)
  if (!directory) return error ? <Notice tone="error" action="Retry" onAction={reload}>{error}</Notice> : loading ? <Skeleton count={4} height={66} /> : <Empty icon="shield" title="No police directory available." />
  if (index.length === 0) return <Empty icon="shield" title="The police directory is empty." note="An administrator can add police stations from Admin → Police Directory." />
  const hq = directory.cawHeadquarter
  return (
    <>
      <Toolbar><SearchBar value={query} onChange={v => { setQuery(v); setOpen(null) }} placeholder="Police station — Saket, Kalkaji, 110017" /></Toolbar>
      <Select compact title="District" icon="pin-map" value={district} onChange={v => { setDistrict(v); setOpen(null) }} options={options.map(o => ({ value: o.id, label: o.name }))} />
      <Text variant="small">{results.length} police station{results.length !== 1 ? 's' : ''}{query ? ` matching “${query}”` : ''}</Text>
      {results.length === 0 && <Empty icon="shield" title="No police station matches that search." />}
      {visible.map(e => (
        <Section key={e.key} icon="shield" title={`PS ${e.station}`} summary={`${e.district} District · ${e.subDivision} Sub-Division`} open={open === e.key} onToggle={() => setOpen(open === e.key ? null : e.key)}>
          {!!(e.stationAddress || e.stationPin || e.stationPhone || e.stationEmail) && <Officer badge="SHO" color="#0F6E56" title={`SHO, Police Station ${e.station}`} addressLabel="Address" address={[e.stationAddress, e.stationPin && `Delhi – ${e.stationPin}`].filter(Boolean).join(', ')} tel={e.stationPhone} email={e.stationEmail} />}
          <Officer badge="DCP" color="#2B6CB0" {...office(e.dcp)} />
          {e.addlDcp.map(a => <Officer key={a.post} badge="Additional DCP" {...office(a)} />)}
          <Officer badge="ACP" color="#8a6b1c" {...office(e.acp)} />
          <Officer badge="CAW" color="#C2185B" {...office(e.caw)} />
          {!!(hq?.post || hq?.address) && <Officer badge="CAW HQ" color="#C2185B" title={hq.post} address={hq.address} note={hq.note} />}
          <Text variant="small">{e.district} District · {e.range} · District HQ: {e.hq}</Text>
        </Section>
      ))}
      <SeeMore remaining={remaining} onPress={showMore} />
      <Text variant="small">{buildSourceNote(directory)}</Text>
    </>
  )
}
