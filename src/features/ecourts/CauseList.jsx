import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { isFresh, restartIfExpired } from '../../components/ecourts/freshness'
import { useApp } from '../../context/AppContext'
import useSessionState from '../../hooks/useSessionState'
import api from '../../services/api'
import { formatDate } from '../../utils/dateUtils'
import { dropResult, recentSaved, savedList, savedResult, saveList, saveResult } from '../../utils/ecourtSaved'
import { hearingPlaces } from '../../utils/hearingPlaces'
import { getErrorMessage } from '../../utils/errorMessages'
import { Button, Card, DateField, Empty, Notice, Row, SearchBar, Segmented, Text, Select } from '../../ui'
import { CaptchaSheet, Choice, ResultRows, SavedNote, Working } from './parts'
import { Picks, SearchGuide } from './Shortcuts'
import { isNamedAfter } from '../../constants/courts'

const LABEL = { civ: 'Civil', cri: 'Criminal' }
const KINDS = ['civ', 'cri']
const WAIT = 45 * 1000
const FETCHED = 'internyay_causelist_fetched'
const EMPTY = { state: '', district: '', complex: '', court: '', complexName: '', courtName: '' }
const CRIMINAL = /magistrate|sessions|\bmm\b|\bacmm\b|jmfc|pocso|ndps|special judge|cbi|\bpc act\b/i
const listKey = (q, kind) => `list.${q.district}|${q.complex}|${q.court}|${q.date}|${kind}`
const rowsIn = list => list.sections.reduce((n, s) => n + s.rows.length, 0)

function inTime(request) {
  let timer
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('The court website is taking too long to answer. Press Try again.')), WAIT) })
  return Promise.race([request, late]).finally(() => clearTimeout(timer))
}

function useList(key, fetch, attempt, onProblem, emptyText) {
  const [state, setState] = useState({ key: '', rows: [], fetching: false })
  useEffect(() => {
    if (!key) { setState({ key: '', rows: [], fetching: false }); return undefined }
    let live = true
    const before = savedList(key)
    setState({ key, rows: before || [], fetching: true })
    fetch().then(r => {
      if (!live) return
      const rows = Array.isArray(r) ? r : []
      saveList(key, rows)
      setState({ key, rows, fetching: false })
      onProblem(rows.length === 0 ? emptyText : '', false)
    }).catch(e => {
      if (!live) return
      setState(s => ({ ...s, fetching: false }))
      if (!before) onProblem(getErrorMessage(e, e?.message || 'Could not reach the court website'), true)
    })
    return () => { live = false }
  }, [key, attempt])
  const rows = state.key === key ? state.rows : []
  return { rows, fetching: state.fetching, loading: state.fetching && rows.length === 0 }
}

