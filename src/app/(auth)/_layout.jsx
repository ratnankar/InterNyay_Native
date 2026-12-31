import { Redirect, Stack } from 'expo-router'
import { useApp } from '../../context/AppContext'

export default function AuthLayout() {
  const { loggedIn } = useApp()
  if (loggedIn) return <Redirect href="/" />
  return <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
}
