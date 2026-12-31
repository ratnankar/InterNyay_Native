import { useEffect, useRef } from 'react'
import { Platform } from 'react-native'
import * as Notifications from 'expo-notifications'
import { byDate } from './agenda'

const KEY = 'internyay_reminders'
const CHANNEL = 'hearings'
const TIMES = { evening: [-1, 19, 'tomorrow'], morning: [0, 8, 'today'] }

export const REMINDER_TIMES = [{ value: 'evening', label: '7 PM the day before' }, { value: 'morning', label: '8 AM that day' }, { value: 'both', label: 'Both' }]
export const remindersAvailable = true

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) })

export function reminderSettings() {
  try { return { on: false, when: 'evening', ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { return { on: false, when: 'evening' } }
}

export async function allowReminders() {
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Hearing reminders', importance: Notifications.AndroidImportance.HIGH })
  const now = await Notifications.getPermissionsAsync()
  if (now.granted) return true
  return (await Notifications.requestPermissionsAsync()).granted
}

let queue = Promise.resolve()

export function scheduleReminders(agenda) {
  queue = queue.then(async () => {
    await Notifications.cancelAllScheduledNotificationsAsync()
    const { on, when } = reminderSettings()
    if (!on || !(await Notifications.getPermissionsAsync()).granted) return
    for (const [date, hearings] of byDate(agenda)) {
      for (const slot of when === 'both' ? ['evening', 'morning'] : [when]) {
        const [shift, hour, word] = TIMES[slot]
        const [y, m, d] = date.split('-').map(Number)
        const at = new Date(y, m - 1, d + shift, hour)
        if (at <= new Date()) continue
        const lines = hearings.slice(0, 6).map(h => [h.title, h.place].filter(Boolean).join(' · '))
        if (hearings.length > 6) lines.push(`and ${hearings.length - 6} more`)
        await Notifications.scheduleNotificationAsync({
          content: { title: `${hearings.length} hearing${hearings.length === 1 ? '' : 's'} ${word}`, body: lines.join('\n'), data: { date } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
        })
      }
    }
  }).catch(e => console.warn('Could not set the hearing reminders', e?.message))
  return queue
}

export const saveReminderSettings = next => localStorage.setItem(KEY, JSON.stringify(next))

export async function clearReminders() {
  await Notifications.cancelAllScheduledNotificationsAsync()
  await Notifications.dismissAllNotificationsAsync()
}

export function useReminderTap(onDate) {
  const response = Notifications.useLastNotificationResponse()
  const handled = useRef('')
  useEffect(() => {
    const date = response?.notification.request.content.data?.date
    const id = response?.notification.request.identifier
    if (!date || handled.current === id) return
    handled.current = id
    Notifications.clearLastNotificationResponse()
    onDate(date)
  }, [response])
}
