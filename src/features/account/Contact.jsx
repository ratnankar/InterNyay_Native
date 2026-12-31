import { useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { CONTACT_CATEGORIES, CONTACT_MESSAGE_MAX, CONTACT_MESSAGE_MIN, CONTACT_STATUS_LABELS, CONTACT_SUBJECT_MAX, formatContactDate } from '../../constants/contact'
import { useApp } from '../../context/AppContext'
import useSeeMore from '../../hooks/useSeeMore'
import useSessionState from '../../hooks/useSessionState'
import api from '../../services/api'
import { repliesSeen } from '../../shell/ShellContext'
import { getErrorMessage } from '../../utils/errorMessages'
import { Badge, Button, Card, Field, Input, LinkText, makeStyles, Notice, PageHeader, Row, Screen, Section, SeeMore, Select, Skeleton, Split, Text } from '../../ui'
import Attachments, { AttachmentPicker } from './Attachments'

const useStyles = makeStyles(c => ({
  mine: { backgroundColor: c.surface2, borderRadius: 14, padding: 13, gap: 6 },
  reply: { backgroundColor: c.goldTint, borderRadius: 14, padding: 13, gap: 6 },
}))

export default function Contact() {
  const s = useStyles()
  const { topic } = useLocalSearchParams()
  const { addToast } = useApp()
  const feedback = topic === 'feedback'
  const [form, setForm] = useState({ category: feedback ? 'Feedback' : CONTACT_CATEGORIES[0], subject: '', message: '' })
  const [files, setFiles] = useState([])
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [history, setHistory] = useState(null)
  const [problem, setProblem] = useState('')
  const [openId, setOpenId] = useSessionState('contact_open', null)
  const set = key => value => { setForm(f => ({ ...f, [key]: value })); if (key === 'message') setError('') }
  useEffect(() => { if (feedback) set('category')('Feedback') }, [feedback])
  const load = useCallback(async () => {
    setProblem('')
    try { setHistory((await api.contact.mine()) || []) } catch (e) { setHistory(h => h || []); setProblem(getErrorMessage(e, 'Could not load your messages')) }
  }, [])
  useEffect(() => { load() }, [load])
  const { visible, remaining, showMore } = useSeeMore(history || [], 'contact', 10)
  function toggle(m) {
    const opening = openId !== m.id
    setOpenId(opening ? m.id : null)
    if (!opening || !m.unreadReply) return
    setHistory(h => h.map(x => (x.id === m.id ? { ...x, unreadReply: false } : x)))
    api.contact.markSeen(m.id).then(repliesSeen).catch(() => {})
  }
  async function submit() {
    if (sending) return
    const length = form.message.trim().length
    if (length < CONTACT_MESSAGE_MIN) { setError(`Write at least ${CONTACT_MESSAGE_MIN} characters`); return }
    setSending(true)
    try {
      const data = { category: form.category, subject: form.subject.trim() || form.category, message: form.message.trim() }
      if (files.length) await api.contact.sendWithFiles(data, files)
      else await api.contact.send(data)
      addToast('Message sent — we will reply here or by email')
      setForm(f => ({ ...f, subject: '', message: '' }))
      setFiles([])
      load()
    } catch (e) {
      addToast(getErrorMessage(e, 'Could not send your message'), 'error')
    } finally {
      setSending(false)
    }
  }
  return (
    <Screen form onRefresh={load}>
      <PageHeader title={feedback ? 'Give Feedback' : 'Contact Us'} />
      <Split ratio={1.15} left={(
        <Card>
          <Text variant="heading">{feedback ? 'Tell us what to improve' : 'Send a message'}</Text>
          <Select label="Topic" required value={form.category} onChange={set('category')} options={CONTACT_CATEGORIES} searchable={false} />
          <Input label="Subject" value={form.subject} onChange={set('subject')} maxLength={CONTACT_SUBJECT_MAX} placeholder="A short summary (optional)" />
          <Input label="Message" required multiline rows={6} value={form.message} onChange={set('message')} maxLength={CONTACT_MESSAGE_MAX} error={error} hint={`${CONTACT_MESSAGE_MAX - form.message.length} characters left`} placeholder="Tell us what you need. For a problem, include what you were doing and what you saw." />
          <Field label="Attachments"><AttachmentPicker files={files} onChange={setFiles} disabled={sending} /></Field>
          <Button kind="gold" icon="send" title="Send message" busy={sending} onPress={submit} />
        </Card>
      )} right={(
        <>
          <Text variant="title">Your messages</Text>
          {!!problem && <Notice tone="error" action="Retry" onAction={load}>{problem}</Notice>}
          {!history && <Skeleton count={2} height={76} />}
          {history?.length === 0 && !problem && <Text>Messages you send will be listed here, along with any replies posted to your account.</Text>}
          {visible.map(m => {
            const replies = m.replies || []
            return (
              <Section key={m.id} title={m.subject} open={openId === m.id} onToggle={() => toggle(m)} summary={[m.category, formatContactDate(m.createdAt), replies.length > 0 && `${replies.length} repl${replies.length === 1 ? 'y' : 'ies'}`].filter(Boolean).join(' · ')}
                right={<View style={{ gap: 4, alignItems: 'flex-end' }}>{!!m.unreadReply && <Badge label="New reply" color="#C62828" />}<Badge label={CONTACT_STATUS_LABELS[m.status] || m.status} /></View>}>
                <View style={s.mine}><Text variant="small">You · {formatContactDate(m.createdAt)}</Text><LinkText text={m.message} /><Attachments attachments={m.attachments} load={api.contact.attachmentBlob} /></View>
                {replies.length === 0 && <Text variant="small">No reply here yet. We may also answer by email.</Text>}
                {replies.map(r => <View key={r.id} style={s.reply}><Row><Text variant="small">{r.adminName || 'InterNyay Support'} · {formatContactDate(r.createdAt)}</Text></Row><LinkText text={r.body} /></View>)}
              </Section>
            )
          })}
          <SeeMore remaining={remaining} onPress={showMore} />
        </>
      )} />
    </Screen>
  )
}
