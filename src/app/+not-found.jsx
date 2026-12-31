import { View } from 'react-native'
import { router, usePathname } from 'expo-router'
import { useApp } from '../context/AppContext'
import { DetailBar } from '../shell/TopBar'
import { Empty, Screen } from '../ui'

export default function NotFound() {
  const { loggedIn } = useApp()
  const path = usePathname()
  return (
    <View style={{ flex: 1 }}>
      <DetailBar title="Page not found" />
      <Screen><Empty icon="search" title="Page not found" note={`The link you followed is broken or the page has moved.\n${path}`} action={loggedIn ? 'Go to dashboard' : 'Sign in'} onAction={() => router.replace('/')} /></Screen>
    </View>
  )
}
