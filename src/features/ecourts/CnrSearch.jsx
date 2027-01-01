import { useEffect, useMemo, useRef, useState } from 'react'
import { View } from 'react-native'
import { router } from 'expo-router'
import { isMiscCaseNo } from '../../components/misc/miscUtils'
import { isFresh, restartIfExpired } from '../../components/ecourts/freshness'
import { useApp } from '../../context/AppContext'
import useSeeMore from '../../hooks/useSeeMore'
import useSessionState from '../../hooks/useSessionState'
import { downloadFile, releaseFile } from '../../platform/files'
import api from '../../services/api'
import { copyText } from '../../utils/clipboard'
import { formatDate, formatDay } from '../../utils/dateUtils'
import { recentCases, savedResult, saveResult } from '../../utils/ecourtSaved'
import { getErrorMessage } from '../../utils/errorMessages'
import { cleanCnr } from '../../utils/text'
import { Badge, Button, ButtonRow, Card, Divider, IconButton, InfoGrid, Input, Notice, Row, SeeMore, Section, Text } from '../../ui'
import AddApplication from '../misc/AddApplication'
import { CaptchaSheet, SavedNote, Working } from './parts'
import { Picks, SearchGuide } from './Shortcuts'
import { isClosedCase } from '../../constants/data'

const dash = v => (v == null || String(v).trim() === '' ? '—' : v)
const caseName = ({ petitioners, respondents, caseNo, cnr }) => (petitioners?.[0] || respondents?.[0] ? `${petitioners?.[0] || '…'} v. ${respondents?.[0] || '…'}` : caseNo || cnr)
const orderWord = o => (o.kind === 'FINAL' ? 'Judgment' : 'Order')
const orderName = o => `${orderWord(o).toLowerCase()}-${o.number}.pdf`

function History({ rows }) {
  const { visible, remaining, showMore } = useSeeMore(rows, 'history', 20)
  return (
    <>
      {rows.length === 0 && <Text variant="small">No hearings on record.</Text>}
      {visible.map((h, i) => (
        <View key={i} style={{ gap: 9 }}>
          <InfoGrid columns={2} rows={[{ label: 'Business on', value: formatDay(h.businessOn) || '—' }, { label: 'Next date', value: formatDay(h.hearingDate) || '—' }, { label: 'Purpose', value: h.purpose || '—' }, { label: 'Judge', value: h.judge || '—' }]} />
          <Divider />
        </View>
      ))}
      <SeeMore remaining={remaining} onPress={showMore} />
    </>
  )
}

function Party({ title, names, advocates }) {
  return <Card><Text variant="label">{title}</Text><Text variant="strong">{dash((names || []).join(', '))}</Text><Text variant="small">Advocate: {dash((advocates || []).join(', '))}</Text></Card>
}

