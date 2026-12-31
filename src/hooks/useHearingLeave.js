import { onForeground } from '../platform/lifecycle'
import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../services/api'
import { formatDate } from '../utils/dateUtils'

const REFRESH_MS = 10 * 60 * 1000

export default function useHearingLeave(date, hearings) {
  const [infoByCase, setInfoByCase] = useState({})

  const loadRef = useRef(null)
  const reload = useCallback(() => loadRef.current?.(), [])

  const dateKey = formatDate(date)
  const signature = hearings
    .map(c => `${c.id}:${c.court}:${c.district}:${c.courtNo || ''}`)
    .join('|')
  const needed = hearings.length > 0

  useEffect(() => {
    if (!needed) {
      setInfoByCase({})
      return undefined
    }

    let alive = true

    function load() {
      api.cases.hearingLeave({ date: dateKey })
        .then(rows => {
          if (!alive) return
          const map = {}
          ;(Array.isArray(rows) ? rows : []).forEach(r => { map[r.caseId] = r })
          setInfoByCase(map)
        })
        .catch(err => {
          console.warn('Could not load hearing details (judge / leave / cause list no.):', err?.message || err)
        })
    }

    loadRef.current = load
    load()
    const timer = setInterval(load, REFRESH_MS)
    const stop = onForeground(load)

    return () => {
      alive = false
      loadRef.current = null
      clearInterval(timer)
      stop()
    }
  }, [dateKey, signature, needed])

  return [infoByCase, reload]
}
