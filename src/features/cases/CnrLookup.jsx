import { useEffect, useRef, useState } from 'react'
import { Image } from 'react-native'
import api from '../../services/api'
import { getErrorMessage } from '../../utils/errorMessages'
import { cleanCnr } from '../../utils/text'
import { Button, ButtonRow, IconButton, Input, Loading, Notice, Row, Sheet, Text } from '../../ui'

export function CaptchaField({ image, value, onChange, onRefresh, onSubmit, problem, busy }) {
  return (
    <>
      <Row>
        <Image source={{ uri: image }} style={{ flex: 1, height: 84, backgroundColor: '#fff', borderRadius: 12 }} resizeMode="contain" accessibilityLabel="CAPTCHA from eCourts" />
        <IconButton bordered icon="refresh" label="New picture" disabled={busy} onPress={onRefresh} />
      </Row>
      <Input placeholder="CAPTCHA" value={value} onChange={onChange} maxLength={12} autoFocus autoCapitalize="none" autoCorrect={false} autoComplete="off" disabled={busy} error={problem} onSubmitEditing={onSubmit} returnKeyType="go" />
    </>
  )
}

export default function AddModeSheet({ initialCnr = '', hasCnr, onManual, onFetched, onFailed, onClose }) {
  const [step, setStep] = useState(initialCnr ? 'cnr' : 'choose')
  const [cnr, setCnr] = useState(initialCnr)
  const [busy, setBusy] = useState(!!initialCnr)
  const [problem, setProblem] = useState('')
  const [session, setSession] = useState({ id: '', image: '' })
  const [captcha, setCaptcha] = useState('')
  const attempt = useRef(0)
  const started = useRef(false)
  useEffect(() => () => { attempt.current = -1 }, [])

  const cancel = () => { attempt.current += 1; setBusy(false) }
  const close = () => { cancel(); onClose() }
  const back = to => { cancel(); setStep(to); setProblem('') }
  function showCaptcha(answer) {
    setSession({ id: answer.sessionId, image: answer.captchaImage })
    setCaptcha('')
    setProblem(answer.message || '')
    setStep('captcha')
  }
  const reject = message => { setProblem(message); setStep('cnr'); setBusy(false) }

  async function run(work, onError) {
    setProblem('')
    setBusy(true)
    attempt.current += 1
    const id = attempt.current
    try {
      const answer = await work()
      if (id !== attempt.current) return
      if (answer.status === 'DONE') onFetched(answer.detail, answer.sessionId)
      else if (answer.status === 'CAPTCHA' || answer.captchaImage) showCaptcha(answer)
      else reject(answer.message || 'This session expired, start again')
    } catch (e) {
      if (id === attempt.current) onError(e)
    } finally {
      if (id === attempt.current) setBusy(false)
    }
  }

  function lookup(raw) {
    const value = cleanCnr(raw)
    if (!/^[A-Z0-9]{16}$/.test(value)) { reject('Enter the 16-character CNR number'); return }
    if (hasCnr?.(value)) { reject('You already have a case with this CNR number'); return }
    run(() => api.cases.cnrStart(value), e => {
      const message = getErrorMessage(e, 'Could not reach eCourts')
      if (/already have a case/i.test(message)) reject(message)
      else onFailed(value, message)
    })
  }
  useEffect(() => {
    if (!initialCnr || started.current) return
    started.current = true
    lookup(initialCnr)
  }, [])
  const submit = () => {
    if (!captcha.trim()) { setProblem('Type the CAPTCHA shown in the picture'); return }
    run(() => api.cases.cnrAnswer(session.id, captcha.trim()), e => onFailed(cleanCnr(cnr), getErrorMessage(e, 'Could not read the case from eCourts')))
  }
  const newPicture = () => run(() => api.cases.cnrRefresh(session.id), e => setProblem(getErrorMessage(e, 'Could not get a new CAPTCHA')))

  return (
    <Sheet title="New Case" onClose={close} subtitle={step === 'choose' ? 'How do you want to add the case?' : step === 'captcha' ? `CNR ${cleanCnr(cnr)}` : ''}>
      {step === 'choose' && (
        <>
          <ButtonRow>
            <Button fill kind="gold" title="Add by CNR" onPress={() => setStep('cnr')} />
            <Button fill title="Add manually" onPress={onManual} />
          </ButtonRow>
          <Text variant="small">By CNR, the case details, hearing dates and orders are taken from eCourts, and the order PDFs are downloaded in the background. You type a CAPTCHA only when it cannot be read for you. Manually, you fill in the details yourself and no hearing dates or orders are brought in.</Text>
          <Text variant="small">A case of a Juvenile Justice Board has no CNR and its case number is optional: add it manually and choose the board as the court.</Text>
        </>
      )}
      {step === 'cnr' && !!busy && <><Loading text={`Contacting eCourts for ${cleanCnr(cnr)}…`} /><Button title="Stop" onPress={() => back('cnr')} /></>}
      {step === 'cnr' && !busy && (
        <>
          <Input label="CNR Number" value={cnr} onChange={v => { setCnr(v); setProblem('') }} placeholder="e.g. DLND020047882015" maxLength={30} autoCapitalize="characters" autoCorrect={false} autoFocus error={problem} onSubmitEditing={() => lookup(cnr)} returnKeyType="next"
            hint="eCourts may ask for a CAPTCHA next. If the case cannot be fetched, the form opens for you to fill in by hand." />
          <Row><Button fill title="Back" onPress={() => back('choose')} /><Button fill kind="gold" title="Next" onPress={() => lookup(cnr)} /></Row>
        </>
      )}
      {step === 'captcha' && (
        <>
          <Text>Type the letters and numbers shown by eCourts.</Text>
          <CaptchaField image={session.image} value={captcha} onChange={v => { setCaptcha(v); setProblem('') }} onRefresh={newPicture} onSubmit={submit} problem={problem} busy={busy} />
          <Row><Button fill title="Back" onPress={() => back('cnr')} /><Button fill kind="gold" busy={busy} title="Fetch case" onPress={submit} /></Row>
        </>
      )}
      {step !== 'cnr' && step !== 'captcha' && !!problem && <Notice tone="error">{problem}</Notice>}
    </Sheet>
  )
}
