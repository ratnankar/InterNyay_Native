import { useEffect, useState } from 'react'
import { Linking, View } from 'react-native'
import { CONTACT_MESSAGE_MAX, CONTACT_STATUS_LABELS, formatContactDate, REPLY_CHANNEL_TAGS, REPLY_CHANNELS } from '../../constants/contact'
import { useApp } from '../../context/AppContext'
import usePersistedState from '../../hooks/usePersistedState'
import useSessionState from '../../hooks/useSessionState'
import api from '../../services/api'
import { confirmDialog } from '../../utils/confirmDialog'
import { getErrorMessage } from '../../utils/errorMessages'
import { telLink } from '../../utils/jurisdiction'
import { Badge, Button, Card, Chips, Input, LinkText, makeStyles, Row, Segmented, Sheet, Text } from '../../ui'
import Attachments from '../account/Attachments'
import { Record, Records, Toolbar, useRecords } from './kit'

const STATUS = { NEW: '#C62828', READ: '#2B6CB0', RESOLVED: '#0F6E56' }
const ROLES = { ADVOCATE: 'Advocate', ASSOCIATE: 'Associate', VISITOR: 'Visitor' }
const SENT = { EMAIL: 'Reply emailed', ACCOUNT: 'Reply posted to their account', BOTH: 'Reply posted to their account and emailed' }
const landing = r => r.role === 'VISITOR' || r.accountId == null
const useStyles = makeStyles(c => ({ theirs: { backgroundColor: c.surface2, borderRadius: 14, padding: 13, gap: 6 }, ours: { backgroundColor: c.goldTint, borderRadius: 14, padding: 13, gap: 6 } }))

