import { useState } from 'react'
import { router } from 'expo-router'
import { useApp } from '../../context/AppContext'
import { UploadForm } from '../../platform/multipart'
import api from '../../services/api'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDisplayDate } from '../../utils/dateUtils'
import { getFormFields } from '../../utils/legalForms'
import { Badge, Button, Divider, Input, Reorder, Row, Text, Toggle } from '../../ui'
import { Actions, Editor, PdfField, Record, Records, useDraft, useRecords, useTask } from './kit'

const sizeText = n => (!n ? '' : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`)

function CalendarEditor({ row, onSaved, onClose }) {
  const { addToast } = useApp()
  const { form: f, patch, dirty } = useDraft({ year: String(row?.year ?? new Date().getFullYear()), file: null })
  const [busy, run] = useTask()
  async function save() {
    const issue = !/^\d{4}$/.test(f.year) ? 'Enter a valid 4-digit year' : !f.file ? 'Choose a PDF file to upload' : ''
    if (issue) { addToast(issue, 'error'); return }
    const body = new UploadForm()
    body.append('file', f.file)
    if (await run('save', () => api.courtCalendar.upload(f.year, body), { done: 'Saved', problem: 'Upload failed' })) onSaved()
  }
  return (
    <Editor title={row ? `Replace ${row.year} calendar` : 'Add court calendar'} dirty={dirty} busy={!!busy} onSave={save} onClose={onClose}>
      <Input label="Year" required disabled={!!row} keyboardType="number-pad" maxLength={4} value={f.year} onChange={v => patch({ year: v.replace(/\D/g, '') })} />
      <PdfField file={f.file} onChange={file => patch({ file })} hint={row ? 'Choose a new PDF to replace the one currently stored for this year.' : 'Uploading a PDF for a year that already exists will replace it.'} />
    </Editor>
  )
}

export function CalendarsAdmin({ refreshKey }) {
  const { setDocPreview } = useApp()
  const data = useRecords(() => api.courtCalendar.list(), 'Could not load court calendars', [refreshKey])
  const [editing, setEditing] = useState(null)
  const [busy, run] = useTask()
  const view = c => run(`v${c.year}`, async () => setDocPreview({ url: await api.courtCalendar.get(c.year), title: `${c.year} Court Calendar`, fileName: `court-calendar-${c.year}.pdf` }), { problem: `Could not open the ${c.year} calendar` })
  async function remove(c) { if (await confirmDialog(`Delete the ${c.year} court calendar?`) && await run(c.year, () => api.courtCalendar.remove(c.year), { done: 'Deleted', problem: 'Delete failed' })) data.load(true) }
  return (
    <>
      <Button kind="gold" icon="plus" title="Add year" onPress={() => setEditing({})} />
      <Records data={data} items={[...data.rows].sort((a, b) => b.year - a.year)} noun="year" empty="No calendars uploaded yet" renderItem={c => (
        <Record key={c.id ?? c.year} title={String(c.year)} note={c.fileName} rows={[{ label: 'Size', value: sizeText(c.sizeBytes) }, { label: 'Uploaded', value: c.uploadedAt ? formatDisplayDate(c.uploadedAt.slice(0, 10)) : '' }]}>
          <Actions busy={busy} onEdit={() => setEditing({ row: c })} onDelete={() => remove(c)}><Button small icon="eye" title="View" busy={busy === `v${c.year}`} onPress={() => view(c)} /></Actions>
        </Record>
      )} />
      {editing && <CalendarEditor row={editing.row} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); data.load(true) }} />}
    </>
  )
}

const markFields = f => router.push({ pathname: '/admin/mark/[id]', params: { id: f.id, name: f.name } })

function FormEditor({ row, onSaved, onClose }) {
  const { addToast } = useApp()
  const { form: f, patch, dirty } = useDraft({ name: row?.name || '', description: row?.description || '', fillable: !!row?.fillable, file: null })
  const [busy, run] = useTask()
  const fields = row?.fillable ? getFormFields(row) : []
  async function save(mark) {
    const issue = !row && !f.name.trim() ? 'Form name is required' : !row && !f.file ? 'Choose a PDF file to upload' : ''
    if (issue) { addToast(issue, 'error'); return }
    const body = new UploadForm()
    if (f.name.trim()) body.append('name', f.name.trim())
    body.append('description', f.description.trim())
    if (f.file) body.append('file', f.file)
    if (mark && (!row || f.file)) body.append('fillable', 'false')
    else if (!row || f.file || f.fillable !== !!row.fillable) body.append('fillable', f.fillable)
    const saved = await run(mark ? 'mark' : 'save', () => (row ? api.legalForms.update(row.id, body) : api.legalForms.upload(body)), { done: 'Saved', problem: 'Save failed' })
    if (!saved) return
    onSaved()
    if (mark && saved.id) markFields(saved)
  }
  return (
    <Editor title={row ? 'Edit legal form' : 'New legal form'} tall dirty={dirty} busy={busy === 'save'} onSave={() => save(false)} onClose={onClose}>
      <Input label="Name" required value={f.name} onChange={name => patch({ name })} />
      <Input label="Description" multiline rows={2} value={f.description} onChange={description => patch({ description })} />
      <PdfField file={f.file} onChange={file => patch({ file })} hint={row ? 'Leave blank to keep the existing PDF. Uploading a new one re-detects the fields.' : ''} />
      <Toggle label="Fillable form" checked={f.fillable} onChange={fillable => patch({ fillable })} note="On: blanks and empty table cells in the PDF are found automatically and turned into fields, and advocates get Auto-fill from case. A PDF that already has form fields keeps them. Off: plain PDF (open, download and print only)." />
      {!!f.fillable && <Text variant="small">If no blanks or table cells are found the upload is rejected. Upload it as a plain form instead, or save and mark the fields yourself.</Text>}
      {!!f.fillable && <Button icon="sign" title="Save & mark fields" busy={busy === 'mark'} disabled={busy === 'save'} onPress={() => save(true)} />}
      {!!f.fillable && row && !f.file && <Button kind="ghost" title="Mark fields without saving" onPress={() => { onClose(); markFields(row) }} />}
      {!!f.fillable && !f.file && fields.length > 0 && <><Divider /><Text variant="heading">Detected fields ({fields.length})</Text>{fields.map(d => <Row key={d.name}><Text style={{ flex: 1 }}>{d.label || d.name}</Text><Text variant="small">{d.autoFill || '—'}</Text></Row>)}</>}
    </Editor>
  )
}

export function FormsAdmin({ refreshKey }) {
  const { setDocPreview } = useApp()
  const data = useRecords(() => api.legalForms.list(), 'Could not load legal forms', [refreshKey], true)
  const [open, setOpen] = useState(null)
  const [busy, run] = useTask()
  const reload = () => { setOpen(null); data.load(true) }
  async function remove(f) { if (await confirmDialog(`Delete "${f.name}"?`) && await run(f.id, () => api.legalForms.remove(f.id), { done: 'Deleted', problem: 'Delete failed' })) data.load(true) }
  async function arrange(ids) {
    data.setRows(rows => ids.map(id => rows.find(f => f.id === id)).filter(Boolean))
    if (!(await run('order', () => api.legalForms.reorder(ids), { problem: 'Could not save the order' }))) data.load(true)
  }
  const auto = f => { const n = getFormFields(f).filter(x => x.autoFill).length; return n ? ` · ${n} auto-fill` : '' }
  return (
    <>
      <Row gap={8}><Button fill kind="gold" icon="plus" title="New form" onPress={() => setOpen({ kind: 'edit' })} />{data.rows.length > 1 && <Button fill title="Arrange" onPress={() => setOpen({ kind: 'sort' })} />}</Row>
      <Records data={data} noun="form" empty="No legal forms uploaded yet" renderItem={f => (
        <Record key={f.id} title={f.name} note={f.fileName} badges={<Badge label={f.fillable ? 'Fillable' : 'Plain PDF'} color={f.fillable ? '#0F6E56' : undefined} />}>
          {!!f.fillable && <Text variant="small">{f.fieldCount} field{f.fieldCount === 1 ? '' : 's'}{auto(f)}</Text>}
          <Actions busy={busy} onEdit={() => setOpen({ kind: 'edit', row: f })} onDelete={() => remove(f)}>
            <Button small icon="eye" title="Open" busy={busy === `v${f.id}`} onPress={() => run(`v${f.id}`, async () => setDocPreview({ url: await api.legalForms.previewBlob(f.id, true), title: f.name, fileName: `${f.name}.pdf` }), { problem: 'Could not open the form' })} />
            {!!f.fillable && <Button small icon="sign" title="Mark fields" onPress={() => markFields(f)} />}
          </Actions>
        </Record>
      )} />
      {open?.kind === 'edit' && <FormEditor row={open.row} onSaved={reload} onClose={() => setOpen(null)} />}
      {open?.kind === 'sort' && <Reorder title="Arrange legal forms" items={data.rows.map(f => ({ id: f.id, label: f.name }))} onMove={arrange} onClose={() => setOpen(null)} />}
    </>
  )
}
