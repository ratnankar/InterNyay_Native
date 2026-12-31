import { useState } from 'react'
import { HOLIDAY_COURTS, holidayCourtLabel, holidayCourtOf } from '../../constants/holidays'
import { NOTIFICATION_SOURCES } from '../../constants/notifications'
import { useApp } from '../../context/AppContext'
import { UploadForm } from '../../platform/multipart'
import api from '../../services/api'
import { dateKey, formatDayLabel } from '../../utils/archiveUtils'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDate, formatDisplayDate, formatTimestamp } from '../../utils/dateUtils'
import { Badge, Button, Card, Check, Chips, DateField, Empty, Input, Notice, Row, Select, Skeleton, Text, Toggle } from '../../ui'
import ArchiveTree from '../documents/ArchiveTree'
import { Actions, Editor, PdfField, Record, useDraft, useRecords, useTask } from './kit'

const dated = x => x.date
const SOURCES = NOTIFICATION_SOURCES.filter(s => s !== 'All')

function Archive({ data, stateKey, empty, icon, renderItem }) {
  if (data.loading && !data.rows.length) return <Skeleton count={4} />
  if (data.error && !data.rows.length) return <Notice tone="error" action="Try again" onAction={() => data.load()}>{data.error}</Notice>
  if (!data.rows.length) return <Empty icon={icon} title={empty} />
  return <ArchiveTree stateKey={stateKey} items={data.rows} getDate={dated} renderItems={rows => rows.map(renderItem)} />
}

function NotificationEditor({ row, onSaved, onClose }) {
  const { addToast } = useApp()
  const { form: f, patch, dirty } = useDraft({ source: row?.source || SOURCES[0], title: row?.title || '', message: row?.message || '', date: row?.date ? String(row.date).slice(0, 10) : formatDate(new Date()), file: null, removeFile: false, important: !!row?.important })
  const [busy, run] = useTask()
  async function save() {
    if (!f.title.trim()) { addToast('Title is required', 'error'); return }
    const body = new UploadForm()
    body.append('source', f.source)
    body.append('title', f.title.trim())
    if (f.message) body.append('message', f.message)
    if (f.date) body.append('date', f.date)
    if (f.file) body.append('file', f.file)
    body.append('important', f.important)
    if (row && f.removeFile && !f.file) body.append('removeFile', 'true')
    if (await run('save', () => (row ? api.notifications.update(row.id, body) : api.notifications.create(body)), { done: row ? 'Notification updated' : 'Notification pushed', problem: 'Could not save notification' })) onSaved()
  }
  return (
    <Editor title={row ? 'Edit notification' : 'Push notification'} dirty={dirty} busy={!!busy} saveLabel={row ? 'Save changes' : 'Push'} onSave={save} onClose={onClose}>
      <Select label="Source" value={f.source} onChange={source => patch({ source })} options={SOURCES} />
      <DateField label="Date" value={f.date} onChange={date => patch({ date })} />
      <Input label="Title" required value={f.title} onChange={title => patch({ title })} />
      <Input label="Message (optional)" multiline value={f.message} onChange={message => patch({ message })} />
      <PdfField label={row?.hasPdf ? 'Replace attached PDF (optional)' : 'Attach PDF (optional)'} file={f.file} onChange={file => patch({ file, removeFile: false })} />
      {!!row?.hasPdf && !f.file && <Check label="Remove the currently attached PDF" checked={f.removeFile} onChange={removeFile => patch({ removeFile })} />}
      <Toggle label="Important" note="Pops up full screen for every user. Each user sees it until they close it, and never again after that." checked={f.important} onChange={important => patch({ important })} />
    </Editor>
  )
}