function Thread({ row, onChange, onStatus, onClose }) {
  const s = useStyles()
  const { addToast } = useApp()
  const [draft, setDraft] = useState('')
  const [channel, setChannel] = useState('BOTH')
  const [busy, setBusy] = useState(false)
  const outside = row.accountId == null
  async function send() {
    if (!draft.trim() || busy) return
    setBusy(true)
    const via = outside ? 'EMAIL' : channel
    try {
      const updated = await api.admin.contactMessages.reply(row.id, draft.trim(), via)
      onChange(updated)
      setDraft('')
      const last = (updated.replies || []).at(-1)
      if (last && last.channel !== 'ACCOUNT' && last.emailed === false) addToast('Posted to their account, but the email could not be sent', 'error')
      else addToast(SENT[via])
    } catch (e) {
      addToast(getErrorMessage(e, 'Could not send the reply'), 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet title={row.subject} subtitle={row.category} tall onClose={onClose} footer={<>{!landing(row) && <Button fill title={row.status === 'RESOLVED' ? 'Reopen' : 'Mark resolved'} onPress={() => onStatus(row, row.status === 'RESOLVED' ? 'READ' : 'RESOLVED')} />}<Button fill kind="gold" icon="send" title={outside ? 'Email reply' : 'Send reply'} busy={busy} disabled={!draft.trim()} onPress={send} /></>}>
      <Card>
        <Text variant="strong">{row.name} ({ROLES[row.role] || row.role || '—'})</Text>
        <LinkText text={row.email} />
        {!!row.phone && <Button small icon="phone" title={row.phone} style={{ alignSelf: 'flex-start' }} onPress={() => Linking.openURL(telLink(row.phone))} />}
      </Card>
      <View style={s.theirs}><Text variant="small">{row.name} · {formatContactDate(row.createdAt)}</Text><LinkText text={row.message} /><Attachments attachments={row.attachments} load={api.admin.contactMessages.attachmentBlob} /></View>
      {(row.replies || []).map(r => <View key={r.id} style={s.ours}><Text variant="small">{r.adminName} · {formatContactDate(r.createdAt)} · {REPLY_CHANNEL_TAGS[r.channel || 'BOTH'] || r.channel}{r.channel !== 'ACCOUNT' && r.emailed === false ? ' (email failed)' : ''}</Text><LinkText text={r.body} /></View>)}
      <Input label="Your reply" multiline rows={4} value={draft} onChange={setDraft} maxLength={CONTACT_MESSAGE_MAX} placeholder={`Write your reply to ${row.name}…`} />
      {outside ? <Text variant="small">This message came from the landing page, so your reply will be emailed to {row.email}.</Text>
        : <><Segmented label="Send reply via" options={REPLY_CHANNELS.map(c => ({ value: c.value, label: c.label }))} value={channel} onChange={setChannel} /><Text variant="small">{REPLY_CHANNELS.find(c => c.value === channel)?.hint}</Text></>}
    </Sheet>
  )
}

export default function Messages({ refreshKey, onLoaded }) {
  const { addToast } = useApp()
  const data = useRecords(() => api.admin.contactMessages.list(), 'Could not load messages', [refreshKey])
  const [source, setSource] = useSessionState('admin_contact_source', 'ACCOUNT')
  const [filter, setFilter] = usePersistedState('admin_contact_filter', 'ALL')
  const [search, setSearch] = useSessionState('admin_contact_search', '')
  const [openId, setOpenId] = useSessionState('admin_contact_open', null)
  useEffect(() => { if (!data.loading && !data.error) onLoaded?.(data.rows) }, [data.loading, data.rows])
  const inSource = data.rows.filter(r => landing(r) === (source === 'LANDING'))
  const fresh = isLanding => data.rows.filter(r => landing(r) === isLanding && r.status === 'NEW').length
  const count = status => (status === 'ALL' ? inSource.length : inSource.filter(r => r.status === status).length)
  const q = search.trim().toLowerCase()
  const visible = inSource.filter(r => (filter === 'ALL' || r.status === filter) && (!q || [r.name, r.email, r.subject, r.category, r.message].some(v => String(v || '').toLowerCase().includes(q))))
  const open = data.rows.find(r => r.id === openId)
  const replace = row => data.setRows(rs => rs.map(r => (r.id === row.id ? row : r)))
  async function setStatus(row, status) { try { replace(await api.admin.contactMessages.setStatus(row.id, status)) } catch (e) { addToast(getErrorMessage(e, 'Could not update the message'), 'error') } }
  async function remove(row) {
    if (!(await confirmDialog(`Delete the message "${row.subject}" from ${row.name}, including its replies? This cannot be undone.`))) return
    try { await api.admin.contactMessages.remove(row.id); data.setRows(rs => rs.filter(r => r.id !== row.id)); addToast('Message deleted') } catch (e) { addToast(getErrorMessage(e, 'Delete failed'), 'error') }
  }
  const label = (text, n) => (n > 0 ? `${text} (${n} new)` : text)
  return (
    <>
      <Segmented options={[{ value: 'ACCOUNT', label: label('Accounts', fresh(false)) }, { value: 'LANDING', label: label('Landing page', fresh(true)) }]} value={source} onChange={v => { setSource(v); setFilter('ALL') }} />
      <Toolbar search={search} onSearch={setSearch} placeholder="Search messages"><Chips filter options={['ALL', 'NEW', 'READ', ...(source === 'LANDING' ? [] : ['RESOLVED'])].map(v => ({ value: v, label: v === 'ALL' ? 'All' : CONTACT_STATUS_LABELS[v], count: count(v) }))} value={filter} onChange={setFilter} /></Toolbar>
      <Records data={data} items={visible} noun="message" empty="No messages" resetKey={`${source}|${filter}|${search}`} renderItem={r => (
        <Record key={r.id} title={r.subject} note={`${r.name} · ${r.email}`} accent={r.status === 'NEW' ? '#C62828' : undefined} badges={<Badge label={CONTACT_STATUS_LABELS[r.status] || r.status} color={STATUS[r.status]} />} rows={[{ label: 'Topic', value: r.category }, { label: 'Received', value: formatContactDate(r.createdAt) }]}>
          {(r.replies || []).length > 0 && <Text variant="small">{r.replies.length} repl{r.replies.length === 1 ? 'y' : 'ies'}</Text>}
          <Row gap={8}><Button small kind="gold" title="View / Reply" onPress={() => { setOpenId(r.id); if (r.status === 'NEW') setStatus(r, 'READ') }} /><Button small kind="danger" icon="trash" title="Delete" onPress={() => remove(r)} /></Row>
        </Record>
      )} />
      {open && <Thread key={open.id} row={open} onChange={replace} onStatus={setStatus} onClose={() => setOpenId(null)} />}
    </>
  )
}
