import { useEffect, useState } from 'react'
import { plansApi } from '../services/api'
import { useApp } from '../context/AppContext'
import { onLiveRefresh } from '../utils/liveRefresh'

export default function usePlanFeatures() {
  const { loggedIn, currentUser } = useApp()
  const [keys, setKeys] = useState(null)
  const who = `${currentUser?.id ?? currentUser?.email ?? ''}:${currentUser?.planCode ?? ''}`
  useEffect(() => {
    if (!loggedIn) { setKeys(null); return }
    let cancelled = false
    plansApi.features().then(k => { if (!cancelled) setKeys(k) }).catch(() => { if (!cancelled) setKeys(null) })
    return () => { cancelled = true }
  }, [loggedIn, who])
  useEffect(() => {
    if (!loggedIn) return undefined
    return onLiveRefresh(() => { plansApi.features().then(k => setKeys(k)).catch(() => {}) })
  }, [loggedIn])
  return { keys, can: key => keys == null || keys.includes(key) }
}
