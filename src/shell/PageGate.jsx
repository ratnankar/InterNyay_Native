import { View } from 'react-native'
import { Redirect, router } from 'expo-router'
import { useApp } from '../context/AppContext'
import { Empty, Screen } from '../ui'
import TransactionGate from '../features/auth/TransactionGate'
import { PAGE_FEATURE } from './nav'
import { useShell } from './ShellContext'
import { TopBar } from './TopBar'

export default function PageGate({ id, children }) {
  const { isAssociate, transactionsUnlocked, currentUser } = useApp()
  const { can } = useShell()
  if (id === 'corporate' && (isAssociate || currentUser?.corporateId)) return <Redirect href="/dashboard" />
  if (id === 'allotted' && !currentUser?.corporateId) return <Redirect href="/dashboard" />
  if (isAssociate && id === 'transactions') return <Redirect href="/dashboard" />
  let body = children
  if (PAGE_FEATURE[id] && !can(PAGE_FEATURE[id])) {
    body = <Screen><Empty icon="lock" title="Not included in your plan" note="This feature isn't part of your current plan. See My Plan, or contact us to upgrade." action={isAssociate ? null : 'See My Plan'} onAction={() => router.navigate('/my-plan')} /></Screen>
  } else if (id === 'transactions' && !transactionsUnlocked) body = <TransactionGate />
  return <View style={{ flex: 1 }}><TopBar />{body}</View>
}

export const page = (id, Body) => function Page() {
  return <PageGate id={id}><Body /></PageGate>
}
