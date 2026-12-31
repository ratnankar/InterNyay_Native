import { useSyncExternalStore } from 'react'
import { storageKeys } from './storage'

const PREFIX = 'offline:'
const MAX_CHARS = 6_000_000
const SKIP = /^\/(in-flight|captcha|chat|admin|public|notifications\/(stamp|important)|cause-list|case-search|cases\/cnr)/
const fresh = new Set()
const listeners = new Set()
let status = { offline: false, savedAt: 0 }

const owner = () => {
  try { return JSON.parse(localStorage.getItem('internyay_user') || 'null')?.id ?? 'guest' } catch { return 'guest' }
}
const keyOf = path => `${PREFIX}${owner()}:${path}`

function publish(next) {
  if (next.offline === status.offline && next.savedAt === status.savedAt) return
  status = next
  listeners.forEach(fn => fn())
}

export const isCacheable = path => !SKIP.test(path)

export function writeCached(path, text) {
  const key = keyOf(path)
  fresh.add(key)
  publish({ offline: false, savedAt: 0 })
  if (text.length > MAX_CHARS) return
  try { localStorage.setItem(key, `${Date.now()}|${text}`) } catch {}
}

export function readCached(path) {
  const key = keyOf(path)
  publish({ ...status, offline: true })
  if (fresh.has(key)) return undefined
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return undefined
    const cut = raw.indexOf('|')
    publish({ offline: true, savedAt: Math.max(status.savedAt, Number(raw.slice(0, cut))) })
    return JSON.parse(raw.slice(cut + 1))
  } catch {
    return undefined
  }
}

export function clearOfflineCache() {
  fresh.clear()
  try { storageKeys().filter(k => k.startsWith(PREFIX)).forEach(k => localStorage.removeItem(k)) } catch {}
  publish({ offline: false, savedAt: 0 })
}

export function useOffline() {
  return useSyncExternalStore(fn => { listeners.add(fn); return () => listeners.delete(fn) }, () => status, () => status)
}
