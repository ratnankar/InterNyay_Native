import { Platform } from 'react-native'

export const PLATFORM_NAME = Platform.select({ ios: 'iOS', android: 'Android', default: 'Web' })
export const APP_NAME = 'InterNyay App'