export default function CnrSearch({ picked, onBack, onTop }) {
  const { currentUser, cases, openAddFetchedCase, addToast, setDocPreview } = useApp()
  const [adding, setAdding] = useState(null)
  const [cnr, setCnr] = useSessionState('ecs.cnr.input', '')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [captcha, setCaptcha] = useState(null)
  const [result, setResult] = useSessionState('ecs.cnr.result', null)
  const [origin, setOrigin] = useSessionState('ecs.cnr.origin', null)
  const [fetching, setFetching] = useState('')
  const latest = useRef(0)
  const restart = useRef(null)

  function show(answer) {
    if (answer.status === 'CAPTCHA') { setCaptcha(answer); return }
    setCaptcha(null)
    if (answer.status !== 'DONE') { setProblem(answer.message || 'This session expired, search again'); return }
    setResult({ ...answer, at: Date.now() })
    if (answer.detail?.cnr) saveResult(currentUser?.id, `cnr.${cleanCnr(answer.detail.cnr)}`, { detail: answer.detail, view: answer.view && { ...answer.view, existingCaseId: null, existingMisc: false } })
  }
  async function run(call) {
    const id = ++latest.current
    setBusy(true)
    setProblem('')
    try {
      const answer = await restartIfExpired(await call(), restart.current)
      if (id === latest.current) show(answer)
    } catch (e) {
      if (id === latest.current) { setCaptcha(null); setProblem(getErrorMessage(e, 'Could not read the case from eCourts')) }
    } finally {
      if (id === latest.current) setBusy(false)
    }
  }
  function search(raw) {
    const value = cleanCnr(raw)
    setResult(null)
    setCaptcha(null)
    if (!/^[A-Z0-9]{16}$/.test(value)) { latest.current += 1; setBusy(false); setProblem('Enter the 16-character CNR number'); return }
    const before = savedResult(currentUser?.id, `cnr.${value}`)
    if (before) setResult({ ...before, stale: true, at: Date.now() })
    restart.current = () => api.cases.cnrStart(value, true)
    run(restart.current)
  }
  useEffect(() => { if (result && !isFresh(result)) { setResult(null); setOrigin(null) } }, [])
  useEffect(() => {
    if (!picked) return
    setOrigin(picked.back || null)
    setCnr(picked.cnr)
    search(picked.cnr)
  }, [picked])

  const d = result?.detail
  const recent = useMemo(() => (d ? [] : recentCases(currentUser?.id)), [d, currentUser?.id])
  const view = result?.view
  const stale = !!result?.stale
  const mine = d && (cases || []).find(c => cleanCnr(c.cnrNo) === cleanCnr(d.cnr))
  const existing = mine?.id ?? view?.existingCaseId
  const orders = useMemo(() => [...(view?.orders || [])].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || b.number - a.number), [view])
  const misc = isMiscCaseNo(d?.caseNo)
  const choose = value => { setOrigin(null); setCnr(value); search(value); onTop?.() }
  const today = formatDate(new Date())
  const upcoming = item => (item.nextHearing && item.nextHearing >= today ? item.nextHearing : '9999')
  const searched = new Set(recent.map(item => cleanCnr(item.cnr)))
  const yourCases = (cases || [])
    .filter(item => item.cnrNo && !isClosedCase(item) && !searched.has(cleanCnr(item.cnrNo)))
    .sort((a, b) => upcoming(a).localeCompare(upcoming(b)))
    .slice(0, 6)
    .map(item => ({
      key: item.id, icon: 'folder', title: item.title || item.caseNo || item.cnrNo,
      note: [item.cnrNo, item.nextHearing && `${item.nextHearing >= today ? 'Next hearing' : 'Last date'} ${formatDay(item.nextHearing)}`].filter(Boolean).join(' • '),
      onPick: () => choose(item.cnrNo),
    }))
  function add(asApplication) {
    if (!isFresh(result)) {
      addToast('This result is old. Searching again so the hearing history is saved with the case.', 'error')
      search(d.cnr)
      return
    }
    if (asApplication) setAdding({ detail: d, token: result.sessionId })
    else openAddFetchedCase(d, result.sessionId)
  }
  function applicationAdded(app) {
    setAdding(null)
    setResult(r => r && ({ ...r, view: { ...r.view, existingCaseId: app.caseId, existingMisc: true } }))
    router.navigate({ pathname: '/misc-applications', params: { openId: app.id } })
  }
  async function order(o, save) {
    setFetching(`${o.index}:${save}`)
    try {
      const url = await api.cases.cnrOrder(result.sessionId, o.index)
      if (save) {
        if (await downloadFile(url, `${d.cnr}-${orderName(o)}`)) addToast('File saved')
        releaseFile(url)
      } else setDocPreview({ url, title: `${orderWord(o)} ${o.number}${o.date ? ` · ${formatDay(o.date)}` : ''}`, fileName: orderName(o) })
    } catch (e) {
      addToast(getErrorMessage(e, `Could not ${save ? 'download' : 'open'} the order`), 'error')
      if (/expired/i.test(e.message)) search(d.cnr)
    } finally {
      setFetching('')
    }
  }
  const disposed = d && (/dispos/i.test(d.status || '') || !!d.decisionDate)
  const fir = String(d?.firNo || '')
  const cut = fir.lastIndexOf('/')
  return (
    <View style={{ gap: 11 }}>
      {adding && <AddApplication initial={adding} onClose={() => setAdding(null)} onCreated={applicationAdded} />}
      <Card>
        <Input accessibilityLabel="CNR number" icon="search" placeholder="Enter 16-character CNR, e.g. DLND020047882015" maxLength={30} value={cnr} autoCapitalize="characters" autoCorrect={false} returnKeyType="search"
        onChange={v => { setCnr(v.toUpperCase()); setProblem('') }} onSubmitEditing={() => { if (!busy) { setOrigin(null); search(cnr) } }} />
        <Button kind="gold" title={busy ? 'Fetching…' : 'Search case'} busy={busy} onPress={() => { setOrigin(null); search(cnr) }} />
        {problem ? <Notice tone="error">{problem}</Notice> : busy && !result ? <Working>Fetching the case from eCourts, this can take a few seconds…</Working> : <Text variant="small">Case status, hearing history and order PDFs straight from eCourts</Text>}
      </Card>
      {!d && !busy && !captcha && (
        <>
          <Picks title="Your cases" items={yourCases} />
          <Picks title="Recent searches" items={recent.map(item => ({
            key: item.cnr, icon: 'folder', title: caseName(item),
            note: [item.cnr, item.nextHearing && `Next hearing ${formatDay(item.nextHearing)}`].filter(Boolean).join(' • '),
            onPick: () => choose(item.cnr),
          }))} />
          <SearchGuide mode="cnr" />
        </>
      )}
      {captcha && <CaptchaSheet image={captcha.captchaImage} message={captcha.message} busy={busy} onSubmit={text => run(() => api.cases.cnrAnswer(captcha.sessionId, text))} onRefresh={() => run(() => api.cases.cnrRefresh(captcha.sessionId))} onCancel={() => setCaptcha(null)} />}
      {d && (
        <>
          <SavedNote item={result} working={busy} captcha={!!captcha} />
          {origin && <Button small icon="arrow-left" title={origin.label} onPress={() => onBack(origin)} style={{ alignSelf: 'flex-start' }} />}
          <Card>
            <Row wrap gap={7}><Badge label={d.status || (disposed ? 'Disposed' : 'Pending')} color={disposed ? '#6b7385' : '#0B7A75'} />{!!d.caseStage && <Badge label={d.caseStage} />}</Row>
            <Text variant="title" selectable>{caseName(d)}</Text>
            <Row gap={4}><Text variant="smallStrong" selectable>CNR {d.cnr}</Text><IconButton small icon="copy" label="Copy CNR" onPress={async () => addToast((await copyText(d.cnr)) ? 'CNR copied' : 'Could not copy the CNR')} /></Row>
            {existing
              ? (view?.existingMisc || mine?.miscApplication ? <Button title="Already in Misc. Applications" onPress={() => router.navigate('/misc-applications')} /> : <Button title="Open my case" onPress={() => router.push(`/cases/${existing}`)} />)
              : (
                <ButtonRow>
                  {!misc && <Button fill kind="gold" icon="plus" title="Add this case" disabled={stale} onPress={() => add(false)} />}
                  <Button fill kind={misc ? 'gold' : 'outline'} icon="plus" title="Add as application" disabled={stale} onPress={() => add(true)} />
                </ButtonRow>
              )}
            <Divider />
            <InfoGrid rows={[
              { label: 'Next hearing', value: dash(formatDay(d.nextHearing) || (disposed ? 'Case disposed' : '')), wide: true }, { label: 'Court', value: dash([d.courtNo && `Court ${d.courtNo}`, d.courtName].filter(Boolean).join(' · ')), wide: true }, { label: 'Judge', value: dash(d.judge), wide: true },
              ...[['Case number', d.caseNo], ['Case type', d.caseType], ['Nature', d.caseNature], ['Stage', d.caseStage], ['Filing number', d.filingNo], ['Filed on', formatDay(d.filingDate)], ['Registration number', d.registrationNo], ['Registered on', formatDay(d.registrationDate)], ['e-Filing number', d.efilingNo], ['First hearing', formatDay(d.firstHearingDate)], ['Decided on', formatDay(d.decisionDate)], ['Nature of disposal', d.disposalNature]].map(([label, value]) => ({ label, value: dash(value) })),
              { label: 'Acts and sections', value: dash(d.actsSections), wide: true },
            ]} />
          </Card>
          <Party title="Petitioner" names={d.petitioners} advocates={d.petitionerAdvocates} />
          <Party title="Respondent" names={d.respondents} advocates={d.respondentAdvocates} />
          <Card>
            <Text variant="heading">FIR details</Text>
            <InfoGrid rows={[{ label: 'Police station', value: dash(d.policeStation), wide: true }, { label: 'FIR number', value: dash(d.firNumber || (cut >= 0 ? fir.slice(0, cut) : fir)) }, { label: 'FIR year', value: dash(d.firYear || (cut >= 0 ? fir.slice(cut + 1) : '')) }]} />
          </Card>
          {view && <Section icon="calendar" title="Hearing history" summary={`${(view.history || []).length} hearings`}><History rows={[...(view.history || [])].reverse()} /></Section>}
          {view && (
            <Section icon="pdf" title="Orders and judgments" summary={`${orders.length} on record`} defaultOpen={orders.length > 0 && orders.length <= 5}>
              {orders.length === 0 && <Text variant="small">No orders on record.</Text>}
              {orders.map(o => (
                <View key={o.index} style={{ gap: 8 }}>
                  <Text variant="strong">{orderWord(o)} {o.number}{o.date ? ` · ${formatDay(o.date)}` : ''}</Text>
                  {o.pdf ? (
                    <Row gap={8}>
                      <Button fill small icon="eye" title="View" busy={fetching === `${o.index}:false`} disabled={!!fetching || stale} onPress={() => order(o, false)} />
                      <Button fill small icon="download" title="Download" busy={fetching === `${o.index}:true`} disabled={!!fetching || stale} onPress={() => order(o, true)} />
                    </Row>
                  ) : <Text variant="small">Not available</Text>}
                  <Divider />
                </View>
              ))}
            </Section>
          )}
        </>
      )}
    </View>
  )
}
