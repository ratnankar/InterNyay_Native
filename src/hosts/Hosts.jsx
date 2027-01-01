import { useCallback, useEffect, useRef, useState } from 'react'
import { Image, View } from 'react-native'
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useApp } from '../context/AppContext'
import api from '../services/api'
import { registerCaptchaHost } from '../utils/captchaDesk'
import { registerConfirmHost } from '../utils/confirmDialog'
import { formatDisplayDate, formatTimestamp } from '../utils/dateUtils'
import { ApiError, getErrorMessage } from '../utils/errorMessages'
import useImportantNotifications from '../hooks/useImportantNotifications'
import { Button, Dialog, Icon, IconButton, Input, LinkText, makeStyles, Portal, radius, Row, Text, useColors } from '../ui'
import FileViewer from '../ui/FileViewer'
import DeviceHost from './DeviceHost'

const useStyles = makeStyles(c => ({
  toasts: { position: 'absolute', left: 14, right: 14, gap: 8, alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.dark ? '#22304c' : '#0a1628', borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 15, maxWidth: 520, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  captcha: { height: 84, flex: 1, backgroundColor: '#fff', borderRadius: radius.md },
}))

function Toasts() {
  const s = useStyles()
  const { toasts } = useApp()
  const insets = useSafeAreaInsets()
  if (!toasts.length) return null
  return (
    <Portal>
      <View style={[s.toasts, { top: insets.top + 10 }]} pointerEvents="none">
        {toasts.filter(t => !t.leaving).map(t => (
          <Animated.View key={t.id} entering={FadeInDown.duration(200)} exiting={FadeOut.duration(160)} style={s.toast} accessibilityLiveRegion="polite" accessibilityRole="alert">
            <Icon name={t.type === 'error' ? 'warning' : 'check'} color={t.type === 'error' ? '#ff9c94' : '#e6cf83'} />
            <Text variant="strong" color="#fff" style={{ flexShrink: 1 }}>{t.msg}</Text>
          </Animated.View>
        ))}
      </View>
    </Portal>
  )
}

function useQueue(register) {
  const [current, setCurrent] = useState(null)
  const active = useRef(null)
  const waiting = useRef([])
  const show = useCallback(item => { active.current = item; setCurrent(item) }, [])
  useEffect(() => register(data => new Promise((resolve, reject) => {
    const item = { data, resolve, reject, key: Math.random() }
    if (active.current) waiting.current.push(item)
    else show(item)
  })), [register, show])
  const finish = useCallback(settle => {
    if (!active.current) return
    settle(active.current)
    show(waiting.current.shift() || null)
  }, [show])
  return [current, finish]
}

function Confirms() {
  const [current, finish] = useQueue(registerConfirmHost)
  if (!current) return null
  const { title, message, confirmLabel, cancelLabel, danger } = current.data
  const settle = value => finish(item => item.resolve(value))
  return (
    <Dialog title={title} message={message} icon={danger ? 'trash' : 'warning'} danger={danger} onClose={() => settle(false)}>
      <Row gap={10}>
        <Button fill title={cancelLabel} onPress={() => settle(false)} />
        <Button fill title={confirmLabel} kind={danger ? 'solidDanger' : 'gold'} onPress={() => settle(true)} />
      </Row>
    </Dialog>
  )
}

function CaptchaDialog({ first, finish }) {
  const s = useStyles()
  const [challenge, setChallenge] = useState(first)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(first.message || '')
  const show = (res, note) => { setChallenge(res); setText(''); setProblem(note); setBusy(false) }

  async function submit() {
    if (busy) return
    if (!text.trim()) { setProblem('Type the CAPTCHA shown in the picture'); return }
    setBusy(true)
    setProblem('')
    try {
      const res = await api.captcha.answer(challenge.challengeId, text.trim())
      if (res && res.needsCaptcha === true) show(res, res.message || 'The CAPTCHA was wrong, type the new one')
      else finish(item => item.resolve(res))
    } catch (err) {
      finish(item => item.reject(err))
    }
  }

  async function newPicture() {
    setBusy(true)
    try { show(await api.captcha.refresh(challenge.challengeId), '') } catch (err) {
      setProblem(getErrorMessage(err, 'Could not get a new CAPTCHA'))
      setBusy(false)
    }
  }

  function cancel() {
    api.captcha.cancel(challenge.challengeId).catch(() => {})
    finish(item => item.reject(new ApiError('CAPTCHA was not entered, nothing was changed')))
  }

  return (
    <Dialog title="Type the CAPTCHA" message="eCourts needs a CAPTCHA before it shows this. Type the letters and numbers shown in the picture." onClose={cancel}>
      <Row>
        <Image source={{ uri: challenge.captchaImage }} style={s.captcha} resizeMode="contain" accessibilityLabel="CAPTCHA from eCourts" />
        <IconButton bordered icon="refresh" label="New picture" onPress={newPicture} disabled={busy} />
      </Row>
      <Input placeholder="CAPTCHA" value={text} onChange={v => { setText(v); setProblem('') }} maxLength={12} autoFocus autoCapitalize="none" autoCorrect={false} autoComplete="off" error={problem} disabled={busy} onSubmitEditing={submit} returnKeyType="done" />
      <Row gap={10}>
        <Button fill title="Cancel" onPress={cancel} />
        <Button fill kind="gold" title={busy ? 'Checking…' : 'Submit'} disabled={busy} onPress={submit} />
      </Row>
    </Dialog>
  )
}

function Captchas() {
  const [current, finish] = useQueue(registerCaptchaHost)
  return current ? <CaptchaDialog key={current.key} first={current.data} finish={finish} /> : null
}

function Preview() {
  const { docPreview, closeDocPreview } = useApp()
  return docPreview ? <FileViewer key={docPreview.url} viewer={docPreview} onClose={closeDocPreview} /> : null
}

const useNoticeStyles = makeStyles(c => ({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 18, paddingRight: 8, paddingVertical: 6, backgroundColor: c.navy },
  heading: { flex: 1 },
  meta: { rowGap: 2 },
  count: { flex: 1 },
  close: { minWidth: 110 },
}))

