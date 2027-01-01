import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { isFresh, restartIfExpired } from '../../components/ecourts/freshness'
import { DEFAULT_STATE, ECOURT_STATES } from '../../constants/ecourtStates'
import { useApp } from '../../context/AppContext'
import useEcourtOptions from '../../hooks/useEcourtOptions'
import useSessionState from '../../hooks/useSessionState'
import api from '../../services/api'
import { formatDate } from '../../utils/dateUtils'
import { dropResult, recentSaved, savedResult, saveResult } from '../../utils/ecourtSaved'
import { getErrorMessage } from '../../utils/errorMessages'
import { Button, Card, DateField, Empty, Input, Notice, Row, Segmented, Select, Text } from '../../ui'
import { CaptchaSheet, Choice, ResultRows, SavedNote, Working } from './parts'
import { Picks, SearchGuide } from './Shortcuts'

const EMPTY = { name: '', number: '', year: '', caseType: '', policeStation: '', act: '', section: '', status: 'Pending', mode: '1', barState: '', barCode: '', barYear: '' }
const NO_BOTH = ['act', 'caseType']
const WITH_STATUS = ['party', 'advocate', 'fir', 'act', 'caseType']
const YEAR = /^\d{4}$/

function missing(mode, f) {
  const name = f.name.trim().length < 3
  if (mode === 'party') return name ? 'Type at least 3 letters of the name' : YEAR.test(f.year) ? '' : 'Enter the registration year'
  if (mode === 'caseNumber') return !f.number.trim() ? 'Enter the case number' : YEAR.test(f.year) ? '' : 'Enter the year'
  if (mode === 'filingNumber') return !f.number.trim() ? 'Enter the filing number' : YEAR.test(f.year) ? '' : 'Enter the filing year'
  if (mode === 'caseType') return YEAR.test(f.year) ? '' : 'Enter the year'
  if (mode !== 'advocate') return ''
  if (f.mode === '1') return name ? 'Type at least 3 letters of the name' : ''
  if (!f.barState.trim()) return 'Enter the bar state code'
  if (!f.barCode.trim()) return 'Enter the bar number'
  if (!YEAR.test(f.barYear)) return 'Enter the bar year'
  return f.mode === '3' && !f.date ? 'Choose the case list date' : ''
}

