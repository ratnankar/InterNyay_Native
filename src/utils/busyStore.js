import { useSyncExternalStore } from 'react'
import { onForeground, onOnline } from '../platform/lifecycle'

const local = new Map()
let server = new Set()

const listeners = new Set()
let version = 0

function emit() {
  version += 1
  listeners.forEach(l => l())
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function actionKey(method, path, params) {
  let pathname = String(path || '')
  const pairs = []
  const q = pathname.indexOf('?')
  if (q >= 0) {
    new URLSearchParams(pathname.slice(q + 1)).forEach((v, k) => { if (v !== '') pairs.push(`${k}=${v}`) })
    pathname = pathname.slice(0, q)
  }
  if (pathname.length > 1 && pathname.endsWith('/')) pathname = pathname.slice(0, -1)
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') pairs.push(`${k}=${v}`)
    })
  }
  pairs.sort()
  return `${String(method).toUpperCase()} ${pathname}${pairs.length ? `?${pairs.join('&')}` : ''}`
}

export function beginAction(key) {
  local.set(key, (local.get(key) || 0) + 1)
  emit()
}

export function endAction(key) {
  const n = (local.get(key) || 0) - 1
  if (n > 0) local.set(key, n)
  else local.delete(key)
  if (n <= 0 && server.has(key)) server = new Set([...server].filter(k => k !== key))
  emit()
}

function isActionBusy(key) {
  return local.has(key) || server.has(key)
}

export function isActionBusyPath(path) {
  if (!path) return false
  const base = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path
  const hit = k => {
    const rest = k.slice(k.indexOf(' ') + 1)
    return rest === base || rest.startsWith(`${base}/`) || rest.startsWith(`${base}?`)
  }
  for (const k of local.keys()) if (hit(k)) return true
  for (const k of server) if (hit(k)) return true
  return false
}

let fetcher = null
let timer = null
let syncing = false
const POLL_MS = 2500

async function syncFromServer() {
  if (!fetcher || syncing) return
  syncing = true
  try {
    const list = await fetcher()
    if (Array.isArray(list)) {
      server = new Set(list.filter(k => typeof k === 'string'))
      emit()
    }
  } catch {
  } finally {
    syncing = false
    clearTimeout(timer)
    if ([...server].some(k => !local.has(k))) timer = setTimeout(syncFromServer, POLL_MS)
  }
}

export function startServerSync(load) {
  fetcher = load
  const ask = () => { if (localStorage.getItem('internyay_token')) syncFromServer() }
  ask()
  onForeground(ask)
  onOnline(ask)
}

export function useBusy(method, path, params) {
  const key = actionKey(method, path, params)
  return useSyncExternalStore(subscribe, () => isActionBusy(key))
}

export function useBusyPath(path) {
  return useSyncExternalStore(subscribe, () => isActionBusyPath(path))
}

export function useBusyTick() {
  return useSyncExternalStore(subscribe, () => version)
}
