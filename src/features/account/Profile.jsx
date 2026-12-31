import { useCallback, useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { setCourtPreferences, useCourtPreferences } from '../../constants/courts'
import { useApp } from '../../context/AppContext'
import { readAgenda } from '../../platform/agenda'
import { syncDevice } from '../../platform/deviceSync'
import { toDataUrl } from '../../platform/photo'
import { allowReminders, REMINDER_TIMES, reminderSettings, remindersAvailable, saveReminderSettings, scheduleReminders } from '../../platform/reminders'
import api from '../../services/api'
import { Avatar } from '../../shell/Drawer'
import { copyText } from '../../utils/clipboard'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDisplayDate } from '../../utils/dateUtils'
import { getErrorMessage } from '../../utils/errorMessages'
import { PASSWORD_HINT } from '../../utils/passwordPolicy'
import { Button, ButtonRow, Card, Chips, Divider, Field, Icon, InfoGrid, Input, Notice, PageHeader, PinInput, Press, Row, Screen, Sheet, Split, Text, Toggle, useColors } from '../../ui'
import { ZoomImage } from '../../ui/FileViewer'
import CourtPicker from '../auth/CourtPicker'
import { googleEnabled } from '../auth/google'
import GoogleButton from '../auth/GoogleButton'
import SpecializationField from '../auth/SpecializationField'
import useFilePicker from '../documents/useFilePicker'

const FIELDS = [['Full Name', 'name', 'Advocate Full Name'], ['Bar Council No.', 'barNo', 'D/XXXX/2024'], ['Phone', 'phone', '+91 XXXXX XXXXX'], ['Specialization', 'specialization'], ['Chamber / Office', 'chamber', 'Chamber No. / Address']]
const ASSOCIATE = ['name', 'barNo', 'phone']
const codeText = code => { const c = String(code || ''); return c.length === 10 ? `${c.slice(0, 5)}-${c.slice(5)}` : c }

function EditProfile({ fields }) {
  const { currentUser, profileForm: form, setProfileForm: setForm, cancelEditProfile, handleUpdateProfile, startChangeEmail } = useApp()
  const [busy, setBusy] = useState(false)
  async function save() { setBusy(true); try { await handleUpdateProfile() } finally { setBusy(false) } }
  const set = key => value => setForm(f => ({ ...f, [key]: value }))
  return (
    <Sheet title="Edit Profile" tall onClose={cancelEditProfile} footer={<><Button fill title="Cancel" onPress={cancelEditProfile} /><Button fill kind="gold" title="Save Changes" busy={busy} onPress={save} /></>}>
      {fields.map(([label, key, placeholder]) => (key === 'specialization' ? <SpecializationField key={key} value={form.specialization} onChange={set(key)} />
        : <Input key={key} label={label} required={key === 'name'} value={form[key]} onChange={set(key)} placeholder={placeholder} keyboardType={key === 'phone' ? 'phone-pad' : 'default'} maxLength={key === 'phone' ? 16 : 255} />))}
      <Field label="Email"><Text variant="strong">{currentUser?.email}</Text><Button small icon="mail" title="Edit email" style={{ alignSelf: 'flex-start' }} onPress={startChangeEmail} /></Field>
    </Sheet>
  )
}

const digits = v => v.replace(/\D/g, '').slice(0, 6)
const CodeInput = props => <Input label="6-Digit Code" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} placeholder="6-digit code" {...props} />

