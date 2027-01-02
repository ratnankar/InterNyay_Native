import { useSyncExternalStore } from 'react'

const KEY = 'internyay_menu_arrow'
const listeners = new Set()
let offset = null

function read() {
  if (offset === null) offset = Math.max(0, Number(localStorage.getItem(KEY)) || 0)
  return offset
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function saveArrowOffset(value) {
  offset = Math.round(value)
  localStorage.setItem(KEY, String(offset))
  listeners.forEach(listener => listener())
}

export const useArrowOffset = () => useSyncExternalStore(subscribe, read)
