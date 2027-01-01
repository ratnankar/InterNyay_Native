import { isForeground, onForeground } from '../platform/lifecycle'
import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../services/api'
import { isTodayInIndia } from '../utils/dateUtils'

const POLL_MS = 30_000

export default function useImportantNotifications(enabled) {
  const [queue, setQueue] = useState([])

  const dismissedRef = useRef(new Set())

  const poll = useCallback(async () => {
    try {
      const data = await api.notifications.pendingImportant()
      const fresh = (Array.isArray(data) ? data : []).filter(n => !dismissedRef.current.has(n.id) && isTodayInIndia(n.createdAt))
      const freshById = new Map(fresh.map(n => [n.id, n]))

      setQueue(prev => {
        const kept = prev.filter(n => freshById.has(n.id)).map(n => freshById.get(n.id))
        const keptIds = new Set(kept.map(n => n.id))
        return [...kept, ...fresh.filter(n => !keptIds.has(n.id))]
      })
    } catch {}
  }, [])

  useEffect(() => {
    if (!enabled) {
      setQueue([])
      return undefined
    }

    poll()
    const timer = setInterval(() => { if (isForeground()) poll() }, POLL_MS)
    const stop = onForeground(poll)

    return () => {
      clearInterval(timer)
      stop()
    }
  }, [enabled, poll])

  const dismiss = useCallback((id) => {
    dismissedRef.current.add(id)
    setQueue(q => q.filter(n => n.id !== id))
    api.notifications.dismiss(id).catch(() => {})
  }, [])

  return { current: queue[0] || null, remaining: queue.length, dismiss }
}