function ImportantNotifications() {
  const s = useNoticeStyles()
  const c = useColors()
  const { currentUser, addToast, setDocPreview } = useApp()
  const { current, remaining, dismiss } = useImportantNotifications(!!currentUser)
  if (!current) return null
  const close = () => dismiss(current.id)
  const view = () => api.notifications.preview(current.id).then(url => setDocPreview({ url, title: current.title })).catch(() => addToast('Could not open the PDF.', 'error'))
  return (
    <Dialog
      key={current.id}
      persistent
      onClose={close}
      header={(
        <View style={s.banner}>
          <Icon name="bell" size={15} color={c.gold} />
          <Text variant="smallStrong" color={c.gold} style={s.heading} accessibilityRole="header">Important notification</Text>
          <IconButton icon="close" label="Dismiss notification" color="#fff" small onPress={close} />
        </View>
      )}
      footer={(
        <>
          <Text variant="small" style={s.count}>{remaining > 1 ? `${remaining} important notifications waiting` : ''}</Text>
          <Button kind="gold" title={remaining > 1 ? 'Close & next' : 'Close'} onPress={close} style={s.close} />
        </>
      )}
    >
      <Row wrap gap={10} style={s.meta}>
        <Text variant="smallStrong" color={c.goldText}>{current.source}</Text>
        {!!current.date && <Text variant="caption">{formatDisplayDate(current.date)}</Text>}
        {!!current.createdAt && <Text variant="caption">Published {formatTimestamp(current.createdAt)}</Text>}
      </Row>
      <Text variant="title">{current.title}</Text>
      {!!current.message && <LinkText text={current.message} selectable />}
      {!!current.hasPdf && <Button icon="pdf" title="View attached PDF" onPress={view} />}
    </Dialog>
  )
}

export default function Hosts() {
  return (
    <>
      <ImportantNotifications />
      <Preview />
      <Confirms />
      <Captchas />
      <Toasts />
      <DeviceHost />
    </>
  )
}
