import { Platform } from 'react-native'
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from '../../platform/config'

export const googleEnabled = GOOGLE_WEB_CLIENT_ID !== '' && (Platform.OS === 'android' || (Platform.OS === 'ios' && GOOGLE_IOS_CLIENT_ID !== ''))

export async function googleIdToken() {
  const { GoogleSignin } = require('@react-native-google-signin/google-signin')
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, iosClientId: GOOGLE_IOS_CLIENT_ID || undefined })
  if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true })
  await GoogleSignin.signOut().catch(() => {})
  const res = await GoogleSignin.signIn()
  if (res.type === 'cancelled') return null
  if (!res.data?.idToken) throw new Error('Google did not return a sign-in token.')
  return res.data.idToken
}
