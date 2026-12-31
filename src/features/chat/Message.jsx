import { memo, useState } from 'react'
import { ActivityIndicator, Linking, Text as RNText, View } from 'react-native'
import { copyText } from '../../utils/clipboard'
import { Button, FONT, Icon, IconButton, LinkText, makeStyles, Row, Text, useColors } from '../../ui'

const BULLET = /^\s*[-*•]\s+(.*)$/
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/
const SAFE = /^(?:https?:\/\/|mailto:|tel:)/i
const MARKUP = /(\[[^\]]+\]\([^)\s]+\)|\*\*[^*]+\*\*)/g
const LINK = /^\[([^\]]+)\]\(([^)\s]+)\)$/
const FOLLOW = {
  "Today's hearings": 'Give me a short rundown of my hearings today',
  "Tomorrow's hearings": 'Give me a short rundown of my hearings tomorrow',
  'Overdue tasks': 'Which tasks are overdue?',
}

const useStyles = makeStyles(c => ({
  user: { alignSelf: 'flex-end', maxWidth: '86%', backgroundColor: c.ink, borderRadius: 18, borderBottomRightRadius: 5, paddingHorizontal: 15, paddingVertical: 11 },
  bot: { alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: 18, borderBottomLeftRadius: 5, borderWidth: 1, borderColor: c.line, paddingHorizontal: 15, paddingVertical: 12, gap: 9 },
  failed: { borderColor: c.critical, backgroundColor: c.criticalTint },
  item: { flexDirection: 'row', gap: 8 },
  card: { borderWidth: 1, borderColor: c.goldLine, backgroundColor: c.goldTint, borderRadius: 14, padding: 13, gap: 8 },
}))

function blocks(text) {
  const out = []
  let list = null
  const flush = () => { if (list) out.push(list); list = null }
  String(text || '').split('\n').forEach(raw => {
    const line = raw.trimEnd()
    if (!line.trim()) { flush(); return }
    const bullet = line.match(BULLET)
    const numbered = line.match(NUMBERED)
    if (!bullet && !numbered) { flush(); out.push({ text: line.trim() }); return }
    const ordered = !bullet
    if (!list || list.ordered !== ordered) { flush(); list = { ordered, items: [] } }
    list.items.push((bullet || numbered)[1])
  })
  flush()
  return out
}

function Rich({ text }) {
  const c = useColors()
  return (
    <Text selectable color={c.text} style={{ flexShrink: 1 }}>
      {text.split(MARKUP).map((part, i) => {
        const link = part.match(LINK)
        if (link) {
          const href = /^www\./i.test(link[2]) ? `https://${link[2]}` : link[2]
          return SAFE.test(href) ? <RNText key={i} style={{ color: c.onhold, textDecorationLine: 'underline' }} accessibilityRole="link" onPress={() => Linking.openURL(href).catch(() => {})}>{link[1]}</RNText> : link[1]
        }
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <RNText key={i} style={{ fontFamily: FONT.bold }}><LinkText bare text={part.slice(2, -2)} /></RNText>
        return <LinkText key={i} bare text={part} />
      })}
    </Text>
  )
}

function Brief({ brief, onAsk }) {
  const sections = Array.isArray(brief?.sections) ? brief.sections : []
  const date = new Date(`${brief?.date}T00:00:00`)
  return (
    <View style={{ gap: 11 }}>
      <View><Text variant="heading">Daily brief</Text>{!Number.isNaN(date.getTime()) && <Text variant="small">{date.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}</Text>}</View>
      {sections.length === 0 && <Text>Nothing needs your attention today: no hearings today or tomorrow, no overdue tasks.</Text>}
      {sections.map(x => (
        <View key={x.title} style={{ gap: 6 }}>
          <Text variant="strong">{x.title}</Text>
          {x.items.map((item, i) => <Text key={i}>• {item}</Text>)}
          {x.more > 0 && <Text variant="small">and {x.more} more</Text>}
          {!!FOLLOW[x.title] && <Button small title="Ask about this" style={{ alignSelf: 'flex-start' }} onPress={() => onAsk(FOLLOW[x.title])} />}
        </View>
      ))}
    </View>
  )
}

function ActionCard({ card, onConfirm, onCancel }) {
  const s = useStyles()
  const c = useColors()
  const state = card.state || 'pending'
  return (
    <View style={s.card}>
      <Text variant="subheading">{card.title}</Text>
      {(Array.isArray(card.lines) ? card.lines : []).map((l, i) => <Text key={i}>{l}</Text>)}
      {['pending', 'working'].includes(state) && <Row><Button fill small title="Cancel" disabled={state === 'working'} onPress={onCancel} /><Button fill small kind="gold" title={card.confirmLabel || 'Confirm'} busy={state === 'working'} onPress={onConfirm} /></Row>}
      {['done', 'error'].includes(state) && <Row gap={7}><Icon name={state === 'done' ? 'check' : 'warning'} size={18} color={state === 'done' ? c.active : c.critical} /><Text style={{ flex: 1 }}>{card.result}</Text></Row>}
      {state === 'cancelled' && <Text variant="small">Cancelled. Nothing was changed.</Text>}
    </View>
  )
}

function Tools({ message: m, onRate }) {
  const c = useColors()
  const [copied, setCopied] = useState(false)
  async function copy() {
    if (await copyText(String(m.content || '').replace(/\*\*/g, ''))) { setCopied(true); setTimeout(() => setCopied(false), 1500) }
  }
  return (
    <Row gap={2}>
      <IconButton small icon={copied ? 'check' : 'copy'} size={17} color={c.muted} label={copied ? 'Copied' : 'Copy the answer'} onPress={copy} />
      {!!m.serverId && <IconButton small icon="thumb-up" size={17} color={m.rating === 1 ? c.active : c.muted} label="Good answer" onPress={() => onRate(m.id, 1)} />}
      {!!m.serverId && <IconButton small icon="thumb-down" size={17} color={m.rating === -1 ? c.critical : c.muted} label="Poor answer" onPress={() => onRate(m.id, -1)} />}
    </Row>
  )
}

export default memo(function Message({ message: m, last, onRate, onConfirm, onCancel, onAsk, onRetry, onContact }) {
  const s = useStyles()
  const c = useColors()
  if (m.role === 'user') return <View style={s.user}><LinkText text={m.content} color="#fff" /></View>
  const waiting = m.streaming && !m.content
  return (
    <View>
      <View style={[s.bot, m.error && s.failed]}>
        {!!m.brief && <Brief brief={m.brief} onAsk={onAsk} />}
        {waiting ? <Row gap={9}><ActivityIndicator color={c.gold} /><Text color={c.muted}>{m.status || 'Thinking…'}</Text></Row>
          : blocks(m.content).map((b, i) => (b.items ? b.items.map((item, j) => <View key={`${i}-${j}`} style={s.item}><Text color={c.goldText}>{b.ordered ? `${j + 1}.` : '•'}</Text><Rich text={item} /></View>) : <Rich key={i} text={b.text} />))}
        {!!m.streaming && !!m.content && !!m.status && <Text variant="small">{m.status}</Text>}
        {!!m.card && <ActionCard card={m.card} onConfirm={() => onConfirm(m.id)} onCancel={() => onCancel(m.id)} />}
        {m.action === 'contact' && !m.streaming && <Button small kind="gold" title="Open Contact Us" onPress={onContact} />}
        {!!m.error && last && <Button small icon="refresh" title="Try again" onPress={() => onRetry(m.id)} />}
      </View>
      {!m.streaming && !m.error && !m.brief && !!m.content && <Tools message={m} onRate={onRate} />}
    </View>
  )
})
