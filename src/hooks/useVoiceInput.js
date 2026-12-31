import { useCallback, useEffect, useRef, useState } from 'react'
import { ExpoSpeechRecognitionModule as Speech, useSpeechRecognitionEvent } from 'expo-speech-recognition'

export const VOICE_LANGUAGES = [
  { code: 'en-IN', label: 'English' },
  { code: 'hi-IN', label: 'हिन्दी (Hindi)' },
  { code: 'pa-IN', label: 'ਪੰਜਾਬੀ (Punjabi)' },
  { code: 'bn-IN', label: 'বাংলা (Bengali)' },
  { code: 'mr-IN', label: 'मराठी (Marathi)' },
  { code: 'gu-IN', label: 'ગુજરાતી (Gujarati)' },
  { code: 'ta-IN', label: 'தமிழ் (Tamil)' },
  { code: 'te-IN', label: 'తెలుగు (Telugu)' },
  { code: 'kn-IN', label: 'ಕನ್ನಡ (Kannada)' },
  { code: 'ml-IN', label: 'മലയാളം (Malayalam)' },
  { code: 'ur-IN', label: 'اردو (Urdu)' },
]

const LANG_KEY = 'internyay.voiceLang'
const PROBLEMS = {
  'not-allowed': 'Microphone access is blocked. Allow the microphone for InterNyay in the phone settings.',
  'service-not-allowed': 'Voice input is turned off on this phone.',
  'no-speech': 'I did not hear anything. Tap the mic and try again.',
  'speech-timeout': 'I did not hear anything. Tap the mic and try again.',
  'audio-capture': 'No microphone was found.',
  network: 'Voice needs an internet connection. Please try again.',
  'language-not-supported': 'This phone cannot listen in that language. Pick another language.',
}

function isSupported() {
  try { return Speech.isRecognitionAvailable() } catch { return false }
}

export default function useVoiceInput(onText) {
  const [lang, setLangState] = useState(() => { const saved = localStorage.getItem(LANG_KEY); return VOICE_LANGUAGES.some(l => l.code === saved) ? saved : 'en-IN' })
  const [supported] = useState(isSupported)
  const [listening, setListening] = useState(false)
  const [error, setError] = useState('')
  const active = useRef(false)
  const latest = useRef(onText)
  latest.current = onText

  useSpeechRecognitionEvent('start', () => { if (active.current) setListening(true) })
  useSpeechRecognitionEvent('result', e => { if (active.current) latest.current?.(String(e.results?.[0]?.transcript || '').trim()) })
  useSpeechRecognitionEvent('error', e => { if (active.current && e.error !== 'aborted') setError(PROBLEMS[e.error] || 'Voice input stopped. Please try again.') })
  useSpeechRecognitionEvent('end', () => { active.current = false; setListening(false) })

  const cancel = useCallback(() => {
    setError('')
    if (!active.current) return
    active.current = false
    setListening(false)
    Speech.abort()
  }, [])
  useEffect(() => cancel, [cancel])

  async function toggle() {
    if (listening) { Speech.stop(); return }
    setError('')
    try {
      const permission = await Speech.requestPermissionsAsync()
      if (!permission.granted) { setError(PROBLEMS['not-allowed']); return }
      active.current = true
      Speech.start({ lang, interimResults: true, continuous: false, maxAlternatives: 1 })
    } catch {
      active.current = false
      setError('Voice input stopped. Please try again.')
    }
  }
  function setLang(code) {
    localStorage.setItem(LANG_KEY, code)
    setLangState(code)
    cancel()
  }
  return { supported, listening, error, lang, setLang, toggle, cancel }
}
