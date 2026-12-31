import { useCallback, useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { useApp } from '../../context/AppContext'
import useSeeMore from '../../hooks/useSeeMore'
import { getErrorMessage } from '../../utils/errorMessages'
import { onLiveRefresh } from '../../utils/liveRefresh'
import { Bar, Button, Card, Columns, Empty, Icon, IconButton, InfoGrid, Input, Notice, Row, SearchBar, SeeMore, Sheet, Skeleton, Text } from '../../ui'
import useFilePicker from '../documents/useFilePicker'

export function useTask() {
  const { addToast } = useApp()
  const [busy, setBusy] = useState('')
  const run = useCallback(async (key, work, { done, problem = 'Something went wrong. Please try again.' } = {}) => {
    setBusy(String(key))
    try {
      const result = await work()
      if (done) addToast(typeof done === 'function' ? done(result) : done)
      return result ?? true
    } catch (e) {
      addToast(getErrorMessage(e, problem), 'error')
      return false
    } finally {
      setBusy('')
    }
  }, [addToast])
  return [busy, run]
}

export function useRecords(fetch, problem, deps = [], live = false) {
  const { addToast } = useApp()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const latest = useRef(0)
  const load = useCallback(async (silent = false) => {
    const id = ++latest.current
    if (!silent) setLoading(true)
    try {
      const res = await fetch()
      if (id !== latest.current) return
      setRows(Array.isArray(res) ? res : res?.content || [])
      setError('')
    } catch (e) {
      if (id !== latest.current) return
      const message = getErrorMessage(e, problem)
      setError(message)
      if (!silent) addToast(message, 'error')
    } finally {
      if (id === latest.current) setLoading(false)
    }
  }, deps)
  useEffect(() => { load() }, [load])
  useEffect(() => (live ? onLiveRefresh(() => load(true)) : undefined), [load, live])
  return { rows, setRows, loading, error, load }
}

export function Toolbar({ search, onSearch, placeholder = 'Search…', add, onAdd, children }) {
  return (
    <View style={{ gap: 10 }}>
      <Bar sizes={add ? [0, 1] : [1]}>
        {add && <Button kind="gold" icon="plus" title={add} onPress={onAdd} />}
        {onSearch && <SearchBar value={search} onChange={onSearch} placeholder={placeholder} />}
      </Bar>
      {children}
    </View>
  )
}

export function Records({ data, items = data.rows, resetKey = '', noun = 'record', empty = 'No records', renderItem, total = items.length }) {
  const { visible, remaining, showMore } = useSeeMore(items, resetKey, 25)
  if (data.loading && !data.rows.length) return <Skeleton count={4} height={92} />
  if (data.error && !data.rows.length) return <Notice tone="error" action="Try again" onAction={() => data.load()}>{data.error}</Notice>
  if (!items.length) return <Empty icon="inbox" title={empty} />
  return (
    <>
      <Text variant="small">{total} {total === 1 ? noun : noun.endsWith('y') ? `${noun.slice(0, -1)}ies` : `${noun}s`}</Text>
      <Columns>{visible.map(renderItem)}</Columns>
      <SeeMore remaining={remaining} onPress={showMore} />
    </>
  )
}

export function Actions({ children, onEdit, onDelete, busy }) {
  return (
    <Row gap={8} wrap style={{ flexGrow: 1, alignItems: 'flex-end' }}>
      {children}
      {onEdit && <Button small grow icon="edit" title="Edit" disabled={!!busy} onPress={onEdit} />}
      {onDelete && <Button small grow kind="danger" icon="trash" title="Delete" disabled={!!busy} onPress={onDelete} />}
    </Row>
  )
}

export function Record({ title, note, badges, rows, children, onPress, accent, label }) {
  return (
    <Card onPress={onPress} accent={accent} label={label}>
      <Row style={{ alignItems: 'flex-start' }}><View style={{ flex: 1, gap: 2 }}><Text variant="subheading">{title}</Text>{!!note && <Text variant="small">{note}</Text>}</View>{badges}</Row>
      {rows && <InfoGrid columns={2} rows={rows} />}
      {children}
    </Card>
  )
}

export function Editor({ title, subtitle, dirty, busy, onSave, onClose, saveLabel = 'Save', disabled, children, tall }) {
  return (
    <Sheet title={title} subtitle={subtitle} tall={tall} onClose={onClose} onSave={onSave} dirty={dirty} footer={<><Button fill title="Cancel" disabled={busy} onPress={onClose} /><Button fill kind="gold" title={saveLabel} busy={busy} disabled={disabled} onPress={onSave} /></>}>
      {children}
    </Sheet>
  )
}

export function useDraft(initial) {
  const [form, setForm] = useState(initial)
  const start = useRef(null)
  if (start.current === null) start.current = JSON.stringify(form)
  const patch = useCallback(change => setForm(f => ({ ...f, ...(typeof change === 'function' ? change(f) : change) })), [])
  const set = useCallback(key => value => setForm(f => ({ ...f, [key]: value })), [])
  return { form, setForm, patch, set, dirty: JSON.stringify(form) !== start.current }
}

export function PdfField({ label = 'PDF file', file, onChange, hint }) {
  const picker = useFilePicker({ types: ['application/pdf'], photos: false, onPick: ([f]) => onChange(f) })
  return (
    <View style={{ gap: 7 }}>
      <Text variant="label">{label}</Text>
      {file && <Row><Icon name="pdf" /><Text style={{ flex: 1 }} numberOfLines={2}>{file.name}</Text><IconButton small icon="close" label="Remove the file" onPress={() => onChange(null)} /></Row>}
      <Button small icon="upload" title={file ? 'Change PDF' : 'Choose PDF'} onPress={picker.open} />
      {!!hint && <Text variant="small">{hint}</Text>}
    </View>
  )
}

export function PasswordPrompt({ title, message, confirmLabel = 'Confirm', danger = true, onConfirm, onClose }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit() {
    if (busy) return
    if (!password) { setError('Enter your password to continue'); return }
    setBusy(true)
    setError('')
    try { await onConfirm(password); onClose() } catch (e) { setError(getErrorMessage(e, 'Something went wrong. Please try again.')); setBusy(false) }
  }
  return (
    <Sheet title={title} onClose={onClose} footer={<><Button fill title="Cancel" disabled={busy} onPress={onClose} /><Button fill kind={danger ? 'solidDanger' : 'gold'} title={confirmLabel} busy={busy} disabled={!password} onPress={submit} /></>}>
      <Text>{message}</Text>
      <Input label="Your admin password" secret autoFocus value={password} onChange={v => { setPassword(v); setError('') }} error={error} autoComplete="current-password" onSubmitEditing={submit} />
    </Sheet>
  )
}
