import { useCallback, useEffect, useRef, useState } from 'react'
import { Image, View } from 'react-native'
import { useApp } from '../../context/AppContext'
import useSessionState from '../../hooks/useSessionState'
import api from '../../services/api'
import { useBusyPath } from '../../utils/busyStore'
import { copyText } from '../../utils/clipboard'
import { formatDate, formatDisplayDate, formatTimestamp } from '../../utils/dateUtils'
import { getErrorMessage } from '../../utils/errorMessages'
import { Badge, Button, Card, DateField, Empty, InfoGrid, Input, makeStyles, Notice, Row, SeeMore, Skeleton, Text, Toggle, useColors } from '../../ui'
import { hourLabel } from './cron'

const STEP = 30
const STATUS = { RUNNING: ['Running', '#2B6CB0'], SUCCESS: ['Done', '#0F6E56'], PARTIAL: ['Partly done', '#D4A017'], NOTHING_TO_DO: ['Nothing to do'], FAILED: ['Failed', '#A32D2D'], ABANDONED: ['Left open'] }
const relay = api.admin.causeListRelay

const useStyles = makeStyles(c => ({
  captcha: { width: '100%', height: 92, backgroundColor: '#fff', borderRadius: 12 },
  track: { height: 8, borderRadius: 4, backgroundColor: c.surface2, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: c.gold },
  line: { flexDirection: 'row', gap: 10 },
}))

function tomorrow() { const d = new Date(); d.setDate(d.getDate() + 1); return formatDate(d) }
function hoursText(hours = []) {
  if (!hours.length) return 'no hours set'
  if (hours.length > 2 && hours.every((h, i) => i === 0 || h === hours[i - 1] + 1)) return `every hour, ${hourLabel(hours[0])} to ${hourLabel(hours.at(-1))}`
  return hours.map(hourLabel).join(', ')
}
function levelOf(text) {
  const t = text.toLowerCase().replace(/\b0 (?:court room\(s\) )?(?:failed|need a captcha typed|not found)/g, '').replace(/[^;|]*(?:nothing to look up|no cause list published|skipped by the admin)[^;|]*/g, '')
  if (/failed|error|not found|no judge|not matched|portal returned no|stopped/.test(t)) return 'critical'
  if (/skipped|not accepted|expired|not in the list|not in a published list|need a captcha typed|not tried|left for|could not|cannot/.test(t)) return 'pending'
  return /saved|refreshed|finished/.test(t) ? 'active' : 'text'
}
const StatusBadge = ({ status }) => { const [label, color] = STATUS[status] || [status]; return <Badge label={label} color={color} /> }

function Run({ run: r }) {
  const [open, setOpen] = useState(false)
  const left = (r.districtCaptcha || 0) + (r.districtFailed || 0)
  return (
    <Card>
      <Row><Text variant="strong" style={{ flex: 1 }}>{r.hearingDate ? `Hearings on ${formatDisplayDate(r.hearingDate)}` : 'Cause list run'}</Text><StatusBadge status={r.status} /></Row>
      <Text variant="small">{formatTimestamp(r.startedAt)} · {r.origin === 'MANUAL' ? 'Admin' : `Automatic${r.label ? ` · ${r.label}` : ''}`}</Text>
      <InfoGrid columns={2} rows={[{ label: 'Saved', value: r.numbersSaved, always: true }, { label: 'Left', value: left || '—' }]} />
      {!!r.summary && <Text variant="small">{r.summary}</Text>}
      {r.lines?.length > 0 && <Button small kind="ghost" title={open ? 'Hide details' : 'Details'} style={{ alignSelf: 'flex-start' }} onPress={() => setOpen(v => !v)} />}
      {open && r.lines.map((line, i) => <Text key={i} variant="small">{line}</Text>)}
    </Card>
  )
}

