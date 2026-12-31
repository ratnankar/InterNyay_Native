import { useState } from 'react'
import { View } from 'react-native'
import { isDisposed } from '../../components/misc/miscUtils'
import { MISC_APP_NAME } from '../../constants/data'
import { useApp } from '../../context/AppContext'
import useSeeMore from '../../hooks/useSeeMore'
import api from '../../services/api'
import { isActionBusyPath, useBusyPath, useBusyTick } from '../../utils/busyStore'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDisplayDate } from '../../utils/dateUtils'
import { getErrorMessage } from '../../utils/errorMessages'
import { beginOrderTask, endOrderTask, usePendingOrders } from '../../utils/pendingOrders'
import { Badge, Button, ButtonRow, Card, HearingDateField, IconButton, Input, LinkText, Row, Section, SeeMore, Sheet, Text, useColors } from '../../ui'
import { OrderRow, useHearingStyles } from '../cases/hearingRow'

export function MiscNextHearingSheet({ app, onClose, onChange }) {
  const { addToast, bumpHearings } = useApp()
  const [date, setDate] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  async function save() {
    if (!date) { addToast('Select the next hearing date', 'error'); return }
    setSaving(true)
    try {
      onChange?.(await api.miscApplications.update(app.id, { applicationType: app.applicationType, filingDate: app.filingDate || null, hearingDate: date, note: note.trim() || null }))
      bumpHearings(app.caseId)
      addToast('Application hearing date updated')
      onClose()
    } catch (e) {
      addToast(getErrorMessage(e, 'Could not update the hearing date'), 'error')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Sheet title="Update Next Hearing" subtitle={[app.applicationType, app.caseTitle, app.caseNo].filter(Boolean).join(' • ')} onClose={onClose} dirty={!!date || !!note.trim()} onSave={save}
      footer={<><Button fill title="Cancel" onPress={onClose} /><Button fill kind="gold" title="Save" busy={saving} disabled={!date} onPress={save} /></>}>
      <HearingDateField label="Next Hearing Date" side={app.hearingDate ? `currently ${formatDisplayDate(app.hearingDate)}` : ''} value={date} caseId={app.caseId} onChange={setDate} clearable={false} placeholder="Select next hearing date"
        hint="Days that already have their daily limit of hearings can't be chosen. The case's own next hearing date is not changed." />
      {!!app.hearingDate && <Input multiline label="Note" value={note} onChange={setNote} maxLength={2000} placeholder="Note for the hearing just held…" />}
    </Sheet>
  )
}

export function MiscHearingPanel({ app, onChange }) {
  const s = useHearingStyles()
  const c = useColors()
  const { addToast, bumpHearings, handleViewDocument } = useApp()
  const pendingOrders = usePendingOrders()
  useBusyTick()
  const [editing, setEditing] = useState(null)
  const [updating, setUpdating] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const refreshing = useBusyPath(`/cases/${app.caseId}/refresh-hearing`) || busyId === 'refresh'
  const pending = !isDisposed(app)
  const portal = !!app.portalSynced
  const history = app.hearings || []
  const rows = portal && app.hearingDate && !history.some(h => h.date === app.hearingDate) ? [{ id: 'next', date: app.hearingDate, note: '' }, ...history] : history
  const { visible, remaining, showMore } = useSeeMore(rows, String(app.id), 10)
  const applied = next => { onChange?.(next); bumpHearings(app.caseId) }

  async function run(id, work, problem) {
    setBusyId(id)
    try { await work() } catch (e) { addToast(getErrorMessage(e, problem), 'error') } finally { setBusyId(null) }
  }
  const refresh = () => run('refresh', async () => {
    const res = await api.cases.refreshHearing(app.caseId)
    applied(await api.miscApplications.get(app.id))
    addToast(res?.message || 'Updated from eCourts')
  }, 'Could not read the application from eCourts')
  const save = h => {
    if (!editing.date) { addToast('A hearing entry needs a date', 'error'); return }
    if (editing.date === h.date && editing.note.trim() === (h.note || '')) { setEditing(null); return }
    run(h.id, async () => {
      applied(await api.miscApplications.updateHearing(app.id, h.id, editing.date, editing.note.trim()))
      addToast(editing.date !== h.date ? 'Hearing date updated' : 'Hearing note saved')
      setEditing(null)
    }, 'Could not update the hearing date')
  }
  async function getOrder(h) {
    if (!beginOrderTask(h.id)) return
    try {
      await api.hearings.fetchOrder(h.id)
      applied(await api.miscApplications.get(app.id))
      addToast('Order downloaded')
    } catch (e) {
      addToast(getErrorMessage(e, 'Could not download the order from eCourts'), 'error')
    } finally {
      endOrderTask(h.id)
    }
  }
  async function remove(h) {
    const ok = await confirmDialog({ message: `Delete the hearing on ${formatDisplayDate(h.date)}?${pending && h.date === app.hearingDate ? ' It is the next hearing date, so the application will have no next date.' : ''}`, confirmLabel: 'Delete' })
    if (ok) run(h.id, async () => { applied(await api.miscApplications.removeHearing(app.id, h.id)); addToast('Hearing deleted') }, 'Could not delete the hearing')
  }

  return (
    <View style={{ gap: 12 }}>
      {!!(pending || portal) && (
        <>
          <Row wrap gap={8}><Text color={c.muted}>Next hearing</Text><Text variant="strong">{app.hearingDate ? formatDisplayDate(app.hearingDate) : '—'}</Text></Row>
          <ButtonRow>
            {portal && <Button small grow icon="refresh" title={refreshing ? 'Refreshing…' : 'Refresh'} busy={refreshing} onPress={refresh} />}
            <Button small grow kind="gold" icon="edit" title={app.hearingDate ? 'Update' : 'Add date'} onPress={() => setUpdating(true)} />
          </ButtonRow>
        </>
      )}
      <Section icon="calendar" title="Hearing History" summary={`${rows.length} hearing${rows.length === 1 ? '' : 's'}`}>
        {rows.length === 0 && <Text color={c.muted}>No hearing dates recorded yet.{pending || portal ? ' Use Update above to set the next hearing date.' : ''}</Text>}
        {visible.map((h, i) => {
          const edit = editing?.id === h.id
          const busy = busyId === h.id || isActionBusyPath(`/misc-applications/${app.id}/hearings/${h.id}`)
          return (
            <View key={h.id} style={s.entry}>
              <View style={s.rail}><View style={s.dot} />{i < visible.length - 1 && <View style={s.line} />}</View>
              <View style={s.body}>
                <View style={s.head}>
                  <View style={s.headText}><Text variant="subheading">{formatDisplayDate(h.date)}</Text>{pending && h.date === app.hearingDate && <Badge label="Next" color="#8a6b1c" />}</View>
                  {!edit && !portal && (
                    <>
                      <IconButton small icon="edit" size={18} label={`Edit ${formatDisplayDate(h.date)}`} disabled={busy} onPress={() => setEditing({ id: h.id, date: h.date, note: h.note || '' })} />
                      <IconButton small icon="trash" size={18} color={c.critical} label={`Delete ${formatDisplayDate(h.date)}`} disabled={busy} onPress={() => remove(h)} />
                    </>
                  )}
                </View>
                {edit ? (
                  <>
                    <HearingDateField label="Hearing date" value={editing.date} caseId={app.caseId} clearable={false} onChange={date => setEditing(e => ({ ...e, date }))} />
                    <Input multiline label="Note" maxLength={2000} value={editing.note} onChange={note => setEditing(e => ({ ...e, note }))} placeholder="Note for this hearing date…" />
                    <Row><Button fill small title="Cancel" disabled={busy} onPress={() => setEditing(null)} /><Button fill small kind="gold" title="Save" busy={busy} disabled={!editing.date} onPress={() => save(h)} /></Row>
                  </>
                ) : h.note ? <LinkText text={h.note} /> : <Text variant="small">No note for this date</Text>}
                {portal && (h.orderDocId
                  ? <OrderRow date={h.date}><Button small title="Open" onPress={() => handleViewDocument({ id: h.orderDocId, name: h.orderDocName })} /></OrderRow>
                  : h.orderOnEcourts ? <Button small icon="download" title={pendingOrders.has(h.id) ? 'Getting order…' : 'Get order'} disabled={pendingOrders.has(h.id)} onPress={() => getOrder(h)} style={{ alignSelf: 'flex-start' }} />
                    : h.orderDue && h.noOrderOnRecord ? <Text variant="small">No order for this date</Text> : null)}
              </View>
            </View>
          )
        })}
        <SeeMore remaining={remaining} onPress={showMore} />
      </Section>
      {updating && <MiscNextHearingSheet app={app} onChange={onChange} onClose={() => setUpdating(false)} />}
    </View>
  )
}

export function MiscHearingsList({ apps, onChange }) {
  return (
    <Section icon="folders" title={`${MISC_APP_NAME.short} Hearings`} summary={`${apps.length} application${apps.length === 1 ? '' : 's'}`}>
      {apps.map(a => (
        <Card key={a.id}>
          <Row wrap gap={8}><Text variant="subheading">{a.applicationType}</Text><Badge label={a.status} />{!!isDisposed(a) && !!a.disposalOutcome && <Badge label={a.disposalOutcome} />}</Row>
          <MiscHearingPanel app={a} onChange={onChange} />
        </Card>
      ))}
    </Section>
  )
}
