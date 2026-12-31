import { useCallback, useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { isMiscOnlyHearing, joinHearingNotes, splitHearingNotes } from '../../components/misc/miscUtils'
import { isClosedCase } from '../../constants/data'
import { useApp } from '../../context/AppContext'
import useSeeMore from '../../hooks/useSeeMore'
import api from '../../services/api'
import { isActionBusyPath, useBusyPath, useBusyTick } from '../../utils/busyStore'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDisplayDate } from '../../utils/dateUtils'
import { getErrorMessage } from '../../utils/errorMessages'
import { onLiveRefresh } from '../../utils/liveRefresh'
import { beginOrderTask, endOrderTask, usePendingOrders } from '../../utils/pendingOrders'
import { Badge, Button, ButtonRow, HearingDateField, IconButton, Input, LinkText, Loading, Notice, Row, SeeMore, Text, useColors } from '../../ui'
import useFilePicker from '../documents/useFilePicker'
import { MiscHearingsList } from '../misc/MiscHearings'
import { OrderRow, useHearingStyles } from './hearingRow'

function Entry({ h, last, caseId, dashboard, reload }) {
  const s = useHearingStyles()
  const c = useColors()
  const { addToast, bumpHearings, syncCaseNextHearing, handleViewDocument } = useApp()
  const pending = usePendingOrders()
  useBusyTick()
  const [editing, setEditing] = useState(false)
  const [date, setDate] = useState('')
  const [noteText, setNoteText] = useState('')
  const [working, setWorking] = useState(false)
  const busy = working || pending.has(h.id) || isActionBusyPath(`/hearings/${h.id}`)
  const { note, applications } = splitHearingNotes(h.notes)

  async function run(work, done, problem) {
    setWorking(true)
    try { await work(); addToast(done) } catch (e) { addToast(getErrorMessage(e, problem), 'error') } finally { setWorking(false) }
  }
  async function order(work, done, problem) {
    if (!beginOrderTask(h.id)) return
    try { await work(); bumpHearings(caseId); addToast(done) } catch (e) { addToast(getErrorMessage(e, problem), 'error') } finally { endOrderTask(h.id) }
  }
  const pick = useFilePicker({ onPick: ([file]) => order(() => api.hearings.uploadOrder(h.id, file), 'Order uploaded', 'Could not upload the order'), types: ['application/pdf', 'image/*'], title: 'Attach order' })

  const save = () => {
    if (!date) { addToast('A hearing entry needs a date', 'error'); return }
    run(async () => {
      await api.hearings.update(h.id, { date, notes: joinHearingNotes(noteText, applications) })
      setEditing(false)
      bumpHearings()
    }, date !== h.date ? 'Hearing date updated' : 'Hearing note saved', 'Could not save the hearing')
  }
  async function remove() {
    if (!await confirmDialog(`Delete the entry for ${formatDisplayDate(h.date)}? Its order PDF is deleted too.`)) return
    run(async () => {
      const res = await api.hearings.remove(h.id)
      if (res && res.nextHearing !== undefined) syncCaseNextHearing(caseId, res.nextHearing)
      bumpHearings(caseId)
      reload(true)
    }, 'Hearing entry deleted', 'Could not delete the entry')
  }
  async function removeOrder() {
    if (await confirmDialog(`Remove the order attached to ${formatDisplayDate(h.date)}?`)) order(() => api.hearings.removeOrder(h.id), 'Order removed', 'Could not remove the order')
  }

  return (
    <View style={s.entry}>
      <View style={s.rail}><View style={s.dot} />{!last && <View style={s.line} />}</View>
      <View style={s.body}>
        <View style={s.head}>
          <View style={s.headText}><Text variant="subheading">{formatDisplayDate(h.date)}</Text>{!!h.outcome && !editing && <Badge label={h.outcome} />}</View>
          {!editing && !dashboard && (
            <>
              <IconButton small icon="edit" size={18} label={`Edit ${formatDisplayDate(h.date)}`} onPress={() => { setDate(h.date || ''); setNoteText(note); setEditing(true) }} />
              <IconButton small icon="trash" size={18} color={c.critical} label={`Delete ${formatDisplayDate(h.date)}`} disabled={busy} onPress={remove} />
            </>
          )}
        </View>
        {editing ? (
          <>
            <HearingDateField label="Hearing date" value={date} caseId={caseId} onChange={setDate} clearable={false} />
            <Input multiline label="Note" value={noteText} onChange={setNoteText} placeholder="Note for this hearing date…" />
            <Row><Button fill small title="Cancel" onPress={() => setEditing(false)} /><Button fill small kind="gold" title="Save" busy={working} onPress={save} /></Row>
          </>
        ) : note ? <LinkText text={note} /> : <Text variant="small">No note for this date</Text>}
        {h.orderDocId ? (
          <OrderRow date={h.date}>
            <Button small title="Open" onPress={() => handleViewDocument({ id: h.orderDocId, name: h.orderDocName })} />
            {!dashboard && <><IconButton small icon="upload" size={18} label="Replace order" disabled={busy} onPress={pick.open} /><IconButton small icon="trash" size={18} color={c.critical} label="Remove order" disabled={busy} onPress={removeOrder} /></>}
          </OrderRow>
        ) : h.orderOnEcourts && !h.ordersNotDeclared ? (
          <Button small icon="download" title={pending.has(h.id) || isActionBusyPath(`/hearings/${h.id}/order`) ? 'Getting order…' : 'Get order'} disabled={busy} style={{ alignSelf: 'flex-start' }} onPress={() => order(() => api.hearings.fetchOrder(h.id), 'Order downloaded', 'Could not download the order from eCourts')} />
        ) : h.orderDue && h.noOrderOnRecord ? <Text variant="small">No order for this date</Text>
          : h.orderDue && h.ordersNotDeclared ? <Text variant="small">{h.ordersNotDeclaredReason || 'Orders are not declared'}</Text> : null}
        {pick.sheet}
      </View>
    </View>
  )
}

