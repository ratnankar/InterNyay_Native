import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useApp } from '../../context/AppContext'
import useSessionState from '../../hooks/useSessionState'
import api from '../../services/api'
import { useBusy, useBusyPath } from '../../utils/busyStore'
import { getErrorMessage } from '../../utils/errorMessages'
import { Badge, Button, Card, Columns, Divider, LinkText, makeStyles, Notice, Row, Section, Segmented, SeeMore, Skeleton, Stat, Stats, Text } from '../../ui'
import { useRecords, useTask } from './kit'

const TONE = { ok: '#0F6E56', warn: '#D4A017', bad: '#A32D2D', info: '#2B6CB0' }
const OUTCOMES = { OK: ['Answered', 'ok'], EMPTY: ['Empty reply', 'warn'], TRUNCATED: ['Cut off', 'warn'], TOO_MANY_ROUNDS: ['Too many lookups', 'warn'], CANCELLED: ['Stopped by user', 'info'], UNAVAILABLE: ['AI unavailable', 'bad'], ERROR: ['Error', 'bad'] }
const chat = api.admin.chat

const useStyles = makeStyles(c => ({ track: { height: 9, borderRadius: 5, backgroundColor: c.surface2, overflow: 'hidden' }, fill: { height: 9, borderRadius: 5, backgroundColor: c.gold } }))
const friendly = name => { const t = String(name || '').replace(/_/g, ' ').trim().toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1) }
const outcome = code => OUTCOMES[code] || [friendly(code) || 'Unknown', 'info']
const count = v => Number(v || 0).toLocaleString('en-IN')
const when = v => { const d = new Date(v); return !v || Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) }

function Clip({ label, text }) {
  const [open, setOpen] = useState(false)
  const long = text?.length > 160
  return <View style={{ gap: 2 }}>{!!label && <Text variant="small">{label}</Text>}<Text onPress={long ? () => setOpen(v => !v) : undefined}>{!text ? '—' : long && !open ? `${text.slice(0, 160).trimEnd()}… ` : text}{long && <Text variant="strong">{open ? ' Show less' : 'Show more'}</Text>}</Text></View>
}

function Bars({ title, note, items, empty }) {
  const s = useStyles()
  const max = Math.max(1, ...items.map(i => i.value))
  return (
    <Card>
      <Text variant="heading">{title}</Text>
      {!!note && <Text variant="small">{note}</Text>}
      {items.length === 0 && <Text variant="small">{empty}</Text>}
      {items.map(i => <View key={i.label} style={{ gap: 4 }}><Row><Text style={{ flex: 1 }}>{i.label}</Text><Text variant="strong">{count(i.value)}</Text></Row><View style={s.track}><View style={[s.fill, { width: `${(i.value / max) * 100}%` }, i.tone && { backgroundColor: TONE[i.tone] }]} /></View></View>)}
    </Card>
  )
}

function Entries({ title, note, items, empty, render }) {
  const [limit, setLimit] = useState(10)
  return (
    <Section icon="chat" title={title} summary={`${items.length} · ${note}`}>
      {items.length === 0 && <Text variant="small">{empty}</Text>}
      {items.slice(0, limit).map((x, i) => <View key={i} style={{ gap: 7 }}>{i > 0 && <Divider />}{render(x)}</View>)}
      <SeeMore remaining={Math.max(0, items.length - limit)} onPress={() => setLimit(n => n + 20)} />
    </Section>
  )
}

