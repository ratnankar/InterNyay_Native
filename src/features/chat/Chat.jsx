import { useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, View } from 'react-native'
import { router } from 'expo-router'
import { formatContactDate } from '../../constants/contact'
import { parseSpecializations } from '../../constants/specializations'
import { useApp } from '../../context/AppContext'
import useChat from '../../hooks/useChat'
import useVoiceInput, { VOICE_LANGUAGES } from '../../hooks/useVoiceInput'
import { confirmDialog } from '../../utils/confirmDialog'
import { Button, Card, Empty, Icon, IconButton, Input, Loading, makeStyles, Notice, Press, Row, Select, Sheet, Text, useColors } from '../../ui'
import Message from './Message'

const OPEN_CASES = 'Show my open cases'
const PROMPTS = {
  advocate: ['What hearings do I have tomorrow?', 'Which clients have pending fees?', OPEN_CASES, 'Are any tasks overdue?', 'Draft a client update for my next hearing'],
  associate: ['What hearings do I have tomorrow?', OPEN_CASES, 'Which judges are on leave today?', 'Are any tasks overdue?', 'Draft a client update for my next hearing'],
}
const TYPES = {
  'criminal law': 'criminal', 'civil law': 'civil', 'family & matrimonial': 'family', 'property & real estate': 'property', 'consumer protection': 'consumer',
  'motor accident claims': 'motor accident', taxation: 'tax', 'labour & employment': 'labour', 'service matters': 'service',
}

function openCases(specialization) {
  const all = parseSpecializations(specialization)
  const type = all.length === 1 && TYPES[all[0].toLowerCase()]
  return type ? `Show my open ${type} cases` : OPEN_CASES
}

const useStyles = makeStyles(c => ({
  bar: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.surface },
  send: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.gold },
  off: { opacity: 0.45 },
  prompt: { borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, borderRadius: 14, paddingHorizontal: 15, paddingVertical: 13 },
}))

function History({ chat, onOpen, onNew }) {
  const c = useColors()
  const { conversations, activeId, historyLoading, historyError, removeConversation, removeAllConversations } = chat
  async function remove(x) { if (await confirmDialog(`Delete the chat "${x.title}"? This cannot be undone.`)) removeConversation(x.id) }
  async function removeAll() { if (await confirmDialog(`Delete all ${conversations.length} chats? This cannot be undone.`)) removeAllConversations() }
  return (
    <FlatList data={conversations} keyExtractor={x => String(x.id)} contentContainerStyle={{ padding: 16, gap: 10 }}
      ListHeaderComponent={(
        <View style={{ gap: 10 }}>
          <Row gap={8}><Button fill small kind="gold" icon="plus" title="New chat" onPress={onNew} />{conversations.length > 1 && <Button fill small kind="danger" title="Delete all" onPress={removeAll} />}</Row>
          {!!historyError && <Notice tone="error">{historyError}</Notice>}
          {historyLoading && <Loading />}
        </View>
      )}
      ListEmptyComponent={historyLoading ? null : <Empty icon="chat" title="No saved chats yet" note="Your conversations will appear here." />}
      renderItem={({ item: x }) => (
        <Row gap={4}>
          <Card onPress={() => onOpen(x.id)} label={x.title} style={[{ flex: 1, paddingVertical: 12, gap: 2 }, x.id === activeId && { borderColor: c.gold }]}><Text variant="strong" numberOfLines={2}>{x.title}</Text><Text variant="small">{formatContactDate(x.updatedAt)}{x.id === activeId ? ' · open now' : ''}</Text></Card>
          <IconButton icon="trash" label={`Delete chat ${x.title}`} color={c.critical} onPress={() => remove(x)} />
        </Row>
      )} />
  )
}