function EmailSheet() {
  const {
    currentUser, isChangingEmail, emailChangeForm: form, setEmailChangeForm: setForm, emailChangeOtpSent: sent, emailChangeSending: sending, emailChangeConfirming: confirming, emailChangeResendInSec: wait,
    cancelChangeEmail, handleSendEmailChangeOtp, handleConfirmEmailChange, authError,
  } = useApp()
  if (!isChangingEmail) return null
  const noPassword = currentUser?.passwordSet === false
  const set = key => value => setForm(f => ({ ...f, [key]: value }))
  return (
    <Sheet title="Change Email" onClose={cancelChangeEmail} footer={<><Button fill title="Cancel" onPress={cancelChangeEmail} />{sent ? <Button fill kind="gold" title="Confirm New Email" busy={confirming} onPress={handleConfirmEmailChange} /> : <Button fill kind="gold" title="Send code" busy={sending} disabled={noPassword} onPress={handleSendEmailChangeOtp} />}</>}>
      {sent ? (
        <>
          <Text>Enter the 6-digit code we emailed to <Text variant="strong">{form.newEmail}</Text>.</Text>
          <CodeInput autoFocus value={form.otp} onChange={v => set('otp')(digits(v))} />
          <Button small title={wait > 0 ? `Resend code in ${wait}s` : 'Resend code'} busy={sending} disabled={wait > 0} onPress={handleSendEmailChangeOtp} />
        </>
      ) : (
        <>
          <Text>Current email: <Text variant="strong">{currentUser?.email}</Text>. We'll check your password, then email a 6-digit code to the new address to confirm you own it before anything changes.</Text>
          {noPassword && <Notice tone="warn">You signed up with Google, so there is no password to check yet. Set one under Password on your Profile page first.</Notice>}
          <Input label="New Email" value={form.newEmail} onChange={v => set('newEmail')(v.toLowerCase())} placeholder="you@email.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
          <Input label="Current Password" secret value={form.password} onChange={set('password')} autoComplete="current-password" />
        </>
      )}
      {!!authError && <Notice tone="error">{authError}</Notice>}
    </Sheet>
  )
}

