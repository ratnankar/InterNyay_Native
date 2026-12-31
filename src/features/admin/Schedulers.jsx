import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { Button, Card, Chip, Divider, Input, Notice, Row, Select, Skeleton, Strip, Text, Toggle } from '../../ui'
import { ALL_DAYS, buildCron, DAY_SHORT, describe, hourLabel, INTERVALS, parseCron, timeProblem } from './cron'
import { useRecords, useTask } from './kit'

const MODES = [['DAILY', 'Once a day'], ['WINDOW', 'Every hour'], ['INTERVAL', 'Every few minutes'], ['CUSTOM', 'Custom (advanced)']].map(([value, label]) => ({ value, label }))
const HOURS = Array.from({ length: 24 }, (_, h) => ({ value: h, label: hourLabel(h) }))
const TARGETS = {
  YESTERDAY: ['Previous day', [-1]], TODAY: ['Same day', [0]], TOMORROW: ['Next day', [1]], DAY_AFTER: ['Day after next', [2]], TODAY_TOMORROW: ['Same day and next day', [0, 1]],
  NEXT_3_DAYS: ['Next 3 days (same day + 2)', [0, 1, 2]], NEXT_7_DAYS: ['Next 7 days (same day + 6)', [0, 1, 2, 3, 4, 5, 6]],
}
const MAX = 6

function lookups(target) {
  const [y, m, d] = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).split('-').map(Number)
  return (TARGETS[target]?.[1] || []).map(off => new Date(Date.UTC(y, m - 1, d + off)).toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })).join(' • ')
}
const when = iso => (iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }) : '—')
const formOf = j => ({ enabled: j.enabled, times: [j.cron, ...(j.extraCrons || [])].map((c, i) => ({ ...parseCron(c), target: (i === 0 ? '' : j.extraTargets?.[i - 1]) || j.target || j.defaultTarget || '' })) })
const keyOf = f => JSON.stringify([f.enabled, f.times.map(t => [buildCron(t), t.target])])

function Time({ time, onChange, disabled }) {
  const set = p => onChange({ ...time, ...p })
  const hour = (label, name) => <View style={{ flex: 1 }}><Select label={label} disabled={disabled} value={time[name]} onChange={v => set({ [name]: v })} options={HOURS} /></View>
  const minute = label => <View style={{ flex: 1 }}><Input label={label} disabled={disabled} keyboardType="number-pad" maxLength={2} value={Number.isNaN(time.minute) ? '' : time.minute} onChange={v => set({ minute: v === '' ? NaN : Number(v.replace(/\D/g, '')) })} /></View>
  return (
    <>
      <Select label="Repeats" searchable={false} disabled={disabled} value={time.mode} onChange={mode => set({ mode })} options={MODES} />
      {time.mode === 'DAILY' && <Row gap={10}>{hour('At hour', 'hour')}{minute('Minute')}</Row>}
      {time.mode === 'WINDOW' && <><Row gap={10}>{hour('From', 'from')}{hour('Until', 'to')}</Row>{minute('At minute')}</>}
      {time.mode === 'INTERVAL' && <><Select label="Every" searchable={false} disabled={disabled} value={time.every} onChange={every => set({ every })} options={INTERVALS.map(n => ({ value: n, label: `${n} minutes` }))} /><Row gap={10}>{hour('From', 'from')}{hour('Until', 'to')}</Row></>}
      {time.mode === 'CUSTOM' ? <Input label="Time (second minute hour day month weekday)" disabled={disabled} value={time.custom} onChange={custom => set({ custom })} placeholder="0 0 10 * * *" autoCapitalize="none" autoCorrect={false} /> : (
        <View style={{ gap: 8, opacity: disabled ? 0.5 : 1 }} pointerEvents={disabled ? 'none' : 'auto'}>
          <Strip contentContainerStyle={{ gap: 7 }}>{DAY_SHORT.map((name, d) => <Chip key={name} label={name} active={time.days.includes(d)} onPress={() => set({ days: time.days.includes(d) ? time.days.filter(x => x !== d) : [...time.days, d] })} />)}</Strip>
          <Row gap={7}><Button small kind="ghost" title="Every day" onPress={() => set({ days: ALL_DAYS })} /><Button small kind="ghost" title="Mon–Sat" onPress={() => set({ days: [0, 1, 2, 3, 4, 5] })} /></Row>
        </View>
      )}
    </>
  )
}

