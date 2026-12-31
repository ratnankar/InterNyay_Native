import { useState } from 'react'
import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { getErrorMessage } from '../../utils/errorMessages'
import { Button, Card, Field, Icon, Input, makeStyles, Notice, PinInput, Row, Screen, Text } from '../../ui'
import { View } from 'react-native'
import GoogleButton from './GoogleButton'
import { googleEnabled } from './google'

const useStyles = makeStyles(c => ({
  card: { maxWidth: 440, width: '100%', alignSelf: 'center', alignItems: 'stretch', marginTop: 20, gap: 13, padding: 18 },
  icon: { width: 46, height: 46, borderRadius: 23, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
}))

export default function TransactionGate() {
  const s = useStyles()
  const { currentUser, unlockTransactions, updateCurrentUser } = useApp()
  const [forgot, setForgot] = useState(false)
  const [pin, setPin] = useState('')
  const [password, setPassword] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const noPassword = currentUser?.passwordSet === false
  const view = currentUser?.txnPinSet !== true ? 'create' : forgot ? 'reset' : 'enter'
  const needsPassword = view === 'reset' && !noPassword
  const needsGoogle = view === 'reset' && noPassword

  async function submitPin(code) {
    if (busy || code.length !== 4) return
    setBusy(true)
    setError('')
    try {
      await api.auth.verifyTxnPin(code)
      unlockTransactions()
    } catch (e) {
      setError(getErrorMessage(e, 'Incorrect PIN'))
      setPin('')
    } finally {
      setBusy(false)
    }
  }

  async function submitNewPin(idToken) {
    if (busy) return
    if (needsPassword && !password) { setError('Enter your password'); return }
    if (newPin.length !== 4) { setError('Enter a 4-digit PIN'); return }
    if (newPin !== confirmPin) { setError('The two PINs do not match'); return }
    setBusy(true)
    setError('')
    try {
      updateCurrentUser(await api.auth.resetTxnPin(needsPassword ? password : '', newPin, typeof idToken === 'string' ? idToken : undefined))
      unlockTransactions()
    } catch (e) {
      setError(getErrorMessage(e, 'Could not save the PIN'))
    } finally {
      setBusy(false)
    }
  }

  const back = () => { setForgot(false); setPassword(''); setNewPin(''); setConfirmPin(''); setError('') }
  const creating = view === 'create'

  return (
    <Screen form>
      <Card style={s.card}>
        <View style={s.icon}><Icon name="lock" color="#C9A84C" size={21} /></View>
        {view === 'enter' ? (
          <>
            <Text variant="title" center>Enter your PIN</Text>
            <Text center>Enter your 4-digit PIN to view Transactions{currentUser?.name ? `, ${currentUser.name}` : ''}.</Text>
            <PinInput label="Transactions PIN" value={pin} onChange={setPin} onComplete={submitPin} disabled={busy} autoFocus />
            {!!error && <Notice tone="error">{error}</Notice>}
            <Button kind="gold" title={busy ? 'Checking…' : 'Unlock Transactions'} disabled={busy || pin.length !== 4} onPress={() => submitPin(pin)} />
            <Button kind="ghost" title="Forgot your PIN?" onPress={() => { setForgot(true); setError('') }} />
          </>
        ) : (
          <>
            <Text variant="title" center>{creating ? 'Create your PIN' : 'Reset your PIN'}</Text>
            <Text center>{creating ? 'Choose a 4-digit PIN to protect Transactions. You will use it every time you open the page.' : noPassword ? 'Choose a new 4-digit PIN, then confirm it is you with Google.' : 'Enter your account password, then choose a new 4-digit PIN.'}</Text>
            {needsPassword && <Input label="Password" secret value={password} onChange={setPassword} placeholder="Enter your password" autoComplete="current-password" />}
            <Field label="New PIN"><PinInput label="New PIN" value={newPin} onChange={setNewPin} disabled={busy} /></Field>
            <Field label="Confirm PIN"><PinInput label="Confirm PIN" value={confirmPin} onChange={setConfirmPin} disabled={busy} /></Field>
            {!!error && <Notice tone="error">{error}</Notice>}
            {!!needsGoogle && (googleEnabled ? <GoogleButton onCredential={submitNewPin} /> : <Notice tone="warn">Google sign-in is not available right now, so the PIN cannot be reset.</Notice>)}
            <Row>
              {!creating && <Button fill title="Back" disabled={busy} onPress={back} />}
              {!needsGoogle && <Button fill kind="gold" busy={busy} title={creating ? 'Create PIN & Unlock' : 'Reset PIN & Unlock'} disabled={(needsPassword && !password) || newPin.length !== 4 || confirmPin.length !== 4} onPress={() => submitNewPin()} />}
            </Row>
          </>
        )}
      </Card>
    </Screen>
  )
}
