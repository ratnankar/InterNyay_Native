import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { Redirect, router, usePathname } from 'expo-router'
import { useApp } from '../../context/AppContext'
import { onForeground } from '../../platform/lifecycle'
import { adminTabPath, rememberAdminTab } from '../../routes/paths'
import api from '../../services/api'
import { DrawerPanel } from '../../shell/Drawer'
import { AppBar } from '../../shell/TopBar'
import { Chip, makeStyles, PageHeader, Screen } from '../../ui'
import { TABS } from './tabs'

const AdminContext = createContext(null)
const useAdmin = () => useContext(AdminContext)

const EVERY = 300_000
const useStyles = makeStyles(c => ({ strip: { flexGrow: 0, flexShrink: 0, backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.line }, chips: { paddingHorizontal: 14, paddingVertical: 9, gap: 8 } }))

export function openTab(id, pathname) {
  const path = adminTabPath(id)
  if (id === 'overview') { if (router.canDismiss()) router.dismissTo(path); else router.replace(path) } else if (pathname === '/admin') router.push(path)
  else router.replace(path)
}

function unseenIn(list, key) {
  const seen = localStorage.getItem(key)
  return seen === null ? list.filter(m => m.status === 'NEW').length : list.filter(m => Number(m.id) > Number(seen)).length
}

export function AdminProvider({ children }) {
  const { currentUser } = useApp()
  const [drawer, setDrawer] = useState(false)
  const [unseen, setUnseen] = useState(0)
  const key = `internyay_contact_seen_${currentUser?.id ?? 'admin'}`
  const refresh = useCallback(() => { api.admin.contactMessages.list().then(r => { if (Array.isArray(r)) setUnseen(unseenIn(r, key)) }).catch(() => {}) }, [key])
  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, EVERY)
    const stop = onForeground(refresh)
    return () => { clearInterval(timer); stop() }
  }, [refresh])
  const markSeen = useCallback(list => {
    const last = list.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0)
    const before = localStorage.getItem(key)
    if (before === null || last > Number(before)) localStorage.setItem(key, String(last))
    setUnseen(0)
  }, [key])
  const value = useMemo(() => ({ drawer, setDrawer, unseen, markSeen }), [drawer, unseen, markSeen])
  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>
}

export function AdminDrawer() {
  const { drawer, setDrawer, unseen } = useAdmin()
  const pathname = usePathname()
  if (!drawer) return null
  const active = pathname === '/admin' ? 'overview' : pathname.split('/')[2]
  const items = TABS.map(t => ({ ...t, badge: t.id === 'contact' ? unseen : 0, onPress: () => openTab(t.id, pathname) }))
  return <DrawerPanel onClose={() => setDrawer(false)} items={items} active={active} links={[{ id: 'profile', icon: 'user', label: 'My Profile', path: '/admin/profile' }]} />
}

export function AdminBar() {
  const { setDrawer, unseen } = useAdmin()
  const pathname = usePathname()
  return <AppBar onMenu={() => setDrawer(true)} onHome={() => openTab('overview', pathname)} action={{ icon: 'mail', label: unseen ? `Contact messages, ${unseen} new` : 'Contact messages', dot: unseen > 0, onPress: () => openTab('contact', pathname) }} />
}

function Siblings({ tab }) {
  const s = useStyles()
  const pathname = usePathname()
  const list = useRef(null)
  if (!tab.group) return null
  return (
    <ScrollView ref={list} horizontal showsHorizontalScrollIndicator={false} style={s.strip} contentContainerStyle={s.chips}>
      {TABS.filter(t => t.group === tab.group).map(t => (
        <View key={t.id} onLayout={t.id === tab.id ? e => list.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 60), animated: false }) : undefined}>
          <Chip label={t.label} icon={t.icon} active={t.id === tab.id} onPress={() => openTab(t.id, pathname)} />
        </View>
      ))}
    </ScrollView>
  )
}

export function AdminPage({ id = 'overview' }) {
  const { unseen, markSeen } = useAdmin()
  const pathname = usePathname()
  const [version, setVersion] = useState(0)
  const tab = TABS.find(t => t.id === id)
  useEffect(() => { if (tab) rememberAdminTab(tab.id) }, [tab])
  if (!tab) return <Redirect href="/admin" />
  return (
    <View style={{ flex: 1 }}>
      <AdminBar />
      <Siblings tab={tab} />
      <Screen key={tab.id} form clearance={28} onRefresh={() => setVersion(v => v + 1)}>
        <PageHeader title={tab.id === 'overview' ? 'Admin Console' : tab.label} />
        <tab.Body refreshKey={version} unseen={unseen} onOpen={t => openTab(t, pathname)} onLoaded={markSeen} />
      </Screen>
    </View>
  )
}
