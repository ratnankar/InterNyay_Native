import { useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, Pressable, ScrollView, TextInput, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { formatContactDate } from '../../constants/contact'
import { parseSpecializations } from '../../constants/specializations'
import { useApp } from '../../context/AppContext'
import useChat from '../../hooks/useChat'
import useVoiceInput, { VOICE_LANGUAGES } from '../../hooks/useVoiceInput'
import { confirmDialog } from '../../utils/confirmDialog'
import { FILL, FONT, FloatingWindow, Loading, makeStyles, Notice, Press, Select, Text, useColors, useLayout } from '../../ui'
import ChatIcon from './ChatIcon'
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

const HEADER = ['#0d2347', '#0a1628', '#07101f']
const BLUE = ['#1d4ed8', '#16386f']

const useStyles = makeStyles(c => ({
  header: { paddingTop: 7, paddingLeft: 14, paddingRight: 8, paddingBottom: 9, borderBottomWidth: 1, borderBottomColor: 'rgba(201, 168, 76, 0.35)' },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginBottom: 5, backgroundColor: 'rgba(255, 255, 255, 0.4)' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontFamily: FONT.heading, fontSize: 15, lineHeight: 20 },
  tool: { width: 41, height: 41, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  toolOn: { backgroundColor: 'rgba(255, 255, 255, 0.12)' },
  body: { flex: 1, backgroundColor: c.surfaceAlt },
  bar: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 13, paddingTop: 9, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.surface },
  mic: { width: 42, height: 42, borderRadius: 10, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' },
  micOn: { borderColor: c.critical, backgroundColor: c.criticalTint },
  input: { flex: 1, minHeight: 42, maxHeight: 124, borderWidth: 1, borderColor: c.input, borderRadius: 13, backgroundColor: c.surface, paddingHorizontal: 12, paddingVertical: 9, fontFamily: FONT.body, fontSize: 16, lineHeight: 22, color: c.text, textAlignVertical: 'center' },
  send: { width: 42, height: 42, borderRadius: 10, overflow: 'hidden' },
  sendFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.5 },
  prompts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  prompt: { flexGrow: 1, flexBasis: '46%', minHeight: 54, justifyContent: 'center', borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 },
  brief: { borderColor: c.gold, backgroundColor: c.goldTint },
  popover: { position: 'absolute', top: 62, right: 128, width: 236, padding: 12, gap: 4, borderRadius: 11, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, shadowColor: '#0a1628', shadowOpacity: 0.22, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 10 },
  historyTop: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, minHeight: 34, marginBottom: 2 },
  pill: { height: 31, paddingHorizontal: 12, borderRadius: 16, justifyContent: 'center' },
  pillNew: { borderWidth: 1.5, borderColor: c.gold, backgroundColor: c.surface },
  saved: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, borderRadius: 10 },
  savedOn: { borderColor: c.gold, backgroundColor: c.goldTint },
  savedOpen: { flex: 1, minWidth: 0, paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  remove: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  voice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 6, backgroundColor: c.surface },
}))

function Tool({ icon, label, onPress, active, disabled }) {
  const s = useStyles()
  return <Press style={[s.tool, active && s.toolOn, disabled && { opacity: 0.4 }]} label={label} disabled={disabled} state={active === undefined ? undefined : { selected: active }} onPress={onPress}><ChatIcon name={icon} color="#fff" /></Press>
}

function History({ chat, onOpen, onNew }) {
  const s = useStyles()
  const c = useColors()
  const { conversations, activeId, historyLoading, historyError, removeConversation, removeAllConversations } = chat
  async function remove(x) { if (await confirmDialog(`Delete the chat "${x.title}"? This cannot be undone.`)) removeConversation(x.id) }
  async function removeAll() { if (await confirmDialog(`Delete all ${conversations.length} chats? This cannot be undone.`)) removeAllConversations() }
  return (
    <FlatList data={conversations} keyExtractor={x => String(x.id)} style={s.body} contentContainerStyle={{ padding: 13, gap: 8 }}
      ListHeaderComponent={(
        <View style={{ gap: 8 }}>
          <View style={s.historyTop}>
            <Text variant="subheading" style={{ flex: 1, fontFamily: FONT.bold }}>Previous chats</Text>
            {conversations.length > 1 && <Press style={s.pill} onPress={removeAll} label="Delete all"><Text variant="label" color={c.critical}>Delete all</Text></Press>}
            <Press style={[s.pill, s.pillNew]} onPress={onNew} label="New chat"><Text variant="label" color={c.text} style={{ fontFamily: FONT.bold }}>+ New chat</Text></Press>
          </View>
          {!!historyError && <Notice tone="error">{historyError}</Notice>}
          {historyLoading && <Loading />}
        </View>
      )}
      ListEmptyComponent={historyLoading ? null : <Text variant="small" center style={{ paddingVertical: 18 }}>No saved chats yet. Your conversations will appear here.</Text>}
      renderItem={({ item: x }) => (
        <View style={[s.saved, x.id === activeId && s.savedOn]}>
          <Press style={s.savedOpen} onPress={() => onOpen(x.id)} label={x.title} scale={0.99}><Text variant="subheading" numberOfLines={1}>{x.title}</Text><Text variant="caption">{formatContactDate(x.updatedAt)}{x.id === activeId ? ' · open now' : ''}</Text></Press>
          <Press style={s.remove} onPress={() => remove(x)} label={`Delete chat ${x.title}`}><ChatIcon name="trash" size={17} color={c.faint} /></Press>
        </View>
      )} />
  )
}

