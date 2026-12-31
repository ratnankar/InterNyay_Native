let notice = ''
const listeners = new Set()

export function endSession(message) {
  notice = message || ''
  listeners.forEach(fn => fn())
}

export function takeNotice() {
  const text = notice
  notice = ''
  return text
}

export function onSessionEnd(fn) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
