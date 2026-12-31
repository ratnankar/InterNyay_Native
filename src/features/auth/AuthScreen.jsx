import { Fragment, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useApp } from '../../context/AppContext'
import { AUTH_PATHS, CORPORATE_AUTH_PATHS } from '../../routes/paths'
import { getAccounts } from '../../utils/accounts'
import { PASSWORD_HINT } from '../../utils/passwordPolicy'
import { Badge, Button, Card, Dialog, Divider, Icon, Input, makeStyles, Notice, Press, Row, Screen, Segmented, Text, useColors } from '../../ui'
import Brand from '../../shell/Brand'
import { Avatar } from '../../shell/Drawer'
import GoogleButton from './GoogleButton'
import { googleEnabled } from './google'
import SpecializationField from './SpecializationField'

const TYPES = [{ value: 'ADVOCATE', label: 'Advocate' }, { value: 'ASSOCIATE', label: 'Associate' }]

const FIELDS = {
  ADVOCATE: ['name', 'barNo', 'email', 'phone', 'specialization', 'password', 'confirmPassword'],
  ASSOCIATE: ['name', 'advocateCode', 'barNo', 'email', 'phone', 'password', 'confirmPassword'],
  CORPORATE: ['name', 'email', 'phone', 'password', 'confirmPassword'],
}

const useStyles = makeStyles(c => ({
  hero: { height: 250, overflow: 'hidden', backgroundColor: '#0a1628' },
  brand: { position: 'absolute', left: 24, bottom: 58 },
  sheet: { marginTop: -34, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: c.bg, padding: 20, gap: 16, width: '100%', maxWidth: 560, alignSelf: 'center' },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54 },
}))

export function AuthHero() {
  const s = useStyles()
  return (
    <View style={s.hero}>
      <Image source={require('../../../assets/images/auth.webp')} style={StyleSheet.absoluteFill} contentFit="cover" />
      <LinearGradient colors={['rgba(10, 22, 40, 0.45)', 'rgba(10, 22, 40, 0.93)']} style={StyleSheet.absoluteFill} />
      <View style={s.brand}>
        <Brand kind="tagline" height={46} onDark />
      </View>
    </View>
  )
}

const Or = ({ children = 'or' }) => (
  <View style={useStyles().or}><View style={{ flex: 1 }}><Divider /></View><Text variant="small">{children}</Text><View style={{ flex: 1 }}><Divider /></View></View>
)

const TextLink = ({ title, onPress }) => <Text variant="smallStrong" color={useColors().goldText} onPress={onPress} accessibilityRole="link" style={{ paddingVertical: 6 }}>{title}</Text>

function useBusy() {
  const [busy, setBusy] = useState(false)
  return [busy, async work => { if (busy) return; setBusy(true); try { await work() } finally { setBusy(false) } }]
}

function Login() {
  const { loginForm, setLoginForm, loginType, setLoginType, handleLogin, handleGoogleLogin, startForgotPassword, isCorporateRoute, isAdminRoute } = useApp()
  const [busy, run] = useBusy()
  const set = key => value => setLoginForm(f => ({ ...f, [key]: key === 'email' ? value.toLowerCase() : value }))
  return (
    <>
      {!isCorporateRoute && !isAdminRoute && <Segmented label="Sign in as" options={TYPES} value={loginType} onChange={setLoginType} />}
      <Input label={isAdminRoute ? 'Admin email' : 'Email'} value={loginForm.email} onChange={set('email')} placeholder={isAdminRoute ? 'admin@email.com' : 'you@email.com'} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" />
      <Input label="Password" secret value={loginForm.password} onChange={set('password')} placeholder="••••••••" autoComplete="current-password" textContentType="password" onSubmitEditing={() => run(handleLogin)} returnKeyType="go" />
      <Button kind="gold" title={isAdminRoute ? 'Sign In as Administrator' : 'Sign In to Practice'} busy={busy} onPress={() => run(handleLogin)} />
      {isAdminRoute ? <Text variant="small" center>Administrator accounts can view and alter every record.</Text> : (
        <>
          <Button kind="ghost" title="Forgot password?" onPress={startForgotPassword} />
          {googleEnabled && (
            <>
              <Or />
              <Text variant="small" center>Signing in with Google to your {isCorporateRoute ? 'corporate' : loginType === 'ASSOCIATE' ? 'associate' : 'advocate'} account</Text>
              <GoogleButton onCredential={handleGoogleLogin} />
            </>
          )}
        </>
      )}
    </>
  )
}