export default function CauseList({ onViewCase, onTop }) {
  const { currentUser, cases } = useApp()
  const [pick, setPick] = useSessionState('ecs.cause.pick', EMPTY)
  const [date, setDate] = useSessionState('ecs.cause.date', formatDate(new Date()))
  const [kind, setKind] = useSessionState('ecs.cause.kind', 'auto')
  const [pending, setPending] = useState(0)
  const [problem, setProblem] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  const [captchas, setCaptchas] = useState([])
  const [lists, setLists] = useSessionState('ecs.cause.lists', [])
  const [filter, setFilter] = useSessionState('ecs.cause.filter', '')
  const job = useRef({ id: 0, query: null, saved: {}, abort: new AbortController() })
  const busy = pending > 0
  const captcha = captchas[0]
  const report = (text, isFailure) => { setFailed(isFailure); if (text) setProblem(text) }
  const districts = useList('districts', () => api.causeSearch.districts(), attempt, report, '')
  const complexes = useList(pick.district ? `complexes.${pick.district}` : '', () => inTime(api.causeSearch.complexes(pick.district)), attempt, report, 'This district website lists no court complex right now')
  const courts = useList(pick.district && pick.complex ? `courts.${pick.district}.${pick.complex}` : '', () => inTime(api.causeSearch.courts(pick.district, pick.complex)), attempt, report, 'No court is listed in this court complex')
  const courtName = courts.rows.find(x => x.value === pick.court)?.text || pick.courtName

  useEffect(() => {
    if (lists.some(l => !isFresh(l))) { setLists([]); setFilter(''); return }
    lists.filter(l => l.more).forEach(l => loadRest(job.current.id, l.kind, l.sessionId))
  }, [])
  useEffect(() => { if (pick.district && pick.court) api.causeSearch.prepare(pick.district).catch(() => {}) }, [pick.district, pick.court, date])
  useEffect(() => { if (complexes.rows.length === 1 && !pick.complex) setPick(p => ({ ...p, complex: complexes.rows[0].value })) }, [complexes.rows, pick.complex])
  function follow(rows, field, nameField) {
    const value = pick[field]
    if (!value || rows.length === 0) return
    const hit = rows.find(o => o.value === value) || rows.find(o => o.text === pick[nameField])
    const next = hit ? { [field]: hit.value, [nameField]: hit.text } : { [field]: '', [nameField]: '' }
    if (next[field] !== value || next[nameField] !== pick[nameField]) setPick(p => ({ ...p, ...next }))
  }
  useEffect(() => { follow(complexes.rows, 'complex', 'complexName') }, [complexes.rows, pick.complex])
  useEffect(() => { follow(courts.rows, 'court', 'courtName') }, [courts.rows, pick.court])

  function stop() {
    job.current.abort.abort()
    job.current = { id: job.current.id + 1, query: null, saved: {}, abort: new AbortController() }
    setPending(0)
    setCaptchas([])
    setProblem('')
  }
  const reset = () => { stop(); setLists([]); setFilter('') }
  function cancel() {
    stop()
    lists.filter(l => l.more).forEach(l => loadRest(job.current.id, l.kind, l.sessionId))
  }
  function keep(key, sections, message, query, court) {
    if (!key) return
    if (sections.some(s => s.rows.length > 0)) saveResult(currentUser?.id, key, { sections, message, query, court })
    else dropResult(currentUser?.id, key)
  }
  async function loadRest(id, which, sessionId) {
    const update = change => { if (id === job.current.id) setLists(all => all.map(l => (l.kind === which ? { ...l, ...change(l) } : l))) }
    const lost = l => ({ more: false, partial: !l.stale })
    try {
      const answer = await api.causeSearch.rest(sessionId, job.current.abort.signal)
      if (answer.status !== 'DONE') { update(lost); return }
      update(l => { keep(l.key, answer.sections, answer.message, l.query, l.court); return { sections: answer.sections, message: answer.message, more: false, stale: false, at: Date.now() } })
    } catch {
      update(lost)
    }
  }
  const choose = change => { reset(); setPick(p => ({ ...p, ...change })) }
  async function run(which, call) {
    const { id, query, court, auto, saved, abort: { signal } } = job.current
    setPending(n => n + 1)
    try {
      const answer = await restartIfExpired(await call(signal), () => api.causeSearch.search({ ...query, kind: which }, signal))
      if (id !== job.current.id) return
      const others = all => all.filter(x => x.kind !== which)
      if (answer.status === 'CAPTCHA') {
        setCaptchas(all => (all.some(x => x.kind === which) ? all.map(x => (x.kind === which ? { ...answer, kind: which } : x)) : [...all, { ...answer, kind: which }]))
        return
      }
      setCaptchas(others)
      if (answer.status !== 'DONE') { setProblem(answer.message || 'This session expired, search again'); return }
      localStorage.setItem(FETCHED, '1')
      const before = saved[which]
      let done = { at: Date.now(), court, query, kind: which, key: listKey(query, which), auto, message: answer.message, sections: answer.sections || [], sessionId: answer.sessionId, more: !!answer.more }
      if (done.more && before) done = { ...before, sessionId: done.sessionId, more: true }
      else if (!done.more) keep(done.key, done.sections, done.message, query, court)
      setLists(all => [...others(all), done].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind)))
      if (done.more) loadRest(id, which, done.sessionId)
    } catch (e) {
      if (id !== job.current.id) return
      setCaptchas(all => all.filter(x => x.kind !== which))
      setProblem(getErrorMessage(e, `Could not read the ${LABEL[which].toLowerCase()} list`))
    } finally {
      if (id === job.current.id) setPending(n => n - 1)
    }
  }
  function search() {
    if (busy) return
    if (!pick.district || !pick.complex || !pick.court || !date) { setProblem('Choose the district, court complex, court and date'); return }
    start({ ...pick, date }, courtName)
  }
  function start(query, court) {
    reset()
    const one = KINDS.includes(kind)
    const wanted = one ? [kind] : CRIMINAL.test(court || '') ? ['cri', 'civ'] : KINDS
    Object.assign(job.current, { auto: !one, query, court })
    wanted.forEach(k => {
      const key = listKey(query, k)
      const hit = savedResult(currentUser?.id, key)
      if (hit) job.current.saved[k] = { ...hit, key, kind: k, court, query, auto: !one, stale: true, more: false, at: Date.now() }
    })
    const { saved } = job.current
    setLists(KINDS.map(k => saved[k]).filter(Boolean))
    wanted.forEach(k => run(k, signal => api.causeSearch.search({ ...query, kind: k }, signal)))
  }
  function again({ query, court }) {
    const { date: on, ...where } = query
    setPick(where)
    setDate(on)
    start(query, court)
    onTop?.()
  }
  const answer = call => { setProblem(''); run(captcha.kind, call) }
  const q = filter.trim().toLowerCase()
  const matching = rows => (q ? rows.filter(r => r.cells.join(' ').toLowerCase().includes(q)) : rows)
  const stateList = [...new Set(districts.rows.map(d => d.state).filter(Boolean))]
  const state = districts.rows.find(d => d.district === pick.district)?.state || pick.state || ''
  const districtLabel = d => (isNamedAfter(d.court, d.district) ? d.district : `${d.district} (${d.court}${d.district === 'New Delhi' ? ', Rouse Avenue' : ''})`)
  const districtRows = districts.rows.filter(d => !state || d.state === state).map(d => ({ value: d.district, text: districtLabel(d) }))
  const withChosen = (list, value, name) => (value && !list.rows.some(o => o.value === value) ? { ...list, rows: [{ value, text: name || (list.fetching ? 'Loading…' : 'Select it again') }, ...list.rows] } : list)
  const waiting = busy || complexes.loading || courts.loading
  const idle = !captcha && !busy && lists.length === 0
  const onDay = iso => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
  const hearings = !idle ? [] : hearingPlaces(cases, districts.rows, formatDate(new Date()), 6).map(h => ({
    key: h.key, icon: 'calendar', title: `${onDay(h.date)} • ${h.name}`, note: h.note,
    onPick: () => { choose({ state: h.state, district: h.district, complex: '', court: '', complexName: '', courtName: '' }); setDate(h.date); onTop?.() },
  }))
  const opened = !idle ? [] : recentSaved(currentUser?.id, 'list.', 12)
    .filter((item, i, all) => all.findIndex(o => o.query.court === item.query.court && o.query.date === item.query.date) === i)
    .slice(0, 5)
    .map(item => ({
      key: `${item.query.district}|${item.query.court}|${item.query.date}`, icon: 'court', title: item.court || item.query.courtName || 'Cause list',
      note: `${item.query.district} • ${onDay(item.query.date)}`, onPick: () => again(item),
    }))
  return (
    <View style={{ gap: 14 }}>
      <Card>
        {stateList.length > 1 && <Select label="State" value={state} placeholder="Select State" options={stateList} onChange={v => choose({ state: v, district: '', complex: '', court: '', complexName: '', courtName: '' })} />}
        <Choice label="District" value={pick.district} list={{ ...districts, rows: districtRows }} placeholder="Select district" onChange={v => choose({ district: v, complex: '', court: '' })} />
        <Choice label="Court complex" value={pick.complex} list={withChosen(complexes, pick.complex, pick.complexName)} placeholder="Select court complex" disabled={!pick.district} onChange={v => choose({ complex: v, court: '' })} />
        <Choice label="Court / Judge" value={pick.court} list={withChosen(courts, pick.court, pick.courtName)} placeholder="Select judge" disabled={!pick.complex} onChange={v => choose({ court: v })} />
        <DateField label="Date" value={date} clearable={false} onChange={v => { reset(); setDate(v) }} />
        <Segmented label="List" options={[{ value: 'auto', label: 'Auto' }, { value: 'both', label: 'Both' }, { value: 'civ', label: 'Civil' }, { value: 'cri', label: 'Criminal' }]} value={kind} onChange={v => { reset(); setKind(v) }} />
      </Card>
      {problem ? <Notice tone="error" action={failed ? 'Try again' : ''} onAction={() => { setProblem(''); setFailed(false); setAttempt(a => a + 1) }}>{problem}</Notice>
        : !!waiting && <Working>{localStorage.getItem(FETCHED) === '1' ? 'Fetching from the court website…' : 'Fetching from the court website, this can take up to a minute the first time…'}</Working>}
      <Row>
        {busy && <Button fill title="Cancel" onPress={cancel} />}
        <Button fill kind="gold" icon="court" title={busy ? 'Fetching…' : 'Show cause list'} busy={busy} onPress={search} />
      </Row>
      {!!captcha && (
        <CaptchaSheet key={captcha.kind} image={captcha.captchaImage} message={captcha.message} busy={busy} note={`The court website needs it for the ${LABEL[captcha.kind].toLowerCase()} list.`}
          onSubmit={text => answer(signal => api.causeSearch.answer(captcha.sessionId, text, signal))} onRefresh={() => answer(signal => api.causeSearch.refresh(captcha.sessionId, signal))} onCancel={cancel} />
      )}
      {idle && (
        <>
          <Picks title="Your upcoming hearings" items={hearings} />
          <Picks title="Recently opened cause lists" items={opened} />
          <SearchGuide mode="list" />
        </>
      )}
      {lists.some(l => rowsIn(l) > 0) && <><Text variant="heading">{courtName || lists[0]?.court}</Text><SearchBar value={filter} onChange={setFilter} placeholder="Search by case number, party or advocate" /></>}
      {!busy && !captcha && lists.length > 0 && lists.every(l => l.auto && !l.more && rowsIn(l) === 0) && <Empty icon="court" title="No cases are listed for this court on this date" />}
      {lists.map(l => {
        const total = rowsIn(l)
        if (l.auto && total === 0 && !l.more) return null
        const shown = l.sections.map(s => ({ ...s, rows: matching(s.rows) })).filter(s => s.rows.length > 0)
        return (
          <View key={l.kind} style={{ gap: 12 }}>
            <Text variant="title">{LABEL[l.kind]} list ({total} {total === 1 ? 'case' : 'cases'})</Text>
            {!!l.more && !l.stale && <Working>Fetching more…</Working>}
            <SavedNote item={l} working={busy || l.more} captcha={captchas.some(x => x.kind === l.kind)} />
            {!!l.message && <Text>{l.message}</Text>}
            {!!l.partial && <Notice tone="warn">Only part of this list could be loaded. Show the cause list again.</Notice>}
            {total > 0 && !l.more && !!q && shown.length === 0 && <Text>No match in this list</Text>}
            {shown.map((s, i) => <ResultRows key={i} section={s} resetKey={`${l.at}-${q}`} onViewCase={onViewCase} />)}
          </View>
        )
      })}
    </View>
  )
}