function CourtPreference() {
  const { addToast, updateCurrentUser } = useApp()
  const prefs = useCourtPreferences()
  const [ids, setIds] = useState([])
  const [busy, setBusy] = useState(false)
  const savedKey = prefs.saved.join(',')
  useEffect(() => { if (prefs.loaded) setIds(prefs.saved) }, [prefs.loaded, savedKey])
  const top = prefs.effective[0]
  async function save() {
    setBusy(true)
    try {
      const res = await api.courtPreferences.save(ids)
      setCourtPreferences(res)
      updateCurrentUser({ courtPreferenceIds: res.saved })
      addToast(res.saved.length ? 'Court preference saved' : 'Court preference cleared')
    } catch (e) {
      addToast(getErrorMessage(e, 'Could not save your court preference'), 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card>
      <Text variant="heading">Court preference</Text>
      <Text variant="small">Choose the courts you work at. You can pick more than one.</Text>
      <CourtPicker value={ids} onChange={setIds} disabled={busy} />
      {!!prefs.loaded && !prefs.custom && ids.length === 0 && <Text variant="small">{top ? `Nothing chosen yet, so InterNyay uses the court where you have the most cases: ${top.court} (${top.cases} ${top.cases === 1 ? 'case' : 'cases'}).` : 'Nothing chosen yet. Once you add cases, InterNyay uses the court where you have the most cases.'}</Text>}
      <ButtonRow><Button fill small kind="gold" title="Save court preference" busy={busy} disabled={!prefs.loaded || ids.join(',') === savedKey} onPress={save} />{ids.length > 0 && <Button small title="Clear" disabled={busy} onPress={() => setIds([])} />}</ButtonRow>
    </Card>
  )
}

function AdvocateCode({ code }) {
  const { addToast } = useApp()
  return (
    <Card>
      <Text variant="heading">Advocate Code</Text>
      <Text variant="small">Give this code to your associates. They enter it when they register an associate account to link it to your practice. It stays the same — treat it like a password, since anyone who registers with it can work on your cases, clients and documents (though never see fees or transactions).</Text>
      <Row><Text variant="title" selectable style={{ flex: 1, letterSpacing: 2 }}>{code ? codeText(code) : '—'}</Text>{!!code && <Button small icon="copy" title="Copy" onPress={async () => addToast((await copyText(codeText(code))) ? 'Advocate code copied' : 'Could not copy the code')} />}</Row>
    </Card>
  )
}

function Associates() {
  const { addToast } = useApp()
  const [list, setList] = useState(null)
  useEffect(() => { api.auth.associates().then(r => setList(Array.isArray(r) ? r : [])).catch(() => setList([])) }, [])
  async function remove(a) {
    if (!(await confirmDialog(`Remove ${a.name}?\n\nThey lose access to your practice immediately. They can register again later with your advocate code.`))) return
    try { await api.auth.removeAssociate(a.id); setList(r => r.filter(x => x.id !== a.id)); addToast('Associate removed') } catch (e) { addToast(getErrorMessage(e, 'Could not remove the associate'), 'error') }
  }
  return (
    <Card>
      <Text variant="heading">Your Associates</Text>
      {list === null && <Text>Loading…</Text>}
      {list?.length === 0 && <Text variant="small">No associates yet. Share your advocate code and they will show up here once they register.</Text>}
      {(list || []).map(a => <Row key={a.id}><View style={{ flex: 1 }}><Text variant="strong">{a.name}</Text><Text variant="small">{[a.email, a.phone, a.createdAt && `joined ${formatDisplayDate(String(a.createdAt).slice(0, 10))}`].filter(Boolean).join(' · ')}</Text></View><Button small kind="danger" title="Remove" onPress={() => remove(a)} /></Row>)}
    </Card>
  )
}

function Password() {
  const {
    currentUser, isChangingPassword, passwordForm: form, setPasswordForm: setForm, startChangePassword, cancelChangePassword, handleChangePassword, handleSetPassword,
    isResettingPassword, forgotForm, setForgotForm, forgotOtpSent, forgotSending, forgotResetting, forgotResendInSec: wait, startForgotPassword, cancelForgotPassword, handleSendForgotOtp, handleResetForgottenPassword, authError,
  } = useApp()
  const [busy, setBusy] = useState(false)
  const none = currentUser?.passwordSet === false
  const set = key => value => setForm(f => ({ ...f, [key]: value }))
  const setReset = key => value => setForgotForm(f => ({ ...f, [key]: value }))
  async function run(work) { setBusy(true); try { await work() } finally { setBusy(false) } }
  const pair = (values, change) => (
    <>
      <Input label={none ? 'Password' : 'New Password'} secret value={values.newPassword} onChange={change('newPassword')} placeholder={PASSWORD_HINT} autoComplete="new-password" />
      <Input label="Confirm Password" secret value={values.confirmPassword} onChange={change('confirmPassword')} placeholder="Re-enter password" autoComplete="new-password" />
    </>
  )
  return (
    <Card>
      <Text variant="heading">{none ? 'Set Password' : 'Password'}</Text>
      {none && !isChangingPassword && <><Text variant="strong">You signed in with Google</Text><Text variant="small">This account has no password yet. Set one to protect Transactions with a PIN, change your email, or deactivate or delete your account. You can keep signing in with Google either way.</Text><Button kind="gold" title="Set a password" onPress={startChangePassword} /></>}
      {!none && !isChangingPassword && !isResettingPassword && <><Button title="Change Password" icon="key" onPress={startChangePassword} /><Button kind="ghost" small title="Reset your password by email instead" onPress={startForgotPassword} /></>}
      {isChangingPassword && (
        <>
          {!none && <Input label="Current Password" secret value={form.oldPassword} onChange={set('oldPassword')} autoComplete="current-password" />}
          {pair(form, set)}
          <Row><Button fill title="Cancel" onPress={cancelChangePassword} /><Button fill kind="gold" busy={busy} title={none ? 'Set Password' : 'Update Password'} onPress={() => run(none ? handleSetPassword : handleChangePassword)} /></Row>
        </>
      )}
      {isResettingPassword && (
        <>
          <Text>We'll email a 6-digit code to <Text variant="strong">{forgotForm.email || currentUser?.email}</Text> to confirm it's you before setting a new password.</Text>
          {!!authError && <Notice tone="error">{authError}</Notice>}
          {forgotOtpSent && <><CodeInput value={forgotForm.otp} onChange={v => setReset('otp')(digits(v))} /><Button small title={wait > 0 ? `Resend in ${wait}s` : 'Resend code'} busy={forgotSending} disabled={wait > 0} onPress={handleSendForgotOtp} />{pair(forgotForm, setReset)}</>}
          <Row><Button fill title="Cancel" onPress={cancelForgotPassword} />{forgotOtpSent ? <Button fill kind="gold" title="Reset Password" busy={forgotResetting} onPress={handleResetForgottenPassword} /> : <Button fill kind="gold" title="Send code" busy={forgotSending} onPress={handleSendForgotOtp} />}</Row>
        </>
      )}
    </Card>
  )
}

function PinCard() {
  const { currentUser, updateCurrentUser, addToast } = useApp()
  const exists = currentUser?.txnPinSet === true
  const google = currentUser?.passwordSet === false
  const [mode, setMode] = useState('')
  const [v, setV] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const open = next => { setMode(next); setV({ current: '', password: '', pin: '', confirm: '' }); setError('') }
  const set = key => value => setV(p => ({ ...p, [key]: value }))
  const needsPassword = mode === 'reset' && exists && !google
  const needsGoogle = mode === 'reset' && exists && google
  async function save(idToken) {
    if (busy) return
    const issue = mode === 'change' && v.current.length !== 4 ? 'Enter your current 4-digit PIN' : needsPassword && !v.password ? 'Enter your password' : v.pin.length !== 4 ? 'The new PIN must be 4 digits' : v.pin !== v.confirm ? 'The two PINs do not match' : ''
    setError(issue)
    if (issue) return
    setBusy(true)
    try {
      updateCurrentUser(mode === 'change' ? await api.auth.changeTxnPin(v.current, v.pin) : await api.auth.resetTxnPin(needsPassword ? v.password : '', v.pin, typeof idToken === 'string' ? idToken : undefined))
      addToast(mode === 'change' ? 'PIN changed' : exists ? 'PIN reset' : 'PIN created')
      setMode('')
    } catch (e) {
      setError(getErrorMessage(e, 'Could not save the PIN'))
    } finally {
      setBusy(false)
    }
  }
  const title = mode === 'change' ? 'Change PIN' : exists ? 'Reset PIN' : 'Create PIN'
  return (
    <Card>
      <Text variant="heading">Transactions PIN</Text>
      <Text variant="small">{exists ? 'A 4-digit PIN is asked every time you open the Transactions page.' : 'You have not created a PIN yet. Create a 4-digit PIN to protect the Transactions page.'}</Text>
      <Button icon="lock" title={exists ? 'Change PIN' : 'Create PIN'} onPress={() => open(exists ? 'change' : 'reset')} />
      {exists && <Button kind="ghost" small title={google ? 'Forgot your PIN? Reset it with Google' : 'Forgot your PIN? Reset it with your password'} onPress={() => open('reset')} />}
      {!!mode && (
        <Sheet title={title} onClose={() => setMode('')} footer={<><Button fill title="Cancel" disabled={busy} onPress={() => setMode('')} />{!needsGoogle && <Button fill kind="gold" title={title} busy={busy} onPress={() => save()} />}</>}>
          {mode === 'change' && <Field label="Current PIN"><PinInput label="Current PIN" value={v.current} onChange={set('current')} disabled={busy} autoFocus /></Field>}
          {!!needsPassword && <Input label="Password" secret value={v.password} onChange={set('password')} placeholder="Your account password" autoComplete="current-password" />}
          <Field label={mode === 'reset' && !exists ? 'PIN' : 'New PIN'}><PinInput label="New PIN" value={v.pin} onChange={set('pin')} disabled={busy} /></Field>
          <Field label="Confirm PIN"><PinInput label="Confirm PIN" value={v.confirm} onChange={set('confirm')} disabled={busy} /></Field>
          {!!error && <Notice tone="error">{error}</Notice>}
          {!!needsGoogle && (googleEnabled ? <GoogleButton onCredential={save} /> : <Notice tone="warn">Google sign-in is not available right now, so the PIN cannot be reset.</Notice>)}
        </Sheet>
      )}
    </Card>
  )
}

function Reminders() {
  const { addToast, cases, casesReady } = useApp()
  const [settings, setSettings] = useState(reminderSettings)
  async function change(patch) {
    const next = { ...settings, ...patch }
    if (next.on && !(await allowReminders())) { addToast('Allow notifications for InterNyay in your phone settings to get reminders', 'error'); return }
    setSettings(next)
    saveReminderSettings(next)
    if (casesReady) syncDevice(cases).catch(() => {})
    else scheduleReminders(readAgenda())
  }
  return (
    <Card>
      <Toggle label="Hearing reminders on this phone" note="A notification with the day's hearings and courts, even without internet." checked={settings.on} onChange={on => change({ on })} />
      {settings.on && <Chips options={REMINDER_TIMES} value={settings.when} onChange={when => change({ when })} />}
    </Card>
  )
}

const ACTIONS = {
  deactivate: { title: 'Deactivate account', confirm: 'Deactivate', advocate: 'You will be signed out and your account will be paused. Your cases, clients, hearings and documents are kept, but your associates lose access and automatic WhatsApp reminders stop. Sign in again at any time to reactivate.', associate: 'You will be signed out and your account will be paused. Sign in again at any time to reactivate it.' },
  delete: { title: 'Delete account', confirm: 'Delete permanently', advocate: "This permanently deletes your account, every case, client, hearing, task and document in it, and your associates' accounts. It cannot be undone.", associate: "This permanently deletes your associate account. The advocate's records are not affected. It cannot be undone." },
}

function AccountSheet({ mode, onClose }) {
  const { isAssociate, handleDeactivateAccount, handleDeleteAccount } = useApp()
  const [password, setPassword] = useState('')
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const copy = ACTIONS[mode]
  const removing = mode === 'delete'
  async function submit() {
    setBusy(true)
    setError('')
    try { await (removing ? handleDeleteAccount(password) : handleDeactivateAccount(password)) } catch (e) { setError(getErrorMessage(e, 'Something went wrong. Please try again.')); setBusy(false) }
  }
  return (
    <Sheet title={copy.title} onClose={onClose} footer={<><Button fill title="Cancel" disabled={busy} onPress={onClose} /><Button fill kind={removing ? 'solidDanger' : 'gold'} title={copy.confirm} busy={busy} disabled={!password || (removing && typed.trim() !== 'DELETE')} onPress={submit} /></>}>
      <Notice tone={removing ? 'error' : 'warn'}>{isAssociate ? copy.associate : copy.advocate}</Notice>
      {removing && <Input label="Type DELETE to confirm" value={typed} onChange={setTyped} placeholder="DELETE" autoCapitalize="characters" autoCorrect={false} />}
      <Input label="Your password" secret value={password} onChange={setPassword} placeholder="Enter your password to continue" autoComplete="current-password" />
      {!!error && <Notice tone="error">{error}</Notice>}
    </Sheet>
  )
}

export default function Profile({ extra }) {
  const c = useColors()
  const { currentUser: user, isAdmin, isAssociate, isEditingProfile, startEditProfile, handleUpdateProfilePicture } = useApp()
  const [photo, setPhoto] = useState(false)
  const [action, setAction] = useState('')
  const change = useCallback(async ([f]) => handleUpdateProfilePicture(await toDataUrl(f)), [handleUpdateProfilePicture])
  const picker = useFilePicker({ title: 'Profile photo', square: true, filesToo: false, onPick: change })
  const role = isAdmin ? 'Admin' : isAssociate ? 'Associate' : user?.corporateAccount ? 'Corporate' : 'Advocate'
  const fields = isAssociate ? FIELDS.filter(f => ASSOCIATE.includes(f[1])) : FIELDS
  return (
    <Screen form>
      <PageHeader title={`${role} Profile`} />
      <Split left={(
        <>
          <Card>
            <Row gap={12}>
              <Pressable onPress={() => (user?.profilePicture ? setPhoto(true) : picker.open())} accessibilityRole="button" accessibilityLabel={user?.profilePicture ? 'View profile photo' : 'Upload a profile photo'}><Avatar picture={user?.profilePicture} size={48} /></Pressable>
              <View style={{ flex: 1, gap: 1 }}><Text variant="title">{user?.name || role}</Text><Text variant="small">{user?.email}</Text></View>
              <Press onPress={startEditProfile} hitSlop={6} label="Edit profile" style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' }}><Icon name="edit" size={15} color="#0a1628" /></Press>
            </Row>
            <Divider />
            <InfoGrid rows={fields.flatMap(([label, key]) => [{ label, value: user?.[key] || '—', wide: key === 'name' }, key === 'name' && { label: 'Email', value: user?.email || '—', wide: true }])} />
            <ButtonRow>
              <Button small icon="camera-photo" title={user?.profilePicture ? 'Change photo' : 'Add photo'} onPress={picker.open} />
              {!!user?.profilePicture && <Button small title="Remove photo" onPress={() => handleUpdateProfilePicture('')} />}
            </ButtonRow>
          </Card>
          {extra}
          {isAssociate && <Card><Text variant="heading">Linked Advocate</Text><InfoGrid rows={[{ label: 'Advocate', value: user?.advocateName || '—' }, { label: 'Bar Council No.', value: user?.advocateBarNo || '—' }]} /><Text variant="small">You can work on all of this advocate's cases, clients, hearings and documents. Fees and transactions are not available to associate accounts.</Text></Card>}
          {!isAdmin && remindersAvailable && <Reminders />}
          {!isAdmin && <CourtPreference />}
        </>
      )} right={(
        <>
          {!isAdmin && !isAssociate && <AdvocateCode code={user?.advocateCode} />}
          {!isAdmin && !isAssociate && <Associates />}
          <Password />
          {!isAdmin && !isAssociate && <PinCard />}
          {!isAdmin && (
            <Card>
              <Text variant="heading">Account</Text>
              <Text variant="strong">Deactivate account</Text>
              <Text variant="small">{isAssociate ? 'Pause your account and sign out. Sign in again any time to reactivate it.' : 'Pause your account and sign out. Your data is kept, but your associates lose access and automatic WhatsApp reminders stop. Sign in again any time to reactivate it.'}</Text>
              <Button small title="Deactivate" onPress={() => setAction('deactivate')} />
              <Divider />
              <Text variant="strong" color={c.critical}>Delete account</Text>
              <Text variant="small">{isAssociate ? "Permanently delete your associate account. The advocate's records are not affected." : "Permanently delete your account, every case, client, hearing, task and document in it, and your associates' accounts. This cannot be undone."}</Text>
              <Button small kind="danger" title="Delete" onPress={() => setAction('delete')} />
            </Card>
          )}
        </>
      )} />
      <Row style={{ justifyContent: 'center' }}><Button kind="ghost" small title="Terms of Service" onPress={() => router.push('/terms')} /><Button kind="ghost" small title="Privacy Policy" onPress={() => router.push('/privacy')} /></Row>
      {isEditingProfile && <EditProfile fields={fields} />}
      <EmailSheet />
      {!!action && <AccountSheet mode={action} onClose={() => setAction('')} />}
      {photo && <Sheet title={user?.name || 'Profile photo'} tall scroll={false} onClose={() => setPhoto(false)}><View style={{ flex: 1, overflow: 'hidden' }}><ZoomImage uri={user.profilePicture} label={user.name} /></View></Sheet>}
      {picker.sheet}
    </Screen>
  )
}