export default function Chat({ open, onClose }) {
  const s = useStyles()
  const c = useColors()
  const { isAssociate, currentUser } = useApp()
  const chat = useChat()
  const { messages, loading, historyLoading, enabled, loadStatus, loadHistory, send, newChat, openConversation, rate, confirmCard, cancelCard, showBrief, briefLoading, retry } = chat
  const [view, setView] = useState('chat')
  const [draft, setDraft] = useState('')
  const before = useRef('')
  const voice = useVoiceInput(spoken => {
    const base = before.current
    setDraft(spoken ? `${base}${base && !/\s$/.test(base) ? ' ' : ''}${spoken}` : base)
  })
  const prompts = useMemo(() => (isAssociate ? PROMPTS.associate : PROMPTS.advocate.map(p => (p === OPEN_CASES ? openCases(currentUser?.specialization) : p))), [isAssociate, currentUser?.specialization])
  const listed = useMemo(() => [...messages].reverse(), [messages])

  useEffect(() => { if (open && enabled === null) loadStatus() }, [open, enabled, loadStatus])
  useEffect(() => { if (open && enabled === true) loadHistory() }, [open, enabled, loadHistory])
  useEffect(() => { if (!open) { voice.cancel(); setView('chat') } }, [open])
  if (!open) return null

  function submit(text) {
    const value = String(text ?? draft).trim()
    if (!value || loading || enabled === false) return
    voice.cancel()
    setDraft('')
    send(value)
  }
  const fresh = () => { voice.cancel(); setDraft(''); newChat(); setView('chat') }
  async function choose(id) { voice.cancel(); setDraft(''); if (await openConversation(id)) setView('chat') }
  const off = enabled === false
  const canSend = !loading && !!draft.trim() && !off
  const back = view !== 'chat'
  return (
    <Sheet title={view === 'history' ? 'Previous chats' : view === 'settings' ? 'Assistant settings' : 'Assistant'} subtitle={back ? '' : 'Ask about your cases and hearings'} tall scroll={false} onClose={onClose}
      headerRight={back ? <IconButton icon="chat" label="Back to the chat" onPress={() => setView('chat')} /> : (
        <Row gap={0}>
          <IconButton icon="mic" label="Voice language" onPress={() => setView('settings')} />
          <IconButton icon="list" label="Previous chats" onPress={() => setView('history')} />
          <IconButton icon="plus" label="Start a new chat" disabled={messages.length === 0 && !loading} onPress={fresh} />
        </Row>
      )}>
      {view === 'history' && <History chat={chat} onOpen={choose} onNew={fresh} />}
      {view === 'settings' && (
        <View style={{ padding: 18, gap: 14 }}>
          <Select label="Speak in" value={voice.lang} disabled={!voice.supported || off} onChange={voice.setLang} options={VOICE_LANGUAGES.map(l => ({ value: l.code, label: l.label }))}
            hint={voice.supported ? 'The language you speak in when you use the mic.' : 'Voice input is not available on this phone.'} />
        </View>
      )}
      {view === 'chat' && (
        <>
          {messages.length > 0 ? (
            <FlatList inverted data={listed} keyExtractor={m => String(m.id)} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
              ListHeaderComponent={off ? <Notice tone="warn">The assistant isn't available right now. Please try again later or contact us.</Notice> : null}
              renderItem={({ item, index }) => <Message message={item} last={index === 0 && !loading} onRate={rate} onConfirm={confirmCard} onCancel={cancelCard} onAsk={submit} onRetry={retry} onContact={() => { onClose(); router.navigate('/contact') }} />} />
          ) : (
            <FlatList data={historyLoading ? [] : prompts} style={{ flex: 1 }} keyExtractor={p => p} contentContainerStyle={{ padding: 18, gap: 10 }} keyboardShouldPersistTaps="handled"
              ListHeaderComponent={historyLoading ? <Loading /> : (
                <View style={{ gap: 8, paddingBottom: 6 }}>
                  <Text variant="title">How can I help?</Text>
                  <Text>I can look up any case, client, hearing, fee, document, task, judge or court detail in your practice.</Text>
                  {off && <Notice tone="warn">The assistant isn't available right now. Please try again later or contact us.</Notice>}
                  <Button kind="gold" icon="calendar" title={briefLoading ? 'Preparing your brief…' : 'Daily brief'} busy={briefLoading} disabled={off} onPress={showBrief} />
                </View>
              )}
              renderItem={({ item: p }) => <Press style={[s.prompt, off && s.off]} disabled={off} onPress={() => submit(p)} label={p}><Text color={c.text}>{p}</Text></Press>} />
          )}
          {!!(voice.error || voice.listening) && <Row gap={8} style={{ paddingHorizontal: 16, paddingBottom: 6 }}><Icon name="mic" size={17} color={voice.error ? c.critical : c.goldText} /><Text variant="small" style={{ flex: 1 }}>{voice.error || 'Listening… speak now'}</Text></Row>}
          <View style={s.bar}>
            <IconButton bordered icon="mic" label={voice.listening ? 'Stop listening' : 'Speak your question'} color={voice.listening ? c.critical : c.goldText} disabled={!voice.supported || off} onPress={() => { if (!voice.listening) before.current = draft; voice.toggle() }} />
            <View style={{ flex: 1 }}><Input multiline rows={1} value={draft} onChange={setDraft} maxLength={2000} disabled={off} placeholder={voice.listening ? 'Listening…' : 'Ask anything about your practice'} /></View>
            <Press style={[s.send, !canSend && s.off]} disabled={!canSend} onPress={() => submit()} label="Send"><Icon name="send" size={21} color="#0a1628" /></Press>
          </View>
        </>
      )}
    </Sheet>
  )
}
