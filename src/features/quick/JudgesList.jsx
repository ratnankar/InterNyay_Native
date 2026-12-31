import { useEffect, useMemo } from 'react'
import { View } from 'react-native'
import { isHighCourt, isOwnDistrict, useCourtSelection } from '../../constants/courts'
import useGroupedSeeMore from '../../hooks/useGroupedSeeMore'
import usePersistedState from '../../hooks/usePersistedState'
import useSessionState from '../../hooks/useSessionState'
import api from '../../services/api'
import { nameSearchMatches, sameJudge } from '../../utils/judgeMatch'
import { Button, Chip, Columns, Empty, Icon, makeStyles, Notice, Press, Row, SearchBar, SeeMore, Skeleton, Text, Toolbar, useColors } from '../../ui'
import JudgeCard from './JudgeCard'
import { courtKey, districtKey, placeKey, sortByPlace } from './judgeOrder'
import { CourtFilter, DistrictPdf, placeParams, useLoader } from './shared'

const useStyles = makeStyles(c => ({
  head: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 34, paddingHorizontal: 13, borderRadius: 12 },
  court: { backgroundColor: c.ink },
  district: { backgroundColor: c.surface2 },
  place: { borderBottomWidth: 1, borderBottomColor: c.gold, borderRadius: 0, paddingHorizontal: 4 },
}))

function Head({ level, title, count, open, onPress }) {
  const s = useStyles()
  const c = useColors()
  const color = level === 'court' ? '#fff' : c.text
  return (
    <Press style={[s.head, s[level]]} scale={0.99} onPress={onPress} state={{ expanded: open }} label={`${title}, ${count}`}>
      <Text variant={level === 'place' ? 'strong' : 'subheading'} color={color} style={{ flex: 1 }}>{title}</Text>
      <Text variant="smallStrong" color={level === 'court' ? '#e6cf83' : c.goldText}>{count}</Text>
      <Icon name={open ? 'chevron-down' : 'chevron-right'} size={16} color={level === 'court' ? '#fff' : c.muted} />
    </Press>
  )
}

function groupJudges(list) {
  const out = []
  list.forEach(j => {
    const last = out[out.length - 1]
    if (last && last.key === placeKey(j)) last.items.push(j)
    else out.push({ key: placeKey(j), court: courtKey(j), district: j.district || '', districtId: districtKey(j), building: (j.building || '').trim(), items: [j] })
  })
  return out
}

export function JudgeGroups({ judges, courtLevel, districtLevel, searching, stateKey, resetKey, renderCard, emptyLabel = 'Court not stated' }) {
  const [closedList, setClosed] = useSessionState(stateKey, [])
  const closed = useMemo(() => new Set(closedList), [closedList])
  const counts = useMemo(() => {
    const m = new Map()
    judges.forEach(j => [`c:${courtKey(j)}`, `d:${districtKey(j)}`, `p:${placeKey(j)}`].forEach(k => m.set(k, (m.get(k) || 0) + 1)))
    return m
  }, [judges])
  const isOpen = key => searching || !closed.has(key)
  const toggle = key => setClosed(l => (l.includes(key) ? l.filter(k => k !== key) : [...l, key]))
  const withDistrict = (court, district) => districtLevel && district && !isOwnDistrict(court, district)
  const isClosed = j => !searching && ((courtLevel && closed.has(`c:${courtKey(j)}`)) || (withDistrict(j.court, j.district) && closed.has(`d:${districtKey(j)}`)) || (!!(j.building || '').trim() && closed.has(`p:${placeKey(j)}`)))
  const { shown, remaining, showMore } = useGroupedSeeMore(judges, { runOf: placeKey, isClosed, step: 24, resetKey })
  const anyOpen = [...counts.keys()].some(k => !closed.has(k))
  let court = null
  let district = null
  return (
    <View style={{ gap: 12 }}>
      {!searching && <Button small kind="ghost" title={anyOpen ? 'Collapse all' : 'Expand all'} style={{ alignSelf: 'flex-end' }} onPress={() => setClosed(anyOpen ? [...counts.keys()] : [])} />}
      {groupJudges(shown).map(g => {
        const newCourt = courtLevel && court !== g.court
        const newDistrict = district !== g.districtId
        court = g.court
        district = g.districtId
        const c = `c:${g.court}`
        const d = `d:${g.districtId}`
        const p = `p:${g.key}`
        const courtOpen = !courtLevel || isOpen(c)
        const hasDistrict = withDistrict(g.court, g.district)
        const districtOpen = !hasDistrict || isOpen(d)
        const heads = [
          newCourt && <Head key="c" level="court" title={!g.court ? emptyLabel : isHighCourt(g.court) ? g.court : `${g.court} Court`} count={counts.get(c)} open={courtOpen} onPress={() => toggle(c)} />,
          courtOpen && newDistrict && hasDistrict && <Head key="d" level="district" title={`${g.district} District`} count={counts.get(d)} open={districtOpen} onPress={() => toggle(d)} />,
          courtOpen && districtOpen && !!g.building && <Head key="p" level="place" title={g.building} count={counts.get(p)} open={isOpen(p)} onPress={() => toggle(p)} />,
        ].filter(Boolean)
        const show = courtOpen && districtOpen && (!g.building || isOpen(p))
        if (!heads.length && !show) return null
        return <View key={g.key} style={{ gap: 12 }}>{heads}{!!show && <Columns>{g.items.map(renderCard)}</Columns>}</View>
      })}
      <SeeMore remaining={remaining} onPress={showMore} />
    </View>
  )
}

