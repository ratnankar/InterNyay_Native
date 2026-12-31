import { Redirect } from 'expo-router'
import { useApp } from '../context/AppContext'
import { useSessionRole } from '../shell/session'

export default function Index() {
  const { loggedIn } = useApp()
  const role = useSessionRole()
  return <Redirect href={!loggedIn ? '/login' : role === 'ADMIN' ? '/admin' : '/dashboard'} />
}
