import { useState } from 'react'
import { View } from 'react-native'
import { useApp } from '../../context/AppContext'
import Profile from '../../features/account/Profile'
import { AdminBar, openTab } from '../../features/admin/AdminShell'
import { LoginLogSheet } from '../../features/admin/LoginLog'
import { Button, Card, Text } from '../../ui'

export default function AdminProfile() {
  const { currentUser } = useApp()
  const [log, setLog] = useState(false)
  return (
    <View style={{ flex: 1 }}>
      <AdminBar />
      <Profile extra={(
        <Card>
          <Text variant="heading">My Login Activity</Text>
          <Text variant="small">See when your account signed in, failed to sign in or signed out.</Text>
          <Button small icon="shield" title="Login log" style={{ alignSelf: 'flex-start' }} onPress={() => setLog(true)} />
          <Button small kind="ghost" title="Go to the Admin Console" style={{ alignSelf: 'flex-start' }} onPress={() => openTab('overview')} />
        </Card>
      )} />
      {log && <LoginLogSheet user={currentUser} onClose={() => setLog(false)} />}
    </View>
  )
}
