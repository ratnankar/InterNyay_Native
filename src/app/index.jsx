import { Redirect } from 'expo-router'
import { useApp } from '../context/AppContext'

export default function Index() {
  const { loggedIn } = useApp()
  return <Redirect href={loggedIn ? '/dashboard' : '/login'} />
}