function Evaluation() {
  const s = useStyles()
  const { addToast } = useApp()
  const [state, setState] = useState(null)
  const [cases, setCases] = useState(null)
  const [busy, setBusy] = useState('')
  const [open, setOpen] = useState(null)
  const calling = useBusyPath('/admin/chat/eval')
  const running = !!state?.running
  const working = running || calling || !!busy
  useEffect(() => {
    let live = true
    chat.evalStatus().then(r => { if (live && r?.started) setState(r) }).catch(() => {})
    chat.evalCases().then(r => { if (live && Array.isArray(r)) setCases(r.length) }).catch(() => {})
    return () => { live = false }
  }, [])
  useEffect(() => {
    if (!running) return undefined
    let live = true
    let failures = 0
    const timer = setInterval(async () => {
      try { const r = await chat.evalStatus(); failures = 0; if (live && r) setState(r) } catch {
        failures += 1
        if (live && failures >= 5) setState(p => p && { ...p, running: false, error: 'Lost contact with the server. Refresh to see where the test run got to.' })
      }
    }, 2000)
    return () => { live = false; clearInterval(timer) }
  }, [running])
  async function act(key, work, problem) {
    setBusy(key)
    try { const r = await work(); if (r) setState(r) } catch (e) { addToast(getErrorMessage(e, problem), 'error') } finally { setBusy('') }
  }
  const run = ids => act('start', () => chat.runEval(ids), 'The test questions could not be started')
  const results = state?.results || []
  const failed = results.filter(r => !r.passed && r.id).map(r => r.id)
  const passedAll = state?.passed === state?.done && state?.done > 0
  const progress = state?.total ? Math.min(100, Math.round(((state.done ?? 0) / state.total) * 100)) : 0
  return (
    <Card>
      <Row wrap gap={8}><Text variant="heading" style={{ flex: 1 }}>Test questions</Text><Badge label={!state?.started ? 'Not run yet' : running ? 'Running' : `${state.passed ?? 0} of ${state.done ?? 0} passed${state.cancelled ? ' · stopped early' : ''}`} color={!state?.started ? undefined : running ? TONE.info : passedAll ? TONE.ok : TONE.bad} /></Row>
      <Text variant="small">{cases != null ? `${cases} fixed questions` : 'Fixed questions'} that check the assistant still looks things up and answers correctly. Run them after changing the model or the prompt.</Text>
      <Row wrap gap={8}>
        <Button small kind="gold" title={working ? (running ? 'Running…' : 'Starting…') : 'Run all'} disabled={working} onPress={() => run()} />
        {running && <Button small title={busy === 'stop' || state.cancelled ? 'Stopping…' : 'Stop'} disabled={busy === 'stop' || state.cancelled} onPress={() => act('stop', chat.cancelEval, 'The test run could not be stopped')} />}
        {!running && failed.length > 0 && <Button small title={`Re-run failed (${failed.length})`} disabled={working} onPress={() => run(failed)} />}
      </Row>
      {running && <><View style={s.track}><View style={[s.fill, { width: `${progress}%` }]} /></View><Text variant="small">{state.done ?? 0} of {state.total ?? 0} done, {state.passed ?? 0} passed so far{state.current ? `. Now asking: ${state.current}` : ''}</Text></>}
      {!!state?.error && <Notice tone="error">{state.error}</Notice>}
      {results.map((r, i) => (
        <View key={r.id || i} style={{ gap: 6 }}>
          <Divider />
          <Row style={{ alignItems: 'flex-start' }}><Text style={{ flex: 1 }}>{r.question}</Text><Badge label={r.passed ? 'Pass' : 'Fail'} color={r.passed ? TONE.ok : TONE.bad} /></Row>
          <Text variant="small">Tools used: {(r.tools || []).map(friendly).join(', ') || 'none'}</Text>
          {r.problems?.length > 0 && <Text variant="small">Problems: {r.problems.join('; ')}</Text>}
          {!!r.answer && <Button small kind="ghost" title={open === i ? 'Hide the answer' : 'See the answer'} style={{ alignSelf: 'flex-start' }} onPress={() => setOpen(open === i ? null : i)} />}
          {open === i && <LinkText text={r.answer} />}
        </View>
      ))}
    </Card>
  )
}

