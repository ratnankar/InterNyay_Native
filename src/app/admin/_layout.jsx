import { View } from 'react-native'
import { Redirect, Stack } from 'expo-router'
import { useApp } from '../../context/AppContext'
import AuthScreen from '../../features/auth/AuthScreen'
import { AdminDrawer, AdminProvider } from '../../features/admin/AdminShell'
import { useSessionRole } from '../../shell/session'

export default function AdminArea() {
  const { loggedIn } = useApp()
  const role = useSessionRole()
  if (!loggedIn) return <AuthScreen />
  if (role && role !== 'ADMIN') return <Redirect href="/dashboard" />
  return (
    <AdminProvider>
      <View style={{ flex: 1 }}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="[tab]" options={{ animation: 'fade' }} />
          <Stack.Screen name="mark/[id]" options={{ gestureEnabled: false }} />
        </Stack>
        <AdminDrawer />
      </View>
    </AdminProvider>
  )
}

export const unstable_settings = { anchor: 'index' }
