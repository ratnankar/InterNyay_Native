import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useApp } from '../context/AppContext'
import usePlanFeatures from '../hooks/usePlanFeatures'
import { onForeground } from '../platform/lifecycle'
import api from '../services/api'

const ShellContext = createContext(null)
export const useShell = () => useContext(ShellContext)

let refreshReplies = () => {}
export const repliesSeen = () => refreshReplies()

export function ShellProvider({ children }) {
  const { activeNav, currentUser } = useApp()
  const { can, keys } = usePlanFeatures()
  const [drawer, setDrawer] = useState(false)
  const [chat, setChat] = useState(false)
  const [handles, setHandles] = useState(0)
  const [unread, setUnread] = useState(0)
  const key = `unread_replies_seen_${currentUser?.id ?? currentUser?.email ?? ''}`
  const [seen, setSeen] = useState(() => Number(localStorage.getItem(key)) || 0)
  const onSeenPage = activeNav === 'contact' || activeNav === 'notifications'

  const refresh = useCallback(() => {
    api.contact.unreadReplies().then(r => {
      const count = r?.count || 0
      setUnread(count)
      const stored = Number(localStorage.getItem(key)) || 0
      if (onSeenPage ? stored !== count : count < stored) {
        localStorage.setItem(key, String(count))
        setSeen(count)
      }
    }).catch(() => {})
  }, [key, onSeenPage])

  useEffect(() => {
    refreshReplies = refresh
    refresh()
    return onForeground(refresh)
  }, [refresh])

  const badge = onSeenPage ? 0 : Math.max(0, unread - seen)
  const showMenuHandle = useCallback(() => {
    setHandles(n => n + 1)
    return () => setHandles(n => n - 1)
  }, [])

  const menuHandle = handles > 0
  const value = useMemo(() => ({ can, keys, drawer, setDrawer, chat, setChat, badge, menuHandle, showMenuHandle }), [can, keys, drawer, chat, badge, menuHandle, showMenuHandle])
  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>
}
