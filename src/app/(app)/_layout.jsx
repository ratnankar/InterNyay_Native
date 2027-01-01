import { View } from 'react-native'
import { Redirect, Stack } from 'expo-router'
import { useApp } from '../../context/AppContext'
import { ChooseCourts, ChoosePlan } from '../../features/auth/Onboarding'
import Windows from '../../features/Windows'
import { useSessionRole } from '../../shell/session'
import { ShellProvider } from '../../shell/ShellContext'

export default function AppArea() {
  const { loggedIn, planPromptOpen, courtPromptOpen } = useApp()
  const role = useSessionRole()
  if (!loggedIn) return <Redirect href="/login" />
  if (planPromptOpen && role !== 'ASSOCIATE') return <ChoosePlan />
  if (courtPromptOpen) return <ChooseCourts />
  return (
    <ShellProvider>
      <View style={{ flex: 1 }}>
        <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />
        <Windows />
      </View>
    </ShellProvider>
  )
}

export const unstable_settings = { anchor: '(tabs)' }