function Library() {
  const [passages, setPassages] = useState(null)
  const [busy, run] = useTask()
  const reloading = useBusy('POST', '/admin/chat/knowledge/reload') || !!busy
  useEffect(() => { chat.knowledge().then(r => { if (typeof r?.passages === 'number') setPassages(r.passages) }).catch(() => {}) }, [])
  async function reload() {
    const r = await run('reload', chat.reloadKnowledge, { done: x => `Legal library reloaded: ${x?.passages ?? 0} passages`, problem: 'Could not reload the legal library' })
    if (typeof r?.passages === 'number') setPassages(r.passages)
  }
  return <Card><Text variant="heading">Legal library</Text><Text variant="small">{passages != null ? `${count(passages)} passages are loaded. ` : ''}After adding or editing the .md files, reload so the assistant uses them.</Text><Button small icon="refresh" title="Reload legal library" busy={reloading} style={{ alignSelf: 'flex-start' }} onPress={reload} /></Card>
}

export default function Assistant({ refreshKey }) {
  const [days, setDays] = useSessionState('admin_chat_days', 30)
  const { rows, loading, error, load } = useRecords(async () => [await chat.insights(days)], 'Could not load the assistant insights', [days, refreshKey])
  const data = rows[0]
  if (!data) return loading ? <Skeleton count={5} /> : <Notice tone="error" action="Try again" onAction={() => load()}>{error || 'Could not load the assistant insights'}</Notice>
  const { summary = {}, outcomes = {}, votes = {} } = data
  const total = summary.runs || 0
  const tokens = n => (n > 0 ? count(n) : '—')
  return (
    <>
      <Segmented value={days} onChange={setDays} options={[7, 30, 90].map(n => ({ value: n, label: `Last ${n} days` }))} />
      {!!error && <Notice tone="warn">{`${error} Showing the figures from the last successful load.`}</Notice>}
      {total === 0 && <Notice>{`Nobody has asked the assistant anything in the last ${days} days.`}</Notice>}
      <Stats>
        <Stat label="Questions answered" value={count(total)} />
        <Stat label="Answered cleanly" value={total ? `${Math.round(((outcomes.OK || 0) / total) * 100)}%` : '—'} />
        <Stat label="Average time" value={total ? `${summary.averageSeconds ?? 0}s` : '—'} />
        <Stat label="Lookup rounds per answer" value={total ? summary.averageRounds ?? 0 : '—'} />
        <Stat label="Good answers" value={count(votes.up)} />
        <Stat label="Poor answers" value={count(votes.down)} />
        <Stat label="Prompt tokens" value={tokens(summary.promptTokens)} />
        <Stat label="Answer tokens" value={tokens(summary.completionTokens)} />
      </Stats>
      <Columns>
        <Bars title="How questions ended" items={Object.entries(outcomes).sort((a, b) => b[1] - a[1]).map(([code, value]) => ({ label: outcome(code)[0], tone: outcome(code)[1], value }))} empty="No questions yet." />
        <Bars title="Most used lookups" note="What the assistant looked up to answer" items={(data.topTools || []).map(t => ({ label: friendly(t.tool), value: t.count }))} empty="No lookups yet." />
      </Columns>
      <Evaluation key={refreshKey} />
      <Entries title="Poor answers" note="marked as not helpful" empty="No poor answers in this period." items={data.downvotes || []} render={d => <><Text variant="small">{when(d.when)}</Text><Clip label="Question" text={d.question} /><Clip label="Answer" text={d.answer} />{!!d.note && <Clip label="Note" text={d.note} />}</>} />
      <Entries title="Failed or cut-off runs" note="ended without a full answer" empty="No failed runs in this period." items={data.failures || []} render={f => <><Row><Text variant="small" style={{ flex: 1 }}>{when(f.when)}</Text><Badge label={outcome(f.outcome)[0]} color={TONE[outcome(f.outcome)[1]]} /></Row><Clip text={f.question} /></>} />
      <Entries title="Answered without looking anything up" note="may be answered from memory" empty="Nothing here." items={data.answeredWithoutLookup || []} render={f => <><Text variant="small">{when(f.when)}</Text><Clip text={f.question} /></>} />
      <Library />
    </>
  )
}
