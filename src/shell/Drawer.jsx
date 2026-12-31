import { Fragment, useEffect, useState } from 'react'
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import Animated, { FadeIn, FadeOut, runOnJS, SlideInLeft, SlideOutLeft, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useApp } from '../context/AppContext'
import { navToPath } from '../routes/paths'
import { accountIdOf, getAccounts } from '../utils/accounts'
import { confirmDialog } from '../utils/confirmDialog'
import { FILL, FONT, Icon, makeStyles, Press, Text, useLayout, useTheme } from '../ui'
import Brand from './Brand'
import MenuArrow from './MenuArrow'
import { visibleItems } from './nav'
import { useShell } from './ShellContext'

const PANEL = 240
const HANDLE = 30

const useStyles = makeStyles(c => ({
  scrim: { ...FILL, backgroundColor: c.scrim },
  slide: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  panel: { flex: 1, marginRight: HANDLE / 2 },
  close: { position: 'absolute', right: 0, boxShadow: '0px 2px 8px rgba(0, 0, 0, 0.3)', width: HANDLE, height: HANDLE, borderRadius: HANDLE / 2, backgroundColor: '#C9A84C', borderWidth: 1, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  head: { marginHorizontal: 15, paddingLeft: 12, paddingBottom: 18, borderBottomWidth: 1, borderBottomColor: 'rgba(255, 255, 255, 0.1)' },
  list: { paddingTop: 14, paddingBottom: 10, paddingHorizontal: 15, gap: 1 },
  group: { paddingHorizontal: 13, paddingTop: 11, paddingBottom: 3 },
  groupText: { fontFamily: FONT.semi, fontSize: 12, lineHeight: 15 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 37, paddingHorizontal: 13, borderRadius: 9 },
  on: { backgroundColor: 'rgba(255, 255, 255, 0.11)' },
  mark: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 9, borderLeftWidth: 2.5, borderLeftColor: '#C9A84C', borderTopLeftRadius: 9, borderBottomLeftRadius: 9 },
  icon: { width: 20, alignItems: 'center' },
  foot: { marginHorizontal: 15, borderTopWidth: 1, borderTopColor: 'rgba(255, 255, 255, 0.1)', paddingTop: 12, gap: 6 },
  line: { height: 1, backgroundColor: 'rgba(255, 255, 255, 0.1)', marginVertical: 6 },
  user: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 12, paddingVertical: 7, marginHorizontal: -7, borderRadius: 11, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.07)', backgroundColor: 'rgba(255, 255, 255, 0.05)' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  role: { fontFamily: FONT.body, fontSize: 11.5, lineHeight: 16 },
  avatar: { backgroundColor: '#0f2648', borderWidth: 1, borderColor: '#C9A84C', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  badge: { minWidth: 21, height: 21, borderRadius: 11, backgroundColor: '#C9A84C', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
}))

const LINE = 'rgba(255, 255, 255, 0.72)'
const QUIET = 'rgba(255, 255, 255, 0.55)'
const GOLD = '#e6c870'
const RED = '#f36b6b'

export function Avatar({ picture, size = 36 }) {
  const s = useStyles()
  return (
    <View style={[s.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      {picture ? <Image source={{ uri: picture }} style={{ width: size, height: size }} contentFit="cover" /> : <Icon name="user" size={size * 0.48} color="#C9A84C" />}
    </View>
  )
}

function Item({ icon, label, active, onPress, badge, tint }) {
  const s = useStyles()
  return (
    <Press onPress={onPress} scale={0.98} style={[s.item, active && s.on]} label={label} state={{ selected: !!active }}>
      {active && <View style={s.mark} pointerEvents="none" />}
      <View style={s.icon}><Icon name={icon} size={18} color={tint || (active ? GOLD : LINE)} /></View>
      <Text color={tint || (active ? '#fff' : LINE)} style={{ flex: 1, fontFamily: active ? FONT.bold : FONT.medium }} numberOfLines={1}>{label}</Text>
      {badge > 0 && <View style={s.badge}><Text variant="smallStrong" color="#0a1628" style={{ fontSize: 12 }}>{badge}</Text></View>}
    </Press>
  )
}

function roleOf(user) {
  const role = String(user?.role || '').toUpperCase()
  return role === 'ADMIN' ? 'Administrator' : role === 'ASSOCIATE' ? 'Associate' : user?.corporateAccount ? 'Corporate' : 'Advocate'
}

async function confirmSignOut(handleLogout) {
  if (await confirmDialog({ title: 'Sign out?', message: 'Are you sure you want to sign out?', confirmLabel: 'Sign Out', danger: false })) handleLogout()
}

export function DrawerPanel({ onClose: close, items, active, links, badge = 0 }) {
  const s = useStyles()
  const insets = useSafeAreaInsets()
  const { width, height } = useLayout()
  const panel = Math.min(width * 0.72, PANEL)
  const { theme, toggleTheme } = useTheme()
  const { currentUser, handleLogout, switchAccount, addAccount } = useApp()
  const [account, setAccount] = useState(false)
  const x = useSharedValue(0)

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true })
    return () => sub.remove()
  }, [])

  const pan = Gesture.Pan().activeOffsetX([-12, 9999])
    .onUpdate(e => { x.value = Math.min(0, e.translationX) })
    .onEnd(e => {
      if (e.translationX < -70 || e.velocityX < -700) runOnJS(close)()
      else x.value = withTiming(0)
    })
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }))

  const go = item => { close(); if (item.onPress) item.onPress(); else router.navigate(item.path) }
  const others = account ? getAccounts().filter(a => a.id !== accountIdOf(currentUser)) : []

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)} style={s.scrim}><Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close the menu" /></Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View entering={SlideInLeft.duration(240)} exiting={SlideOutLeft.duration(180)} style={[s.slide, { width: panel + HANDLE / 2 }, moved]} pointerEvents="box-none" accessibilityViewIsModal>
          <LinearGradient colors={['#0d2347', '#0a1628']} locations={[0, 0.7]} start={{ x: 0.2, y: 0 }} end={{ x: 0.6, y: 1 }} style={[s.panel, { paddingTop: insets.top + 22 }]}>
            <View style={s.head}><Brand kind="tagline" height={Math.min(40, (panel - 45) * 176 / 758)} onDark /></View>
            <ScrollView contentContainerStyle={s.list}>
              {items.map((item, i) => (
                <Fragment key={item.id}>
                  {!!item.group && item.group !== items[i - 1]?.group && <View style={s.group}><Text style={s.groupText} color={QUIET}>{item.group}</Text></View>}
                  <Item icon={item.icon} label={item.label} badge={item.badge} active={active === item.id} onPress={() => go(item)} />
                </Fragment>
              ))}
            </ScrollView>
            <View style={[s.foot, { paddingBottom: insets.bottom + 10 }]}>
              {account && (
                <ScrollView style={{ maxHeight: Math.min(360, height * 0.45) }}>
                  {links.map(l => <Item key={l.label} icon={l.icon} label={l.label} active={!!l.id && active === l.id} badge={l.badge} onPress={() => go(l)} />)}
                  <Item icon={theme === 'dark' ? 'sun' : 'moon'} label={theme === 'dark' ? 'Light mode' : 'Dark mode'} onPress={toggleTheme} />
                  <View style={s.group}><Text style={s.groupText} color={QUIET}>Switch account</Text></View>
                  {others.map(a => (
                    <Press key={a.id} style={s.user} onPress={() => { close(); switchAccount(a.id) }} label={`Switch to ${a.user?.name || a.user?.email}`}>
                      <Avatar picture={a.user?.profilePicture} size={32} />
                      <View style={{ flex: 1 }}>
                        <Text variant="strong" color="#fff" numberOfLines={1}>{a.user?.name || 'Account'}</Text>
                        <Text variant="small" color={QUIET} numberOfLines={1}>{roleOf(a.user)}{a.user?.email ? ` · ${a.user.email}` : ''}</Text>
                      </View>
                    </Press>
                  ))}
                  <Item icon="plus" label="Add another account" onPress={() => { close(); addAccount() }} />
                  <View style={s.line} />
                </ScrollView>
              )}
              <Press style={s.user} onPress={() => setAccount(v => !v)} scale={0.98} label="Profile, plan and contact us" state={{ expanded: account }}>
                <Avatar picture={currentUser?.profilePicture} />
                <View style={{ flex: 1 }}>
                  <View style={s.nameRow}>
                    <Text variant="subheading" color="#fff" numberOfLines={1} style={{ flexShrink: 1 }}>{currentUser?.name || roleOf(currentUser)}</Text>
                    <View style={{ transform: [{ rotate: account ? '0deg' : '180deg' }] }}><Icon name="chevron-down" size={17} color={QUIET} /></View>
                  </View>
                  <Text style={s.role} color={QUIET} numberOfLines={1}>{(!currentUser?.corporateAccount && String(currentUser?.barNo || '').trim()) || roleOf(currentUser).toUpperCase()}</Text>
                </View>
                {!account && badge > 0 && <View style={s.badge}><Text variant="smallStrong" color="#0a1628" style={{ fontSize: 12 }}>{badge}</Text></View>}
              </Press>
              <Item icon="logout" label="Sign Out" tint={RED} onPress={() => { close(); confirmSignOut(handleLogout) }} />
            </View>
          </LinearGradient>
          <Press style={[s.close, { top: insets.top + 27 }]} onPress={close} label="Close menu" hitSlop={8}><MenuArrow to="left" /></Press>
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

export default function Drawer() {
  const { drawer, setDrawer, can, keys, badge } = useShell()
  const { activeNav, currentUser, isAssociate } = useApp()
  if (!drawer) return null
  const items = visibleItems({ isAssociate, corporateId: currentUser?.corporateId, can, keys }).map(i => ({ ...i, path: navToPath(i.id) }))
  const links = [
    { id: 'profile', icon: 'user', label: 'My Profile', path: '/profile' },
    ...(isAssociate ? [] : [{ id: 'myplan', icon: 'card', label: 'My Plan', path: '/my-plan' }]),
    { id: 'contact', icon: 'mail', label: 'Contact Us', path: '/contact', badge },
    { icon: 'megaphone', label: 'Give Feedback', path: '/contact?topic=feedback' },
  ]
  return <DrawerPanel onClose={() => setDrawer(false)} items={items} active={activeNav} links={links} badge={badge} />
}
