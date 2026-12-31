import * as SecureStore from 'expo-secure-store'
import Storage from 'expo-sqlite/kv-store'

const TOKEN = 'internyay_token'
const ACCOUNTS = 'internyay_accounts'
const secure = new Map()

const accountKey = id => `internyay_account_${String(id).replace(/[^A-Za-z0-9._-]/g, '_')}`

function readSecure(key) {
  if (!secure.has(key)) {
    let value = null
    try { value = SecureStore.getItem(key) } catch {}
    secure.set(key, value)
  }
  return secure.get(key)
}

function writeSecure(key, value) {
  secure.set(key, value)
  SecureStore.setItem(key, value)
}

function dropSecure(key) {
  secure.set(key, null)
  SecureStore.deleteItemAsync(key).catch(() => {})
}

function readAccounts() {
  const list = JSON.parse(Storage.getItemSync(ACCOUNTS) || '[]')
  return JSON.stringify(list.map(a => ({ ...a, token: readSecure(accountKey(a.id)) })))
}

function writeAccounts(text) {
  const next = JSON.parse(text)
  const kept = new Set(next.map(a => String(a.id)))
  JSON.parse(Storage.getItemSync(ACCOUNTS) || '[]')
    .filter(a => !kept.has(String(a.id)))
    .forEach(a => dropSecure(accountKey(a.id)))
  next.forEach(({ id, token }) => { if (readSecure(accountKey(id)) !== token) writeSecure(accountKey(id), token) })
  Storage.setItemSync(ACCOUNTS, JSON.stringify(next.map(({ token, ...rest }) => rest)))
}

const local = {
  getItem(key) {
    if (key === TOKEN) return readSecure(TOKEN)
    if (key === ACCOUNTS) return readAccounts()
    return Storage.getItemSync(key)
  },
  setItem(key, value) {
    const text = String(value)
    if (key === TOKEN) writeSecure(TOKEN, text)
    else if (key === ACCOUNTS) writeAccounts(text)
    else Storage.setItemSync(key, text)
  },
  removeItem(key) {
    if (key === TOKEN) dropSecure(TOKEN)
    else if (key === ACCOUNTS) writeAccounts('[]')
    else Storage.removeItemSync(key)
  },
}

const memory = new Map()
const session = {
  getItem: key => (memory.has(key) ? memory.get(key) : null),
  setItem: (key, value) => { memory.set(key, String(value)) },
  removeItem: key => { memory.delete(key) },
}

Object.defineProperty(globalThis, 'localStorage', { value: local, configurable: true, writable: true })
Object.defineProperty(globalThis, 'sessionStorage', { value: session, configurable: true, writable: true })

export const storageKeys = () => Storage.getAllKeysSync()