export default function JudgesList({ jump }) {
  const { court, setCourt, district, setDistrict, ready } = useCourtSelection('qa_judges')
  const [query, setQuery] = useSessionState('qa_judges_query', jump || '')
  const [vacantOnly, setVacantOnly] = usePersistedState('qa_judges_vacant_only', false, v => typeof v === 'boolean')
  useEffect(() => { if (jump) { setCourt('All', false); setDistrict('All', false); setQuery(jump) } }, [jump])
  const { data: judges, loading, error, load } = useLoader(() => api.judgesList.list(placeParams(court, district)), [court, district], ready, "We couldn't load the judges list. Please try again.")
  const vacant = judges.filter(j => j.vacant).length
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const pool = sortByPlace(vacantOnly ? judges.filter(j => j.vacant) : judges)
    if (!q) return pool
    if (jump && query === jump) return pool.filter(j => !j.vacant && sameJudge(jump, j.name))
    return pool.filter(j => [j.vacant ? 'vacant no judge' : j.name, j.designation, j.courtRoomNo, j.building, j.floor, j.jurisdiction, j.courtReaderName, j.courtEmail, j.vcMeetingId, j.courtCode].some(v => String(v || '').toLowerCase().includes(q)) || (!j.vacant && nameSearchMatches(query, j.name)))
  }, [judges, query, vacantOnly, jump])
  return (
    <>
      <CourtFilter court={court} setCourt={setCourt} district={district} setDistrict={setDistrict} withAll />
      <DistrictPdf section="JUDGES_LIST" district={district} />
      <Toolbar><SearchBar value={query} onChange={setQuery} placeholder="Search by name, designation, court or jurisdiction" /></Toolbar>
      {!!(vacant > 0 || vacantOnly) && <Row><Chip label="Vacant courts" count={vacant} active={vacantOnly} onPress={() => setVacantOnly(v => !v)} /></Row>}
      {loading ? <Skeleton count={3} height={150} /> : error ? <Notice tone="error" action="Retry" onAction={() => load()}>{error}</Notice> : visible.length === 0 ? <Empty icon="scale" title="No judges found." />
        : <JudgeGroups judges={visible} courtLevel={court === 'All'} districtLevel={district === 'All'} searching={!!query.trim()} stateKey="quick_judges_closed" resetKey={`${court}|${district}|${query}|${vacantOnly}`} renderCard={j => <JudgeCard key={j.id} judge={j} />} />}
    </>
  )
}