export default function CauseLists({ refreshKey }) {
  const s = useStyles()
  const c = useColors()
  const { addToast, currentUser } = useApp()
  const prefKey = `internyay_relay_refresh_all_${currentUser?.id ?? 'admin'}`
  const [date, setDate] = useSessionState('admin_causelist_date', tomorrow())
  const [all, setAllState] = useState(() => localStorage.getItem(prefKey) === 'true')
  const [step, setStep] = useState(null)
  const [captcha, setCaptcha] = useState('')
  const [working, setWorking] = useState(false)
  const [starting, setStarting] = useState(false)
  const [log, setLog] = useState([])
  const [schedule, setSchedule] = useState(null)
  const [runs, setRuns] = useState([])
  const [loading, setLoading] = useState(true)
  const [limit, setLimit] = useState(STEP)
  const closed = useRef(false)
  const busy = useBusyPath('/admin/cause-list-relay') || working
  const setAll = v => { setAllState(v); localStorage.setItem(prefKey, String(v)) }

  const add = lines => {
    const list = [].concat(lines).filter(Boolean)
    const time = new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true })
    if (list.length) setLog(prev => [...list.map(text => ({ time, text, level: levelOf(text) })).reverse(), ...prev])
  }
  const load = useCallback(async () => {
    try {
      const [next, list] = await Promise.all([relay.schedule(), relay.runs(limit)])
      if (closed.current) return
      setSchedule(next)
      setRuns(Array.isArray(list) ? list : [])
    } catch (e) {
      if (!closed.current) addToast(getErrorMessage(e, 'Could not load the cause list runs'), 'error')
    } finally {
      if (!closed.current) setLoading(false)
    }
  }, [addToast, limit])
  useEffect(() => { closed.current = false; return () => { closed.current = true } }, [])
  useEffect(() => { load() }, [load, refreshKey])
  const autoRunning = !!schedule?.running
  const anyRunning = autoRunning || runs.some(r => r.status === 'RUNNING')
  useEffect(() => {
    if (!anyRunning) return undefined
    const t = setInterval(load, 4000)
    return () => clearInterval(t)
  }, [anyRunning, load])

  async function go(action) {
    setWorking(true)
    const apply = next => { add([...(next.skipped || []), next.message]); setStep(next); setCaptcha('') }
    try {
      let next = await action()
      if (closed.current) return
      apply(next)
      while (next.status === 'WORKING' && !closed.current) {
        next = await relay.next()
        if (closed.current) return
        apply(next)
      }
      if (next.status === 'DONE' || next.status === 'EXPIRED') load()
    } catch (e) {
      const message = getErrorMessage(e, 'Cause list relay failed')
      add(`Failed: ${message}`)
      if (!closed.current) addToast(message, 'error')
    } finally {
      if (!closed.current) setWorking(false)
    }
  }
  const start = () => { setLog([]); add(`Started for ${formatDisplayDate(date)}`); go(() => relay.start(date, all)) }
  const answer = () => { if (captcha.trim() && step?.sessionId) go(() => relay.answer(step.sessionId, captcha.trim())) }
  async function numbers() {
    setWorking(true)
    try {
      const r = await relay.refreshDate(date)
      const line = `${date}: ${r.causeListNosSaved} number(s) refreshed from ${r.casesChecked} High Court case(s)`
      add(line)
      addToast(line)
    } catch (e) {
      const message = getErrorMessage(e, 'Could not refresh the cause list numbers')
      add(`Failed: ${message}`)
      addToast(message, 'error')
    } finally {
      setWorking(false)
    }
  }
  const autoDate = schedule?.nextRunFor || tomorrow()
  async function auto() {
    setStarting(true)
    try {
      await relay.runAuto(autoDate, all)
      addToast(`${all ? 'Refresh of all numbers' : 'Automatic lookup'} started for ${formatDisplayDate(autoDate)}`)
      await load()
    } catch (e) {
      addToast(getErrorMessage(e, 'Could not start the automatic lookup'), 'error')
    } finally {
      if (!closed.current) setStarting(false)
    }
  }
  const waiting = step?.status === 'CAPTCHA'
  const total = step ? (step.done || 0) + (step.remaining || 0) + (waiting ? 1 : 0) : 0
  const percent = total ? Math.min(100, Math.round(((step.done || 0) / total) * 100)) : 0
  const bar = <View style={s.track}><View style={[s.fill, { width: `${percent}%` }]} /></View>
  return (
    <>
      <Text variant="small">Cause list numbers are looked up automatically for the next hearing date every evening. Use this page to run it yourself, to finish the court rooms whose CAPTCHA could not be read, or to refresh High Court numbers. Cases that already have a number for the date are skipped unless the switch below is on. The portal may not show cause lists for dates that are long past.</Text>
      {!schedule && loading ? <Skeleton height={190} /> : schedule && (
        <Card>
          <Row><Text variant="heading" style={{ flex: 1 }}>Automatic lookup</Text><Badge label={!schedule.enabled ? 'Off' : autoRunning ? 'Running now' : 'On'} color={!schedule.enabled ? undefined : autoRunning ? '#2B6CB0' : '#0F6E56'} /></Row>
          <InfoGrid rows={[
            { label: 'Runs', value: schedule.enabled ? `${hoursText(schedule.hours)} (IST)` : 'Switched off in the server settings', wide: true },
            { label: 'Next run', value: schedule.nextRunAt ? `${formatTimestamp(schedule.nextRunAt)} for hearings on ${formatDisplayDate(schedule.nextRunFor)}` : '—', wide: true },
            { label: 'Last run', value: schedule.lastRun ? `${formatTimestamp(schedule.lastRun.startedAt)} · ${STATUS[schedule.lastRun.status]?.[0] || schedule.lastRun.status}${schedule.lastRun.summary ? ` · ${schedule.lastRun.summary}` : ''}` : 'None yet', wide: true },
            { label: 'CAPTCHA reader', value: schedule.captchaSolverAvailable ? 'Available' : 'Not available: district court rooms are left for you to finish below', wide: true },
          ]} />
          <Button icon="refresh" title={autoRunning ? 'Run in progress…' : `${all ? 'Refresh all for' : 'Run now for'} ${formatDisplayDate(autoDate)}`} busy={starting} disabled={autoRunning} onPress={auto} />
        </Card>
      )}
      <Card>
        <Text variant="heading">Run it yourself</Text>
        <DateField label="Hearing date" clearable={false} value={date} onChange={setDate} disabled={busy} />
        <Toggle label="Also re-read cases that already have a number" note="Every district court room is read again and the saved numbers are replaced" checked={all} disabled={busy || starting} onChange={setAll} />
        <Button kind="gold" title={waiting ? 'Restart' : 'Start'} busy={busy && !waiting} disabled={busy || !date} onPress={start} />
        <Button title="Refresh High Court numbers" disabled={busy || !date} onPress={numbers} />
      </Card>
      {waiting && (
        <Card accent={c.gold}>
          <Text variant="heading">{step.court} / {step.district} / Court {step.courtNo}</Text>
          <Text variant="small">{step.caseCount} case(s) · {step.done} done · {step.remaining} more after this · {step.saved} number(s) saved</Text>
          {bar}
          <Image source={{ uri: step.captchaImage }} style={s.captcha} resizeMode="contain" accessibilityLabel="CAPTCHA" />
          <Input value={captcha} onChange={setCaptcha} placeholder="Type the CAPTCHA" autoCapitalize="none" autoCorrect={false} autoComplete="off" disabled={busy} onSubmitEditing={answer} />
          <Button kind="gold" title="Get cause list" busy={busy} disabled={!captcha.trim()} onPress={answer} />
          <Row gap={8}><Button fill small icon="refresh" title="New image" disabled={busy} onPress={() => go(() => relay.refresh(step.sessionId))} /><Button fill small title="Skip this court" disabled={busy} onPress={() => go(() => relay.skip(step.sessionId))} /></Row>
        </Card>
      )}
      {step?.status === 'WORKING' && <Card><Text variant="heading">Reading the CAPTCHAs automatically…</Text><Text variant="small">{step.done} court room(s) handled · {step.remaining} to go · {step.saved} number(s) saved</Text>{bar}</Card>}
      {step?.status === 'DONE' && <Notice tone="success">{`Finished. ${step.done} court room(s) handled, ${step.saved} cause list number(s) saved.`}</Notice>}
      {step?.status === 'EXPIRED' && <Notice tone="warn">Session expired. Press Start to begin again.</Notice>}
      {log.length > 0 && (
        <Card>
          <Row><Text variant="heading" style={{ flex: 1 }}>This session</Text><Button small icon="copy" title="Copy" onPress={async () => addToast(...(await copyText([...log].reverse().map(l => `${l.time}  ${l.text}`).join('\n')) ? ['Log copied'] : ['Could not copy the log', 'error']))} /><Button small kind="ghost" title="Clear" onPress={() => setLog([])} /></Row>
          {log.map((l, i) => <View key={`${i}-${l.text}`} style={s.line}><Text variant="small">{l.time}</Text><Text color={c[l.level]} style={{ flex: 1, fontSize: 14.5 }}>{l.text}</Text></View>)}
        </Card>
      )}
      <Text variant="title">Recent runs</Text>
      {runs.length === 0 ? (loading ? <Skeleton count={3} /> : <Empty icon="clipboard" title="No runs recorded yet" />) : runs.map(r => <Run key={r.id} run={r} />)}
      {runs.length >= limit && limit < 300 && <SeeMore remaining={STEP} onPress={() => setLimit(n => Math.min(n + STEP, 300))} />}
    </>
  )
}
