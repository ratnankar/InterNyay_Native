import { useState } from 'react'
import { Linking, View } from 'react-native'
import { useApp } from '../../context/AppContext'
import useClockTick from '../../hooks/useClockTick'
import api from '../../services/api'
import { useBusy, useBusyPath } from '../../utils/busyStore'
import { copyText } from '../../utils/clipboard'
import { formatDisplayDate, hearingBoxPhase, hearingCountdown } from '../../utils/dateUtils'
import { getErrorMessage } from '../../utils/errorMessages'
import { Button, Icon, IconButton, makeStyles, radius, Row, Text, useColors } from '../../ui'

function hearingHref(value) {
  const text = String(value || '').trim()
  if (!text) return ''
  return /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text.replace(/^\/+/, '')}`
}

export function HearingLink({ href, grow }) {
  const { addToast } = useApp()
  const url = hearingHref(href)
  if (!url) return <Text variant="strong">—</Text>
  return (
    <Row gap={8}>
      <Button small grow={grow} icon="video" title="Join hearing" onPress={() => Linking.openURL(url).catch(() => addToast('Could not open the hearing link', 'error'))} />
      <IconButton small bordered icon="copy" size={18} label="Copy hearing link" onPress={async () => addToast((await copyText(url)) ? 'Link copied' : 'Could not copy the link')} />
    </Row>
  )
}

export function CauseListButton({ caseId, dateKey, onDone, hasNumber = true, full }) {
  const { addToast } = useApp()
  const c = useColors()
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
  if (hasNumber && !full) return <IconButton small icon="refresh" label={busy ? 'Checking the cause list…' : 'Refresh cause list number'} busy={busy} color={c.goldText} size={18} onPress={refresh} />
  return <Button small icon="refresh" busy={busy} title={busy ? 'Checking…' : full ? 'Refresh Cause List' : 'Get Cause List No.'} onPress={refresh} />
}

const useStyles = makeStyles(c => ({
  box: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surfaceAlt, borderRadius: radius.md, borderWidth: 1, borderColor: c.lineSoft, paddingVertical: 9, paddingHorizontal: 12 },
  soon: { backgroundColor: c.goldTint, borderColor: c.goldLine },
}))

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
        <Icon name="calendar" color={c.muted} />
        <Text variant="small" style={{ flex: 1 }}>Next hearing{'\n'}{formatDisplayDate(date)} has passed</Text>
        <Button small icon="refresh" busy={busy} title={busy ? 'Checking…' : 'Get new date'} onPress={refresh} />
      </View>
    )
  }
  if (phase === 'expired') return null
  const soon = countdown?.tone === 'soon'
  return (
    <View style={[s.box, soon && s.soon]}>
      <Icon name="calendar" color={soon ? c.goldText : c.muted} />
      <View style={{ flex: 1 }}><Text variant="small">Next hearing</Text><Text variant="strong">{formatDisplayDate(date)}</Text></View>
      {!!countdown && <Text variant="smallStrong" color={soon ? c.goldText : c.muted}>{countdown.text}</Text>}
    </View>
  )
}