function Forgot() {
  const {
    forgotForm, setForgotForm, forgotOtpSent, forgotSending, forgotResetting, forgotResendInSec,
    cancelForgotPassword, handleSendForgotOtp, handleResetForgottenPassword, isCorporateRoute,
  } = useApp()
  const set = key => value => setForgotForm(f => ({ ...f, [key]: value }))
  return (
    <>
      <Row><Icon name="key" /><Text variant="title">Reset Your Password</Text></Row>
      {!isCorporateRoute && <Segmented options={TYPES} value={forgotForm.accountType} onChange={set('accountType')} />}
      <Input label="Email" value={forgotForm.email} onChange={v => set('email')(v.toLowerCase())} placeholder="you@email.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      {!forgotOtpSent ? <Button kind="gold" title={forgotSending ? 'Sending…' : 'Send verification code'} disabled={forgotSending} onPress={handleSendForgotOtp} /> : (
        <>
          <Input label="6-digit code" value={forgotForm.otp} onChange={v => set('otp')(v.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit code" keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" textContentType="oneTimeCode"
            hint={`Enter the 6-digit code we emailed to ${forgotForm.email || 'your address'}.`} />
          <Button small title={forgotSending ? 'Sending…' : forgotResendInSec > 0 ? `Resend in ${forgotResendInSec}s` : 'Resend code'} disabled={forgotSending || forgotResendInSec > 0} onPress={handleSendForgotOtp} />
          <Input label="New password" secret value={forgotForm.newPassword} onChange={set('newPassword')} placeholder={PASSWORD_HINT} autoComplete="new-password" />
          <Input label="Confirm new password" secret value={forgotForm.confirmPassword} onChange={set('confirmPassword')} placeholder="Re-enter password" autoComplete="new-password" />
          <Button kind="gold" title={forgotResetting ? 'Resetting…' : 'Reset Password'} disabled={forgotResetting} onPress={handleResetForgottenPassword} />
        </>
      )}
      <Button kind="ghost" icon="arrow-left" title="Back to Sign In" onPress={cancelForgotPassword} />
    </>
  )
}

