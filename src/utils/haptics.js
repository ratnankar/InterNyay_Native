import { Platform } from 'react-native'
import * as Haptics from 'expo-haptics'

const PLAY = {
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  commit: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  snap: () => Haptics.selectionAsync(),
}
let last = 0

export function haptic(kind) {
  if (Platform.OS === 'web') return
  const now = Date.now()
  if (now - last < 60) return
  last = now
  ;(PLAY[kind] || PLAY.commit)().catch(() => {})
}
