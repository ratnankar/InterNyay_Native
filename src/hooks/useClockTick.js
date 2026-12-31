import { onForeground } from '../platform/lifecycle'
import { useEffect, useState } from 'react'

export default function useClockTick() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000)
    const stop = onForeground(() => setNow(new Date()))
    return () => { clearInterval(id); stop() }
  }, [])
  return now
}
