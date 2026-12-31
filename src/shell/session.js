import { useApp } from '../context/AppContext'

function cachedRole() {
  try { return JSON.parse(localStorage.getItem('internyay_user') || '{}').role || '' } catch { return '' }
}

export function useSessionRole() {
  const { loggedIn, currentUser } = useApp()
  return loggedIn ? String(currentUser?.role || cachedRole()).toUpperCase() : ''
}
