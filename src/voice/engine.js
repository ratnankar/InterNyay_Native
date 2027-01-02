import { PermissionsAndroid } from 'react-native'
import { requireOptionalNativeModule } from 'expo'

const native = requireOptionalNativeModule('TinyAsr')
const BLOCKED = 'Microphone access is blocked. Allow the microphone for InterNyay in the phone settings.'

export const available = () => {
  try { return !!native?.isAvailable() } catch { return false }
}

export function createEngine() {
  let wanted = 0
  return {
    version: () => native.version(),
    subscribe: handler => native.addListener('onVoice', handler),
    async start(id, language, asr, vad) {
      wanted = id
      const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)
      if (wanted !== id) return
      if (result !== PermissionsAndroid.RESULTS.GRANTED) throw Object.assign(new Error('blocked'), { friendly: BLOCKED })
      native.start(id, language, asr, vad)
    },
    stop: () => native.stop(),
    cancel() {
      wanted = 0
      native.cancel()
    },
  }
}
