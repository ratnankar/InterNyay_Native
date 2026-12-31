import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CONTACT_CATEGORY_PLANS } from '../../constants/contact'
import { setCourtPreferences, useCourts } from '../../constants/courts'
import { advocatePlans, isFreePlan, priceText } from '../../constants/plans'
import { useApp } from '../../context/AppContext'
import api, { plansApi } from '../../services/api'
import { getErrorMessage } from '../../utils/errorMessages'
import { greetingName } from '../../utils/nameUtils'
import { Button, Card, Loading, Notice, Screen, Text } from '../../ui'
import Brand from '../../shell/Brand'
import CourtPicker from './CourtPicker'
import PricingCards from './PricingCards'

function Frame({ title, text, children }) {
  const insets = useSafeAreaInsets()
  return (
    <Screen contentStyle={{ paddingTop: insets.top + 20, gap: 13 }} clearance={30}>
      <View style={{ alignItems: 'center', paddingBottom: 6 }}><Brand kind="tagline" height={40} /></View>
      <View style={{ gap: 3 }}>
        <Text variant="display">{title}</Text>
        <Text variant="small">{text}</Text>
      </View>
      {children}
    </Screen>
  )
}

export function ChoosePlan() {
  const { currentUser, finishPlanPrompt, addToast, updateCurrentUser } = useApp()
  const [plans, setPlans] = useState(null)
  const [current, setCurrent] = useState(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    plansApi.mine().then(d => { setPlans(advocatePlans(d.available)); setCurrent(d.current?.code ?? null) }).catch(() => setFailed(true))
  }, [])
  async function choose(p, period) {
    if (busy) return
    setBusy(true)
    try {
      if (isFreePlan(p, period)) {
        if (p.code !== current) updateCurrentUser({ planCode: (await plansApi.select(p.code, period)).current.code })
        addToast(`You're on the ${p.name} plan — welcome to InterNyay`)
      } else {
        await api.contact.send({
          category: CONTACT_CATEGORY_PLANS,
          subject: `Plan request at sign-up: ${p.name}`,
          message: `I just registered and would like the ${p.name} plan${priceText(p, period)}. Please let me know the next steps.`,
        })
        addToast(`Request sent for the ${p.name} plan — you can start on Free meanwhile`)
      }
      finishPlanPrompt()
    } catch (e) {
      addToast(getErrorMessage(e, isFreePlan(p, period) ? 'Could not switch the plan — you can try again from My Plan' : 'Could not send the request — you can try again from My Plan'), 'error')
    } finally {
      setBusy(false)
    }
  }
  const name = greetingName(currentUser?.name)
  return (
    <Frame title={name ? `Welcome, ${name}!` : 'Welcome to InterNyay'} text="Your account is ready. Pick the plan that fits your practice — you can change it any time from My Plan.">
      {!plans && !failed && <Loading text="Loading plans…" />}
      {failed && <Notice tone="warn">Could not load the plans. You can pick one later from My Plan.</Notice>}
      {plans && <PricingCards plans={plans} onSelect={choose} busy={busy} cta={(p, period) => (isFreePlan(p, period) && p.code === current ? 'Continue with Free' : 'Choose this plan')} />}
      <Button title={failed ? 'Continue to InterNyay' : 'Skip for now'} disabled={busy} onPress={finishPlanPrompt} />
    </Frame>
  )
}

export function ChooseCourts() {
  const { currentUser, finishCourtPrompt, addToast, updateCurrentUser } = useApp()
  const [ids, setIds] = useState([])
  const { rows } = useCourts()
  const count = new Set(rows.filter(r => ids.includes(r.id)).map(r => r.court)).size
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save() {
    if (!ids.length) { finishCourtPrompt(); return }
    setBusy(true)
    setError('')
    try {
      const res = await api.courtPreferences.save(ids)
      setCourtPreferences(res)
      updateCurrentUser({ courtPreferenceIds: res.saved })
      addToast('Court preference saved')
      finishCourtPrompt()
    } catch (e) {
      setError(getErrorMessage(e, 'Could not save your courts. You can set them later on your Profile page'))
    } finally {
      setBusy(false)
    }
  }
  const name = greetingName(currentUser?.name)
  return (
    <Frame title={name ? `Which courts do you work at, ${name}?` : 'Which courts do you work at?'} text="Select the courts you work at. You can pick more than one.">
      <Card><CourtPicker value={ids} onChange={setIds} disabled={busy} /></Card>
      {!!error && <Notice tone="error">{error}</Notice>}
      <Button kind="gold" busy={busy} title={count ? `Continue with ${count} ${count === 1 ? 'court' : 'courts'}` : 'Continue'} onPress={save} />
      <Button title="Skip for now" disabled={busy} onPress={finishCourtPrompt} />
    </Frame>
  )
}
