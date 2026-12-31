import { Fragment, useEffect, useState } from 'react'
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Image } from 'expo-image'
import Animated, { FadeIn, FadeOut, runOnJS, SlideInLeft, SlideOutLeft, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useApp } from '../context/AppContext'
import { navToPath } from '../routes/paths'
import { accountIdOf, getAccounts } from '../utils/accounts'
import { confirmDialog } from '../utils/confirmDialog'
import { Icon, makeStyles, Press, radius, Text, useLayout, useTheme } from '../ui'
import Brand from './Brand'
import { visibleItems } from './nav'
import { useShell } from './ShellContext'

const useStyles = makeStyles(c => ({
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: c.scrim },
  panel: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#0a1628', borderTopRightRadius: 20, borderBottomRightRadius: 20, overflow: 'hidden' },
  head: { paddingHorizontal: 18, paddingBottom: 10 },
  group: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 36, marginHorizontal: 9, paddingHorizontal: 11, borderRadius: radius.md },
  on: { backgroundColor: 'rgba(255, 255, 255, 0.11)', borderLeftWidth: 2, borderLeftColor: '#C9A84C' },
  foot: { borderTopWidth: 1, borderTopColor: 'rgba(255, 255, 255, 0.1)', paddingTop: 8 },
  line: { height: 1, backgroundColor: 'rgba(255, 255, 255, 0.1)', marginTop: 6 },
  user: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 50 },
  avatar: { backgroundColor: '#0a1628', borderWidth: 1, borderColor: '#C9A84C', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  badge: { minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#C9A84C', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
}))

const LINE = '#d6deec'
const QUIET = '#93a2bd'
const GOLD = '#e6cf83'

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
      <Icon name={icon} size={17} color={tint || (active ? GOLD : QUIET)} />
      <Text variant={active ? 'strong' : 'body'} color={tint || (active ? '#fff' : LINE)} style={{ flex: 1 }}>{label}</Text>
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
  const { width } = useLayout()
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
      <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)} style={s.scrim}><Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close menu" /></Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View entering={SlideInLeft.duration(240)} exiting={SlideOutLeft.duration(180)} style={[s.panel, { width: Math.min(width * 0.72, 264), paddingTop: insets.top + 14 }, moved]} accessibilityViewIsModal>
          <View style={s.head}><Brand kind="tagline" height={34} onDark /></View>
          <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
            {items.map((item, i) => (
              <Fragment key={item.id}>
                {!!item.group && item.group !== items[i - 1]?.group && <View style={s.group}><Text variant="smallStrong" color={QUIET}>{item.group}</Text></View>}
                <Item icon={item.icon} label={item.label} badge={item.badge} active={active === item.id} onPress={() => go(item)} />
              </Fragment>
            ))}
          </ScrollView>
          <View style={[s.foot, { paddingBottom: insets.bottom + 10 }]}>
            {account && (
              <ScrollView style={{ maxHeight: 360 }}>
                {links.map(l => <Item key={l.label} icon={l.icon} label={l.label} active={!!l.id && active === l.id} badge={l.badge} onPress={() => go(l)} />)}
                <Item icon={theme === 'dark' ? 'sun' : 'moon'} label={theme === 'dark' ? 'Light mode' : 'Dark mode'} onPress={toggleTheme} />
                <View style={s.group}><Text variant="smallStrong" color={QUIET}>Switch account</Text></View>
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
                <Text variant="strong" color="#fff" numberOfLines={1}>{currentUser?.name || roleOf(currentUser)}</Text>
                <Text variant="small" color={QUIET}>{(!currentUser?.corporateAccount && String(currentUser?.barNo || '').trim()) || roleOf(currentUser)}</Text>
              </View>
              {!account && badge > 0 && <View style={s.badge}><Text variant="smallStrong" color="#0a1628" style={{ fontSize: 12 }}>{badge}</Text></View>}
              <View style={{ transform: [{ rotate: account ? '0deg' : '180deg' }] }}><Icon name="chevron-down" color={QUIET} /></View>
            </Press>
            <Item icon="logout" label="Sign Out" tint="#f3aaa4" onPress={() => { close(); confirmSignOut(handleLogout) }} />
          </View>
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
