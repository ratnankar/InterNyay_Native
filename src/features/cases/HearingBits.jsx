import { useState } from 'react'
import { Linking, View } from 'react-native'
import { useApp } from '../../context/AppContext'
import useClockTick from '../../hooks/useClockTick'
import api from '../../services/api'
import { useBusy, useBusyPath } from '../../utils/busyStore'
import { copyText } from '../../utils/clipboard'
import { formatDisplayDate, hearingBoxPhase, hearingCountdown } from '../../utils/dateUtils'
import { getErrorMessage } from '../../utils/errorMessages'
import { Button, FONT, Icon, IconButton, makeStyles, Press, radius, Row, Text, useColors } from '../../ui'

const useStyles = makeStyles(c => ({
  box: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, backgroundColor: c.goldTint, borderRadius: 10, borderWidth: 1, borderColor: c.line, paddingVertical: 4, paddingLeft: 6, paddingRight: 11 },
  boxQuiet: { backgroundColor: c.surface2 },
  boxIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  boxLabel: { fontFamily: FONT.bold, fontSize: 12, lineHeight: 17, letterSpacing: 0.6, textTransform: 'uppercase', color: c.goldText },
  boxText: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 9 },
  boxDate: { fontFamily: FONT.bold, fontSize: 13.5, lineHeight: 19, color: c.text },
  newDate: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28, paddingHorizontal: 11, borderRadius: radius.pill, backgroundColor: c.surface },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 24, paddingHorizontal: 9, borderRadius: radius.pill, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface2 },
  tagPlain: { backgroundColor: 'transparent' },
  tagText: { fontFamily: FONT.bold, fontSize: 12.5, lineHeight: 17, color: c.text },
  join: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 26, paddingLeft: 8, paddingRight: 11, borderRadius: radius.pill, borderWidth: 1, borderColor: c.goldLine, backgroundColor: c.goldTint },
  round: { width: 25, height: 25, borderRadius: 13 },
}))

function hearingHref(value) {
  const text = String(value || '').trim()
  if (!text) return ''
  return /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text.replace(/^\/+/, '')}`
}

export function Tag({ children, tone }) {
  const s = useStyles()
  return <View style={[s.tag, tone === 'plain' && s.tagPlain]}><Text style={s.tagText}>{children}</Text></View>
}

export function HearingLink({ href }) {
  const s = useStyles()
  const c = useColors()
  const { addToast } = useApp()
  const url = hearingHref(href)
  if (!url) return <Text variant="strong">—</Text>
  return (
    <Row gap={6}>
      <Press style={s.join} hitSlop={7} role="link" label="Join hearing" onPress={() => Linking.openURL(url).catch(() => addToast('Could not open the hearing link', 'error'))}>
        <Icon name="video" size={14} color={c.goldText} /><Text variant="smallStrong" color={c.text}>Join hearing</Text>
      </Press>
      <IconButton small bordered icon="copy" size={13} style={s.round} label="Copy hearing link" onPress={async () => addToast((await copyText(url)) ? 'Link copied' : 'Could not copy the link')} />
    </Row>
  )
}

export function CauseListButton({ caseId, dateKey, onDone, hasNumber = true, full }) {
  const { addToast } = useApp()
  const c = useColors()
  const s = useStyles()
  const [working, setWorking] = useState(false)
  const running = useBusy('POST', `/cases/${caseId}/cause-list/refresh`, { date: dateKey })
  const busy = working || running
  async function refresh() {
    if (busy) return
    setWorking(true)
    try {
      const r = await api.cases.refreshCauseList(caseId, dateKey)
      addToast(r.status === 'UPDATED' && r.causeListNo != null ? `Cause list number updated: ${r.causeListNo}` : r.message || 'Cause list checked', ['UPDATED', 'UNCHANGED'].includes(r.status) ? undefined : 'error')
      onDone?.()
    } catch (err) {
      addToast(getErrorMessage(err, 'Could not refresh the cause list'), 'error')
    } finally {
      setWorking(false)
    }
  }
  if (hasNumber && !full) return <IconButton small icon="refresh" label={busy ? 'Checking the cause list…' : 'Refresh cause list number'} busy={busy} bordered color={c.goldText} size={13} style={s.round} onPress={refresh} />
  if (!full) return <Press style={[s.tag, s.tagPlain]} hitSlop={6} disabled={busy} label="Get cause list number" onPress={refresh}><Icon name="refresh" size={13} color={c.text} /><Text style={s.tagText}>{busy ? 'Checking…' : 'Get Cause List No.'}</Text></Press>
  return <Button small icon="refresh" busy={busy} title={busy ? 'Checking…' : 'Refresh Cause List'} onPress={refresh} />
}

export function HearingBox({ label, value, note, tone, quiet }) {
  const s = useStyles()
  const c = useColors()
  return (
    <View style={[s.box, quiet && s.boxQuiet]}>
      <View style={s.boxIcon}><Icon name="calendar" size={14} color={quiet ? c.muted : c.goldText} /></View>
      <View style={s.boxText}>
        <Text style={[s.boxLabel, quiet && { color: c.muted }]}>{label}</Text>
        <Text style={[s.boxDate, quiet && { color: c.textMid }]}>{value}</Text>
      </View>
      {!!note && <Text variant="smallStrong" color={tone} style={{ fontSize: 12 }}>{note}</Text>}
    </View>
  )
}

export function NextHearingBox({ date, onRefresh, busyPath }) {
  const s = useStyles()
  const c = useColors()
  const now = useClockTick()
  const [working, setWorking] = useState(false)
  const busy = useBusyPath(busyPath) || working
  const phase = hearingBoxPhase(date, now)
  const countdown = phase === 'normal' || phase === 'refresh' ? hearingCountdown(date) : null
  async function refresh() {
    if (busy || !onRefresh) return
    setWorking(true)
    try { await onRefresh() } finally { setWorking(false) }
  }
  if (phase !== 'normal' && onRefresh) {
    return (
      <View style={s.box}>
        <View style={s.boxIcon}><Icon name="calendar" size={14} color={c.goldText} /></View>
        <Text style={[s.boxLabel, { flex: 1 }]}>Next Hearing</Text>
        <Press style={s.newDate} hitSlop={6} disabled={busy} label="Get new date" onPress={refresh}>
          <Icon name="refresh" size={14} color={c.goldText} /><Text variant="smallStrong" color={c.goldText} style={{ fontSize: 12 }}>{busy ? 'Checking…' : 'Get new date'}</Text>
        </Press>
      </View>
    )
  }
  if (phase === 'expired') return null
  const soon = countdown?.tone === 'soon'
  return (
    <HearingBox label="Next Hearing" value={formatDisplayDate(date)} note={countdown?.text} tone={soon ? c.sunday : c.muted} />
  )
}
