import { useEffect } from 'react'
import { AppState } from 'react-native'
import { router } from 'expo-router'
import { useApp } from '../context/AppContext'
import { startBackground, stopBackground } from '../platform/background'
import { clearDevice, syncDevice } from '../platform/deviceSync'
import { useReminderTap } from '../platform/reminders'
import { drawWidget } from '../platform/widget'
import { useSessionRole } from '../shell/session'
import { parseIsoDate } from '../utils/dateUtils'

export default function DeviceHost() {
  const { cases, dataLoaded, casesReady, loggedIn, setCalendarDate, setCalendarViewDate } = useApp()
  const role = useSessionRole()
  const user = loggedIn && !!role
  useEffect(() => {
    if (!user || !dataLoaded || !casesReady) return undefined
    const timer = setTimeout(() => syncDevice(cases).catch(() => {}), 1200)
    return () => clearTimeout(timer)
  }, [user, dataLoaded, casesReady, cases])
  useEffect(() => {
    if (user) startBackground()
    else if (!loggedIn) { stopBackground().catch(() => {}); clearDevice().catch(() => {}) }
  }, [user, loggedIn, role])
  useEffect(() => {
    drawWidget()
    const sub = AppState.addEventListener('change', () => drawWidget())
    return () => sub.remove()
  }, [])
  useReminderTap(date => {
    if (!loggedIn) return
    const day = parseIsoDate(date)
    setCalendarDate(day)
    setCalendarViewDate(day)
    router.navigate('/dashboard')
  })
  return null
}
