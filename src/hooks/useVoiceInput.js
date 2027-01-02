import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { IDLE, createDictation } from '../voice/dictation'
import { available, createEngine } from '../voice/engine'
import { VOICE_LANGUAGES } from '../voice/models'

export { VOICE_LANGUAGES }

const LANG_KEY = 'internyay.voiceLang'

export default function useVoiceInput(onText) {
  const [lang, setLangState] = useState(() => { const saved = localStorage.getItem(LANG_KEY); return VOICE_LANGUAGES.some(l => l.code === saved) ? saved : 'en-IN' })
  const [supported] = useState(available)
  const [state, setState] = useState(IDLE)
  const latest = useRef(onText)
  const session = useRef(null)
  latest.current = onText

  useEffect(() => {
    if (!supported) return undefined
    const engine = createEngine()
    const dictation = createDictation({ engine, onText: text => latest.current?.(text), onState: setState })
    const events = engine.subscribe(dictation.handle)
    const app = AppState.addEventListener('change', next => { if (next === 'background' && dictation.recording()) dictation.cancel() })
    session.current = dictation
    return () => {
      dictation.cancel()
      events.remove()
      app.remove()
      session.current = null
    }
  }, [supported])

  const cancel = useCallback(() => { session.current?.cancel() }, [])

  function toggle() {
    const dictation = session.current
    if (!dictation) return
    if (dictation.active()) dictation.stop()
    else dictation.start(lang)
  }

  function setLang(code) {
    localStorage.setItem(LANG_KEY, code)
    setLangState(code)
    cancel()
  }

  return { supported, ...state, lang, setLang, toggle, cancel }
}
