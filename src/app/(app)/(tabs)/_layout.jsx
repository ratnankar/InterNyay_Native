import { View } from 'react-native'
import { Tabs } from 'expo-router/js-tabs'
import BottomNav from '../../../shell/BottomNav'
import { useColors } from '../../../ui'

const PAGES = ['dashboard', 'allotted-cases', 'attendance', 'calculator', 'cases', 'clients', 'contact', 'corporate', 'documents', 'ecourts', 'expenses', 'forms', 'judges-on-leave', 'misc-applications', 'my-plan', 'notifications', 'profile', 'quick-access', 'todos', 'transactions']

export default function TabsLayout() {
  const c = useColors()
  return (
    <View style={{ flex: 1 }}>
      <Tabs backBehavior="history" tabBar={() => null} screenOptions={{ headerShown: false, lazy: true, freezeOnBlur: true, animation: 'none', sceneStyle: { backgroundColor: c.bg } }}>
        {PAGES.map(name => <Tabs.Screen key={name} name={name} />)}
      </Tabs>
      <BottomNav />
    </View>
  )
}

export const unstable_settings = { anchor: 'dashboard' }