function Job({ job, onSaved, onRan }) {
  const { addToast } = useApp()
  const saved = formOf(job)
  const savedKey = keyOf(saved)
  const [form, setForm] = useState(saved)
  const [open, setOpen] = useState(false)
  const [busy, run] = useTask()
  useEffect(() => { setForm(formOf(job)) }, [savedKey])
  const targets = job.targets || []
  const dirty = keyOf(form) !== savedKey
  const issue = form.times.map((t, i) => { const p = timeProblem(t); return p && form.times.length > 1 ? `Time ${i + 1}: ${p}` : p }).find(Boolean)
  const setTime = (i, time) => setForm(f => ({ ...f, times: f.times.map((t, n) => (n === i ? time : t)) }))
  const last = job.lastRun
  async function save() {
    if (issue) { addToast(issue, 'error'); return }
    const crons = form.times.map(buildCron)
    const chosen = targets.length ? form.times.map(t => t.target || '') : []
    const next = await run('save', () => api.admin.schedulers.update(job.key, { cron: crons[0], extraCrons: crons.slice(1), enabled: form.enabled, target: chosen[0] ?? null, extraTargets: chosen.slice(1) }), { done: 'Saved', problem: 'Could not save the time' })
    if (next) onSaved(next)
  }
  async function start() {
    if (await run('run', () => api.admin.schedulers.run(job.key, { target: targets.length ? form.times[0].target : null }), { done: 'Started. The result shows here when it finishes', problem: 'Could not start the job' })) onRan()
  }
  return (
    <Card>
      <Toggle label={job.label} note={job.description} checked={form.enabled} onChange={enabled => setForm(f => ({ ...f, enabled }))} />
      <Divider />
      <Text variant="strong">{form.times.length > 1 ? `${form.times.length} times` : `${describe(form.times[0])} (IST)`}</Text>
      <Text variant="small">{job.enabled ? `Next run: ${when(job.nextRun)}` : 'Switched off'}</Text>
      <Text variant="small">{job.running ? 'Running now…' : last ? `Last run: ${when(last.at)} (${last.by === 'Run now' ? 'run now' : 'scheduled'}) • ${last.ok ? 'finished' : `failed: ${last.message}`}` : 'Not run since the server started'}</Text>
      {open && form.times.map((time, i) => (
        <View key={i} style={{ gap: 12 }}>
          <Divider />
          {form.times.length > 1 && <Row><Text variant="heading" style={{ flex: 1 }}>Time {i + 1}</Text>{i > 0 && <Button small kind="danger" title="Remove" disabled={!form.enabled} onPress={() => setForm(f => ({ ...f, times: f.times.filter((_, n) => n !== i) }))} />}</Row>}
          {targets.length > 0 && <Select label="Hearing date" searchable={false} disabled={!form.enabled} value={time.target} onChange={target => setTime(i, { ...time, target })} options={targets.map(t => ({ value: t, label: TARGETS[t]?.[0] || t }))} hint={lookups(time.target) ? `Looks up: ${lookups(time.target)} (counted from the day it runs)` : ''} />}
          <Time time={time} disabled={!form.enabled} onChange={t => setTime(i, t)} />
          {form.times.length > 1 && <Text variant="small">{describe(time)} (IST)</Text>}
        </View>
      ))}
      {open && <Button small icon="plus" title={form.times.length >= MAX ? `At most ${MAX} times per job` : 'Add another time'} disabled={!form.enabled || form.times.length >= MAX} onPress={() => setForm(f => ({ ...f, times: [...f.times, { ...parseCron('0 0 9 * * *'), days: f.times.at(-1).days, target: f.times.at(-1).target }] }))} />}
      <Row wrap gap={8}>
        <Button small icon="edit" title={open ? 'Hide times' : 'Change times'} onPress={() => setOpen(v => !v)} />
        <Button small icon="refresh" title={job.running ? 'Running…' : 'Run now'} busy={busy === 'run'} disabled={job.running || (dirty && !!issue)} onPress={start} />
        {dirty && <Button small kind="gold" title="Save" busy={busy === 'save'} onPress={save} />}
      </Row>
    </Card>
  )
}

export default function Schedulers({ refreshKey }) {
  const { rows: jobs, setRows, loading, error, load } = useRecords(() => api.admin.schedulers.list(), 'Could not load the schedulers', [refreshKey])
  const running = jobs.some(j => j.running)
  useEffect(() => {
    if (!running) return undefined
    const t = setInterval(() => load(true), 4000)
    return () => clearInterval(t)
  }, [running, load])
  if (!jobs.length) return loading ? <Skeleton count={4} height={150} /> : <Notice tone="error" action="Try again" onAction={() => load()}>{error || 'No schedulers found'}</Notice>
  return (
    <>
      <Text variant="small">When the background jobs run, which hearing dates they look up and on which days of the week. Times are Indian Standard Time and a change applies straight away, without restarting the server. Runs must be at least 5 minutes apart. A job that is switched off does not run at all. Run now starts a job at once for the hearing date of its first time.</Text>
      {jobs.map(j => <Job key={j.key} job={j} onSaved={next => setRows(list => list.map(x => (x.key === next.key ? next : x)))} onRan={() => setTimeout(() => load(true), 800)} />)}
    </>
  )
}