export default function CaseHearings({ caseItem, dashboard = false }) {
  const c = useColors()
  const { addToast, hearingsVersion, bumpHearings, syncCaseNextHearing, syncCaseDisposal, openNextHearing } = useApp()
  const [hearings, setHearings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [apps, setApps] = useState([])
  const [working, setWorking] = useState(false)
  const shownFor = useRef(null)
  const caseId = caseItem.id
  const running = useBusyPath(`/cases/${caseId}/refresh-hearing`)
  const closed = isClosedCase(caseItem)

  const load = useCallback((silent = false) => {
    if (!silent) setLoading(true)
    api.cases.hearings(caseId)
      .then(rows => { setHearings(Array.isArray(rows) ? rows.filter(h => !isMiscOnlyHearing(h)) : []); setError(''); shownFor.current = caseId })
      .catch(e => { if (!silent) setError(getErrorMessage(e, 'Could not load the hearing history')) })
      .finally(() => { if (!silent) setLoading(false) })
  }, [caseId])
  useEffect(() => { load(shownFor.current === caseId) }, [load, hearingsVersion, caseId])
  useEffect(() => onLiveRefresh(() => load(true)), [load])

  useEffect(() => {
    if (dashboard) return undefined
    let live = true
    const loadApps = quiet => api.miscApplications.list({ caseId, page: 0, size: 100 }).then(res => { if (live) setApps(res?.content || []) }).catch(() => { if (live && !quiet) setApps([]) })
    loadApps(false)
    const stop = onLiveRefresh(() => loadApps(true))
    return () => { live = false; stop() }
  }, [caseId, dashboard, hearingsVersion])

  const { visible, remaining, showMore } = useSeeMore(hearings, String(caseId), 10)

  async function refresh() {
    setWorking(true)
    try {
      const res = await api.cases.refreshHearing(caseId)
      const dateChanged = res && res.nextHearing !== undefined && (res.nextHearing || null) !== (caseItem.nextHearing || null)
      const statusChanged = res && res.status && res.status !== caseItem.status
      if (dateChanged || statusChanged) syncCaseNextHearing(caseId, res.nextHearing, statusChanged ? { status: res.status, decisionDate: res.decisionDate || null } : {})
      syncCaseDisposal(caseId, res)
      bumpHearings(caseId)
      addToast(res?.message || 'Refreshed from eCourts')
    } catch (e) {
      addToast(getErrorMessage(e, 'Could not refresh from eCourts'), 'error')
    } finally {
      setWorking(false)
    }
  }

  return (
    <View style={{ gap: 12 }}>
      {!closed && <Row wrap gap={8}><Text color={c.muted}>Next hearing</Text><Text variant="strong">{caseItem.nextHearing ? formatDisplayDate(caseItem.nextHearing) : '—'}</Text></Row>}
      <ButtonRow>
        <Button small grow icon="refresh" busy={working || running} title={working || running ? 'Refreshing…' : 'Refresh'} onPress={refresh} />
        <Button small grow kind="gold" icon="edit" title="Update" onPress={() => openNextHearing(caseItem)} />
      </ButtonRow>
      {!dashboard && apps.length > 0 && <MiscHearingsList apps={apps} onChange={next => setApps(list => list.map(a => (a.id === next.id ? next : a)))} />}
      {loading ? <Loading text="Loading hearings…" />
        : error ? <Notice tone="error" action="Try again" onAction={() => load()}>{error}</Notice>
          : hearings.length === 0 ? <Text color={c.muted}>{closed ? 'No hearing dates recorded for this case.' : 'No hearing dates recorded yet. Use Update above to note what happened on a date and move the case to its next one.'}</Text>
            : visible.map((h, i) => <Entry key={h.id} h={h} last={i === visible.length - 1 && !remaining} caseId={caseId} dashboard={dashboard} reload={load} />)}
      <SeeMore remaining={loading ? 0 : remaining} onPress={showMore} />
    </View>
  )
}
