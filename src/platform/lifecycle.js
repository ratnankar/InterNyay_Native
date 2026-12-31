import { AppState } from 'react-native'
import NetInfo from '@react-native-community/netinfo'

let state = AppState.currentState
let online = true
const foreground = new Set()
const onlineAgain = new Set()

const run = set => set.forEach(fn => { try { fn() } catch {} })

AppState.addEventListener('change', next => {
  const returning = next === 'active' && state !== 'active'
  state = next
  if (returning) run(foreground)
})

NetInfo.addEventListener(info => {
  const now = info.isConnected !== false
  const returning = now && !online
  online = now
  if (returning) run(onlineAgain)
})

const listen = (set, fn) => {
  set.add(fn)
  return () => { set.delete(fn) }
}

export const isForeground = () => state !== 'background' && state !== 'inactive'
export const onForeground = fn => listen(foreground, fn)
export const onOnline = fn => listen(onlineAgain, fn)