export default function StatusSearch({ mode, onViewCase, onTop }) {
  const { currentUser } = useApp()
  const [place, setPlace] = useSessionState('ecs.status.place', { state: DEFAULT_STATE, district: '', complex: '', establishment: '' })
  const [fields, setFields] = useSessionState('ecs.status.fields', { ...EMPTY, date: formatDate(new Date()) })
  const [actQuery, setActQuery] = useSessionState('ecs.status.actQuery', '')
  const [actSearch, setActSearch] = useSessionState('ecs.status.actSearch', '')
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [captcha, setCaptcha] = useState(null)
  const [result, setResult] = useSessionState('ecs.status.result', null)
  const latest = useRef(0)
  const restart = useRef(null)
  const savedAs = useRef('')
  const asked = useRef(null)
  const { state, district, complex, establishment } = place
  const [, codes = '', flag = ''] = complex.split('@')
  const needsEstablishment = flag === 'Y' && codes !== ''
  const ready = !!complex && (!needsEstablishment || !!establishment)
  const location = { state, district, complex, establishment }
  const active = mode !== 'cnr'
  const districts = useEcourtOptions(active ? { type: 'districts', state } : null, attempt)
  const complexes = useEcourtOptions(district ? { type: 'complexes', state, district } : null, attempt)
  const establishments = useEcourtOptions(needsEstablishment ? { type: 'establishments', state, district, complex } : null, attempt)
  const caseTypes = useEcourtOptions(ready && (mode === 'caseNumber' || mode === 'caseType') ? { type: 'caseTypes', ...location } : null, attempt)
  const stations = useEcourtOptions(ready && mode === 'fir' ? { type: 'policeStations', ...location } : null, attempt)
  const acts = useEcourtOptions(ready && mode === 'act' ? { type: 'acts', ...location, search: actSearch } : null, attempt)
  const listError = [districts, complexes, establishments, caseTypes, stations, acts].map(l => l.error).find(Boolean)

  const cancel = () => { latest.current += 1; setBusy(false); setProblem(''); setCaptcha(null) }
  const reset = () => { cancel(); setResult(null) }
  useEffect(() => { if (result && !isFresh(result)) setResult(null) }, [])
  useEffect(() => {
    if (!active) return
    setFields(f => ({ ...f, status: NO_BOTH.includes(mode) && f.status === 'Both' ? 'Pending' : f.status }))
    if (!(result && result.mode === mode && isFresh(result))) reset()
  }, [mode])
  const move = change => { reset(); setPlace(p => ({ ...p, ...change })); setFields(f => ({ ...f, caseType: '', policeStation: '', act: '' })) }
  const set = key => value => { reset(); setFields(f => ({ ...f, [key]: value })) }

  async function run(call) {
    const id = ++latest.current
    setBusy(true)
    setProblem('')
    try {
      const answer = await restartIfExpired(await call(), restart.current)
      if (id !== latest.current) return
      if (answer.status === 'CAPTCHA') { setCaptcha(answer); return }
      setCaptcha(null)
      if (answer.status !== 'DONE') { setProblem(answer.message || 'This session expired, search again'); return }
      setResult({ ...answer, mode, at: Date.now() })
      if (answer.sections.length > 0) saveResult(currentUser?.id, savedAs.current, { sections: answer.sections, ...asked.current })
      else dropResult(currentUser?.id, savedAs.current)
    } catch (e) {
      if (id === latest.current) { setCaptcha(null); setProblem(getErrorMessage(e, 'Could not search eCourts')) }
    } finally {
      if (id === latest.current) setBusy(false)
    }
  }
  function submit() {
    if (busy) return
    const issue = !district || !ready ? 'Choose the district and court complex' : missing(mode, fields)
    if (issue) { setProblem(issue); return }
    reset()
    const named = (list, value) => list.rows.find(o => o.value === value)?.text || ''
    start({ type: mode, ...location, fields }, [named(complexes, complex), named(districts, district)].filter(Boolean))
  }
  function start(query, labels) {
    asked.current = { query, labels }
    restart.current = () => api.caseSearch.search(query)
    const dated = query.type === 'advocate' && query.fields.mode === '3'
    savedAs.current = `case.${JSON.stringify({ ...query, fields: { ...query.fields, date: dated ? query.fields.date : '' } })}`
    const before = savedResult(currentUser?.id, savedAs.current)
    if (before) setResult({ ...before, mode: query.type, stale: true, at: Date.now() })
    run(restart.current)
  }
  function again({ query, labels }) {
    const { type, fields: values, ...where } = query
    reset()
    setPlace(where)
    setFields(values)
    start(query, labels)
    onTop?.()
  }
  const searched = ({ type, fields: f }) => ({
    party: [f.name, f.year],
    caseNumber: [`Case ${f.number}`, f.year],
    filingNumber: [`Filing ${f.number}`, f.year],
    advocate: [f.mode === '1' ? f.name : `${f.barState}/${f.barCode}/${f.barYear}`, f.mode === '3' ? f.date : ''],
    fir: [f.number ? `FIR ${f.number}` : 'FIR search', f.year],
    act: [f.section ? `Section ${f.section}` : 'Act search'],
    caseType: ['Case type search', f.year],
  }[type] || []).filter(Boolean).join(' • ')
  const input = (key, label, props) => <Input key={key} label={label} value={fields[key]} onChange={set(key)} autoCorrect={false} {...props} />
  const digits = { keyboardType: 'number-pad' }
  const year = (key, label, required = true) => input(key, label, { ...digits, maxLength: 4, placeholder: 'YYYY', required })
  const caseType = <Choice label="Case type" value={fields.caseType} onChange={set('caseType')} list={caseTypes} placeholder="Select case type" disabled={!ready} />
  const shown = result && result.mode === mode ? result : null
  const total = shown ? shown.sections.reduce((n, s) => n + s.rows.length, 0) : 0
  const findAct = () => { set('act')(''); setActSearch(actQuery.trim()) }
  const idle = active && !captcha && !busy && !shown
  const recent = idle
    ? recentSaved(currentUser?.id, 'case.', 40).filter(item => item.query.type === mode).slice(0, 5).map(item => ({
        key: JSON.stringify(item.query), icon: 'search', title: searched(item.query),
        note: (item.labels || []).join(' • '), onPick: () => again(item),
      }))
    : []

  return (
    <View style={{ gap: 14 }}>
      <Card>
        <Select label="State" value={state} searchable options={ECOURT_STATES.map(([value, label]) => ({ value, label }))} onChange={v => move({ state: v, district: '', complex: '', establishment: '' })} />
        <Choice label="District" value={district} list={districts} placeholder="Select district" onChange={v => move({ district: v, complex: '', establishment: '' })} />
        <Choice label="Court complex" value={complex} list={complexes} placeholder="Select court complex" disabled={!district} onChange={v => move({ complex: v, establishment: '' })} />
        {needsEstablishment && <Choice label="Establishment" value={establishment} list={establishments} placeholder="Select establishment" onChange={v => move({ establishment: v })} />}
      </Card>
      <Card>
        {mode === 'party' && <>{input('name', 'Petitioner or respondent', { maxLength: 99, required: true })}{year('year', 'Registration year')}</>}
        {mode === 'caseNumber' && <>{caseType}{input('number', 'Case number', { ...digits, maxLength: 7, required: true })}{year('year', 'Year')}</>}
        {mode === 'filingNumber' && <>{input('number', 'Filing number', { ...digits, maxLength: 7, required: true })}{year('year', 'Filing year')}</>}
        {mode === 'advocate' && (
          <>
            <Segmented label="Search by" options={[{ value: '1', label: 'Name' }, { value: '2', label: 'Bar code' }, { value: '3', label: 'Date case list' }]} value={fields.mode} onChange={set('mode')} />
            {fields.mode === '1' ? input('name', 'Advocate name', { maxLength: 99, required: true }) : <>{input('barState', 'Bar state code', { maxLength: 6, placeholder: 'D', required: true, autoCapitalize: 'characters' })}{input('barCode', 'Bar number', { ...digits, maxLength: 8, required: true })}{year('barYear', 'Bar year')}</>}
            {fields.mode === '3' && <DateField label="Case list date" required value={fields.date} onChange={set('date')} clearable={false} />}
          </>
        )}
        {mode === 'fir' && <><Choice label="Police station" value={fields.policeStation} onChange={set('policeStation')} list={stations} placeholder="Select police station" disabled={!ready} />{input('number', 'FIR number', { maxLength: 15 })}{year('year', 'FIR year', false)}</>}
        {mode === 'act' && (
          <>
            <Row style={{ alignItems: 'flex-end' }}><View style={{ flex: 1 }}><Input label="Find act" value={actQuery} onChange={setActQuery} maxLength={100} onSubmitEditing={findAct} returnKeyType="search" /></View><Button title="Find" disabled={!ready} onPress={findAct} /></Row>
            <Choice label="Act type" value={fields.act} onChange={set('act')} list={acts} placeholder="Select act" disabled={!ready} />
            {input('section', 'Under section', { maxLength: 15 })}
          </>
        )}
        {mode === 'caseType' && <>{caseType}{year('year', 'Year')}</>}
        {WITH_STATUS.includes(mode) && !(mode === 'advocate' && fields.mode === '3') && <Segmented label="Case status" options={NO_BOTH.includes(mode) ? ['Pending', 'Disposed'] : ['Pending', 'Disposed', 'Both']} value={fields.status} onChange={set('status')} />}
      </Card>
      {problem || listError ? <Notice tone="error" action={listError ? 'Try again' : ''} onAction={() => setAttempt(a => a + 1)}>{problem || listError}</Notice>
        : busy && !shown ? <Working>Fetching from eCourts, this can take a few seconds…</Working> : null}
      <Button kind="gold" icon="search" title={busy ? 'Fetching…' : 'Search cases'} busy={busy} onPress={submit} />
      {captcha && <CaptchaSheet image={captcha.captchaImage} message={captcha.message} busy={busy} onSubmit={text => run(() => api.caseSearch.answer(captcha.sessionId, text))} onRefresh={() => run(() => api.caseSearch.refresh(captcha.sessionId))} onCancel={cancel} />}
      {!!shown && <SavedNote item={shown} working={busy} captcha={!!captcha} />}
      {!!shown && (total ? (
        <>
          <Text variant="title">Results ({total} {total === 1 ? 'case' : 'cases'})</Text>
          {shown.sections.map((s, i) => <ResultRows key={i} section={s} resetKey={`${mode}-${shown.at}`} onViewCase={onViewCase} />)}
        </>
      ) : !busy && <Empty icon="search" title={shown.message || 'No case matches this search'} />)}
      {idle && <><Picks title="Recent searches" items={recent} /><SearchGuide mode={mode} /></>}
    </View>
  )
}