function EmailWithCode() {
  const c = useColors()
  const { regForm, setRegForm, otpSent, otpCode, setOtpCode, otpVerified, otpSending, otpVerifying, otpResendInSec, handleSendOtp, handleVerifyOtp } = useApp()
  return (
    <>
      <Input label="Email" required value={regForm.email} onChange={v => setRegForm(f => ({ ...f, email: v.toLowerCase() }))} placeholder="you@email.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email"
        right={otpVerified ? <Row gap={4}><Icon name="check" size={17} color={c.active} /><Text variant="smallStrong" color={c.active}>Verified</Text></Row> : null} />
      {!otpVerified && <Button small title={otpSending ? 'Sending…' : otpResendInSec > 0 ? `Resend in ${otpResendInSec}s` : otpSent ? 'Resend code' : 'Send code'} disabled={otpSending || otpResendInSec > 0} onPress={handleSendOtp} />}
      {otpSent && !otpVerified && (
        <>
          <Input label="6-digit code" value={otpCode} onChange={v => setOtpCode(v.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit code" keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" textContentType="oneTimeCode"
            hint={`Enter the 6-digit code we emailed to ${regForm.email || 'your address'}.`} />
          <Button small kind="gold" title={otpVerifying ? 'Verifying…' : 'Verify'} disabled={otpVerifying || otpCode.length !== 6} onPress={handleVerifyOtp} />
        </>
      )}
    </>
  )
}

function Register() {
  const { regForm, setRegForm, cancelGooglePending, handleRegister, handleGoogleRegister, otpVerified, isCorporateRoute } = useApp()
  const [busy, run] = useBusy()
  const type = isCorporateRoute ? 'CORPORATE' : regForm.accountType
  const set = key => value => setRegForm(f => ({ ...f, [key]: value }))
  const field = key => {
    const common = { value: regForm[key] || '', onChange: set(key) }
    if (key === 'name') return <Input {...common} label={type === 'CORPORATE' ? 'Corporate name' : 'Full name'} required placeholder={type === 'CORPORATE' ? 'Corporate name' : 'Full Name'} autoComplete="name" />
    if (key === 'advocateCode') return <Input {...common} label="Advocate code" required placeholder="XXXXX-XXXXX" autoCapitalize="characters" autoCorrect={false} maxLength={16} />
    if (key === 'barNo') return <Input {...common} label="Bar Council No." placeholder="D/XXXX/2024" autoCapitalize="characters" />
    if (key === 'email') return <EmailWithCode />
    if (key === 'phone') return <Input {...common} label="Phone" required placeholder="+91 XXXXX XXXXX" keyboardType="phone-pad" maxLength={16} autoComplete="tel" />
    if (key === 'specialization') return <SpecializationField {...common} />
    return <Input {...common} label={key === 'password' ? 'Password' : 'Confirm password'} required secret placeholder={key === 'password' ? PASSWORD_HINT : 'Re-enter password'} autoComplete="new-password" />
  }
  return (
    <>
      {!isCorporateRoute && <Segmented options={TYPES} value={regForm.accountType} onChange={v => { cancelGooglePending(); set('accountType')(v) }} />}
      {type === 'ASSOCIATE' && <Notice>Ask your advocate for the code shown on their Profile page. It links your account to their practice — you can work on their cases, clients and documents, but not see fees or transactions.</Notice>}
      {type === 'CORPORATE' && <Notice>For companies and organisations that hire advocates. You create the advocate accounts and allot cases to them. After signing up, a request for the Corporate plan is sent to the InterNyay team, who will activate it for you.</Notice>}
      {FIELDS[type].map(key => <Fragment key={key}>{field(key)}</Fragment>)}
      <Button kind="gold" title={{ ASSOCIATE: 'Create Associate Account', CORPORATE: 'Create Corporate Account' }[type] || 'Create Practice Account'} disabled={!otpVerified} busy={busy} onPress={() => run(handleRegister)} />
      {!otpVerified && <Text variant="small" center>Verify your email above to create your account.</Text>}
      {googleEnabled && (
        <>
          <Or>or sign up with Google instead</Or>
          <GoogleButton onCredential={handleGoogleRegister} />
          <Text variant="small" center>Uses your Google name and email — no password or emailed code needed.{type === 'ASSOCIATE' ? ' New associates will be asked for their mobile number and advocate code in the next step.' : ' New accounts will be asked for their mobile number in the next step.'}</Text>
        </>
      )}
    </>
  )
}

function GoogleSignup() {
  const { googlePending, completeGoogleSignup, cancelGooglePending, authError, regForm } = useApp()
  const associate = regForm.accountType === 'ASSOCIATE'
  const [phone, setPhone] = useState(regForm.phone || '')
  const [code, setCode] = useState(regForm.advocateCode || '')
  const [busy, run] = useBusy()
  const who = googlePending.name || googlePending.email
  return (
    <Dialog icon="user" title="Complete your sign-up" onClose={() => { if (!busy) cancelGooglePending() }}
      message={`You signed in with Google as ${who}${googlePending.name && googlePending.email ? ` (${googlePending.email})` : ''}.${associate ? " Enter your mobile number and the advocate code shown on your advocate's Profile page to finish creating your associate account." : ' Enter your mobile number to finish creating your account.'}`}>
      <Input label="Mobile number" required value={phone} onChange={setPhone} keyboardType="phone-pad" placeholder="+91 XXXXX XXXXX" maxLength={16} autoFocus />
      {associate && <Input label="Advocate code" required value={code} onChange={setCode} placeholder="XXXXX-XXXXX" autoCapitalize="characters" maxLength={16} />}
      {!!authError && <Notice tone="error">{authError}</Notice>}
      <Button kind="gold" title={associate ? 'Create Associate Account' : 'Create Account'} busy={busy} disabled={!phone.trim() || (associate && !code.trim())} onPress={() => run(() => completeGoogleSignup({ phone, code }))} />
      <Button title="Use a different Google account" disabled={busy} onPress={cancelGooglePending} />
    </Dialog>
  )
}

export default function AuthScreen() {
  const s = useStyles()
  const c = useColors()
  const insets = useSafeAreaInsets()
  const { authPage, setAuthPage, authError, googlePending, isAdminRoute, isCorporateRoute, switchAccount } = useApp()
  const [saved] = useState(getAccounts)
  const paths = isCorporateRoute ? AUTH_PATHS : CORPORATE_AUTH_PATHS
  const word = authPage === 'register' ? 'registration' : 'sign in'
  return (
    <Screen form contentStyle={{ padding: 0, gap: 0, maxWidth: 9999 }} clearance={24}>
      <AuthHero />
      <View style={[s.sheet, { paddingBottom: insets.bottom + 20 }]}>
        {isAdminRoute && <Badge label="Restricted access, administrators only" color={c.critical} />}
        {isCorporateRoute && <Badge label="Corporate Account" />}
        {!isAdminRoute && authPage !== 'forgot' && <Segmented options={[{ value: 'login', label: 'Sign In' }, { value: 'register', label: 'Register' }]} value={authPage} onChange={setAuthPage} />}
        {isAdminRoute && <Text variant="title">Administrator Sign In</Text>}
        {!isAdminRoute && authPage === 'login' && saved.length > 0 && (
          <Card>
            <Text variant="label">Signed in on this device</Text>
            {saved.map(a => (
              <Press key={a.id} style={s.account} onPress={() => switchAccount(a.id)} label={`Continue as ${a.user?.name || a.user?.email}`}>
                <Avatar picture={a.user?.profilePicture} size={38} />
                <View style={{ flex: 1 }}><Text variant="strong" numberOfLines={1}>{a.user?.name || 'Account'}</Text><Text variant="small" numberOfLines={1}>{a.user?.email || ''}</Text></View>
                <Text variant="smallStrong" color={c.goldText}>Continue</Text>
              </Press>
            ))}
          </Card>
        )}
        {!!authError && !googlePending && <Notice tone="error">{authError}</Notice>}
        {isAdminRoute || authPage === 'login' ? <Login /> : authPage === 'forgot' ? <Forgot /> : <Register />}
        {!isAdminRoute ? (
          <View style={s.links}>
            <Text variant="small" style={{ paddingVertical: 6 }}>{isCorporateRoute ? 'Not a corporate account?' : 'Registering a company or organisation?'}</Text>
            <TextLink title={`${isCorporateRoute ? 'Advocate / Associate' : 'Corporate'} ${word}`} onPress={() => router.replace(paths[authPage] || paths.login)} />
          </View>
        ) : <View style={s.links}><TextLink title="Back to advocate sign in" onPress={() => router.replace('/login')} /></View>}
        <View style={s.links}>
          {authPage === 'register' && <Text variant="small" style={{ paddingVertical: 6 }}>By creating an account you agree to our</Text>}
          <TextLink title="Terms of Service" onPress={() => router.push('/terms')} />
          <Text variant="small" style={{ paddingVertical: 6 }}>{authPage === 'register' ? 'and' : '·'}</Text>
          <TextLink title="Privacy Policy" onPress={() => router.push('/privacy')} />
          {!isAdminRoute && <><Text variant="small" style={{ paddingVertical: 6 }}>·</Text><TextLink title="Administrator" onPress={() => router.push('/admin')} /></>}
        </View>
      </View>
      {googlePending && <GoogleSignup />}
    </Screen>
  )
}
