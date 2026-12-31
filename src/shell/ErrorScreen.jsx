import { View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button, Empty } from '../ui'

export default function ErrorScreen({ retry }) {
  return (
    <SafeAreaView style={{ flex: 1, justifyContent: 'center' }}>
      <Empty icon="warning" title="Something went wrong" note="This page could not be shown. Your saved work is safe." />
      <View style={{ alignSelf: 'center' }}><Button kind="gold" icon="refresh" title="Try again" onPress={retry} /></View>
    </SafeAreaView>
  )
}