export default function Chat({ open, onClose }) {
  const s = useStyles()
  const c = useColors()
  const { isAssociate, currentUser } = useApp()
  const chat = useChat()
  const { messages, loading, historyLoading, enabled, loadStatus, loadHistory, send, newChat, openConversation, rate, confirmCard, cancelCard, showBrief, briefLoading, retry } = chat
  const insets = useSafeAreaInsets()
  const { narrow } = useLayout()
  const [view, setView] = useState('chat')
  const [settings, setSettings] = useState(false)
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
  useEffect(() => { if (!open) { voice.cancel(); setSettings(false); setView('chat') } }, [open])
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
  const unavailable = <Notice tone="warn">The assistant isn't available right now. Please try again later or contact us.</Notice>
  function toggleMic() {
    if (!voice.listening) before.current = draft
    voice.toggle()
  }

  const header = (
    <LinearGradient colors={HEADER} locations={[0, 0.6, 1]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={s.header}>
      <View style={s.handle} />
      <View style={s.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.title} color="#C9A84C" numberOfLines={1} accessibilityRole="header">InterNyay Assistant</Text>
          <Text variant="caption" color="rgba(255, 255, 255, 0.72)" numberOfLines={1}>Ask about your cases, clients and hearings</Text>
        </View>
        <View style={{ flexDirection: 'row' }}>
          <Tool icon="settings" label="Assistant settings" active={settings} onPress={() => setSettings(v => !v)} />
          <Tool icon="plus" label="Start a new chat" disabled={view === 'chat' && messages.length === 0 && !loading} onPress={fresh} />
          <Tool icon="history" label="Previous chats" active={view === 'history'} onPress={() => setView(v => (v === 'history' ? 'chat' : 'history'))} />
          <Tool icon="down" label="Minimize assistant" onPress={onClose} />
        </View>
      </View>
    </LinearGradient>
  )

  return (
    <FloatingWindow header={header} onClose={onClose} onBack={() => (settings ? setSettings(false) : view === 'history' ? setView('chat') : onClose())}>
      {view === 'history' && <History chat={chat} onOpen={choose} onNew={fresh} />}
      {view === 'chat' && (
        <>
          {messages.length > 0 ? (
            <FlatList inverted data={listed} keyExtractor={m => String(m.id)} style={s.body} contentContainerStyle={{ padding: 13, gap: 11, flexGrow: 1, justifyContent: 'flex-end' }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
              ListHeaderComponent={off ? unavailable : null}
              renderItem={({ item, index }) => <Message message={item} last={index === 0 && !loading} onRate={rate} onConfirm={confirmCard} onCancel={cancelCard} onAsk={submit} onRetry={retry} onContact={() => { onClose(); router.navigate('/contact') }} />} />
          ) : (
            <ScrollView style={s.body} contentContainerStyle={{ padding: 13, gap: 6 }} keyboardShouldPersistTaps="handled">
              {historyLoading ? <Loading /> : (
                <>
                  <Text variant="title">How can I help?</Text>
                  <Text color={c.muted}>I can look up any case, client, hearing, fee, document, task, judge or court detail in your practice.</Text>
                  {off && unavailable}
                  <View style={s.prompts}>
                    <Press style={[s.prompt, s.brief, (off || briefLoading) && s.off]} disabled={off || briefLoading} onPress={showBrief} label="Daily brief"><Text color={c.text} style={{ fontFamily: FONT.bold }}>{briefLoading ? 'Preparing your brief…' : 'Daily brief'}</Text></Press>
                    {prompts.map(p => <Press key={p} style={[s.prompt, off && s.off]} disabled={off} onPress={() => submit(p)} label={p}><Text color={c.text}>{p}</Text></Press>)}
                  </View>
                </>
              )}
            </ScrollView>
          )}
          {!!(voice.error || voice.listening) && <View style={s.voice}><ChatIcon name="mic" size={16} color={voice.error ? c.critical : c.goldText} /><Text variant="small" color={voice.error ? c.critical : c.muted} style={{ flex: 1 }}>{voice.error || 'Listening… speak now'}</Text></View>}
          <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 9) }]}>
            <Press style={[s.mic, voice.listening && s.micOn, (!voice.supported || off) && s.off]} label={voice.listening ? 'Stop listening' : 'Speak your question'} disabled={!voice.supported || off} onPress={toggleMic}><ChatIcon name="mic" color={voice.listening ? c.critical : c.text} /></Press>
            <TextInput style={s.input} multiline rows={1} value={draft} onChangeText={setDraft} maxLength={2000} editable={!off} placeholder={voice.listening ? 'Listening…' : narrow ? 'Ask anything…' : 'Ask anything about your practice'} placeholderTextColor={c.faint} accessibilityLabel="Ask anything about your practice" maxFontSizeMultiplier={1.4} />
            <Press style={[s.send, !canSend && s.off]} disabled={!canSend} onPress={() => submit()} label="Send">
              <LinearGradient colors={BLUE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.sendFill}><ChatIcon name="send" color="#fff" /></LinearGradient>
            </Press>
          </View>
        </>
      )}

      {settings && (
        <>
          <Pressable style={FILL} onPress={() => setSettings(false)} accessibilityLabel="Close settings" />
          <View style={s.popover}>
            <Select label="Speak in" value={voice.lang} disabled={!voice.supported || off} onChange={lang => { voice.setLang(lang); setSettings(false) }} options={VOICE_LANGUAGES.map(l => ({ value: l.code, label: l.label }))}
              hint={voice.supported ? 'The language you speak in when you use the mic.' : 'Voice input is not available on this phone.'} />
          </View>
        </>
      )}
    </FloatingWindow>
  )
}
