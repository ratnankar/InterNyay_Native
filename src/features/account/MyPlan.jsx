import { useCallback, useEffect, useState } from 'react'
import { CONTACT_CATEGORY_PLANS } from '../../constants/contact'
import { advocatePlans, isFreePlan, priceText } from '../../constants/plans'
import { useApp } from '../../context/AppContext'
import api, { plansApi } from '../../services/api'
import { getErrorMessage } from '../../utils/errorMessages'
import { Card, Notice, PageHeader, Screen, Skeleton, Text } from '../../ui'
import PricingCards from '../auth/PricingCards'

export default function MyPlan() {
  const { addToast, updateCurrentUser } = useApp()
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => { setFailed(false); return plansApi.mine().then(setData).catch(() => setFailed(true)) }, [])
  useEffect(() => { load() }, [load])
  async function request(p, period) {
    if (busy) return
    setBusy(true)
    try {
      if (isFreePlan(p, period)) {
        const updated = await plansApi.select(p.code, period)
        setData(updated)
        updateCurrentUser({ planCode: updated.current.code })
        addToast(`You are now on the ${p.name} plan`)
        return
      }
      await api.contact.send({ category: CONTACT_CATEGORY_PLANS, subject: `Plan change request: ${p.name}`, message: `I would like to switch to the ${p.name} plan${priceText(p, period)}. Please let me know the next steps.` })
      addToast(`Request sent — we'll get back to you about the ${p.name} plan`)
    } catch (e) {
      addToast(getErrorMessage(e, 'Could not send the request'), 'error')
    } finally {
      setBusy(false)
    }
  }
  const current = data?.current
  return (
    <Screen onRefresh={load}>
      <PageHeader title="My Plan" subtitle="Your current plan, associates and the plans you can switch to." />
      {!data && !failed && <Skeleton count={3} height={150} />}
      {!!(failed || (data && !current)) && <Notice tone="error" action="Try again" onAction={load}>Could not load your plan.</Notice>}
      {current && (
        <>
          <Card>
            <Text>You are on the <Text variant="strong">{current.name}</Text> plan. {data.associatesUsed} of {current.associateLimit < 0 ? 'Unlimited' : current.associateLimit} associates used.</Text>
            <Text variant="small">Free plans switch instantly. For any other plan, send a request and we will contact you.</Text>
          </Card>
          <PricingCards plans={advocatePlans(data.available || [])} currentCode={current.code} busy={busy} onSelect={request} cta={(p, period) => (isFreePlan(p, period) ? 'Switch to this plan' : 'Request this plan')} />
        </>
      )}
    </Screen>
  )
}