export function NotificationsAdmin({ refreshKey }) {
  const { setDocPreview } = useApp()
  const data = useRecords(() => api.notifications.list(), 'Could not load notifications', [refreshKey])
  const [editing, setEditing] = useState(null)
  const [busy, run] = useTask()
  async function remove(n) { if (await confirmDialog(`Delete "${n.title}"?`) && await run(n.id, () => api.notifications.remove(n.id), { done: 'Deleted', problem: 'Delete failed' })) data.load(true) }
  return (
    <>
      <Button kind="gold" icon="megaphone" title="Push notification" onPress={() => setEditing({})} />
      <Archive data={data} stateKey="admin_notifs" icon="bell" empty="No notifications pushed yet" renderItem={n => (
        <Card key={n.id}>
          <Row wrap gap={7}><Badge label={n.source} color="#8a6b1c" />{!!n.important && <Badge label="Important" color="#A32D2D" />}</Row>
          <Text variant="heading">{n.title}</Text>
          {!!n.message && <Text variant="small">{n.message}</Text>}
          <Text variant="small">{[dateKey(n.date) && formatDayLabel(dateKey(n.date)), n.createdAt && `published ${formatTimestamp(n.createdAt)}`].filter(Boolean).join(' · ')}</Text>
          <Actions busy={busy} onEdit={() => setEditing({ row: n })} onDelete={() => remove(n)}>{!!n.hasPdf && <Button small icon="pdf" title="Open PDF" busy={busy === `p${n.id}`} onPress={() => run(`p${n.id}`, async () => setDocPreview({ url: await api.notifications.preview(n.id), title: n.title }), { problem: 'Could not open the PDF' })} />}</Actions>
        </Card>
      )} />
      {editing && <NotificationEditor row={editing.row} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); data.load(true) }} />}
    </>
  )
}

const COURT_COLORS = { DISTRICT: '#0F6E56', HIGH: '#A32D2D', BOTH: '#8a6b1c' }

function HolidayEditor({ row, onSaved, onClose }) {
  const { addToast } = useApp()
  const { form: f, patch, dirty } = useDraft({ date: row?.date || '', label: row?.label || '', description: row?.description || '', courtType: row ? holidayCourtOf(row) : 'BOTH' })
  const [busy, run] = useTask()
  async function save() {
    if (!f.date || !f.label.trim()) { addToast(f.date ? 'Label is required' : 'Date is required', 'error'); return }
    const body = { ...f, label: f.label.trim() }
    if (await run('save', () => (row ? api.holidays.update(row.id, body) : api.holidays.create(body)), { done: 'Saved', problem: 'Save failed' })) onSaved()
  }
  return (
    <Editor title={row ? 'Edit holiday' : 'Add holiday'} dirty={dirty} busy={!!busy} onSave={save} onClose={onClose}>
      <DateField label="Date" required value={f.date} onChange={date => patch({ date })} />
      <Input label="Label" required value={f.label} onChange={label => patch({ label })} placeholder="e.g. Diwali, Court Winter Vacation" />
      <Text variant="label">Court closed</Text>
      <Chips value={f.courtType} onChange={courtType => patch({ courtType })} options={HOLIDAY_COURTS.map(h => ({ ...h, color: COURT_COLORS[h.value] }))} />
      <Input label="Description (optional)" multiline rows={2} value={f.description} onChange={description => patch({ description })} />
    </Editor>
  )
}

export function HolidaysAdmin({ refreshKey }) {
  const data = useRecords(() => api.holidays.list(), 'Could not load holidays', [refreshKey])
  const [editing, setEditing] = useState(null)
  const [busy, run] = useTask()
  async function remove(h) { if (await confirmDialog(`Delete the holiday "${h.label}"? It will disappear from every advocate's hearing calendar.`) && await run(h.id, () => api.holidays.remove(h.id), { done: 'Deleted', problem: 'Delete failed' })) data.load(true) }
  return (
    <>
      <Button kind="gold" icon="plus" title="Add holiday" onPress={() => setEditing({})} />
      <Archive data={data} stateKey="admin_holidays" icon="calendar" empty="No holidays added yet" renderItem={h => (
        <Record key={h.id} title={h.label} note={formatDisplayDate(h.date)} badges={<Badge label={holidayCourtLabel(h)} color={COURT_COLORS[holidayCourtOf(h)]} />} rows={[{ label: 'Description', value: h.description, wide: true }]}><Actions busy={busy} onEdit={() => setEditing({ row: h })} onDelete={() => remove(h)} /></Record>
      )} />
      {editing && <HolidayEditor row={editing.row} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); data.load(true) }} />}
    </>
  )
}
