import { View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useOffline } from '../platform/offlineCache'
import { navToPath } from '../routes/paths'
import { formatTimestamp } from '../utils/dateUtils'
import { alpha, Icon, IconButton, makeStyles, Press, Text, useColors } from '../ui'
import Brand from './Brand'
import MenuArrow from './MenuArrow'
import { useShell } from './ShellContext'

const useStyles = makeStyles(c => ({
  bar: { backgroundColor: c.surface, zIndex: 1 },
  fade: { position: 'absolute', left: 0, right: 0, top: '100%', height: 24 },
  row: { height: 48, flexDirection: 'row', alignItems: 'center', paddingRight: 6, gap: 11 },
  tab: { width: 22.5, height: 34, marginLeft: -3.75, boxShadow: '0px 2px 6px rgba(10, 22, 40, 0.18)', borderTopRightRadius: 17, borderBottomRightRadius: 17, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1 },
  offline: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: c.warnTint, paddingHorizontal: 16, paddingVertical: 7 },
  dot: { position: 'absolute', top: 7, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: '#C62828', borderWidth: 1.5, borderColor: c.surface },
}))

function OfflineStrip() {
  const s = useStyles()
  const c = useColors()
  const { offline, savedAt } = useOffline()
  if (!offline) return null
  return (
    <View style={s.offline} accessibilityLiveRegion="polite">
      <Icon name="wifi-off" size={17} color={c.pending} />
      <Text variant="small" color={c.text} style={{ flex: 1 }}>
        No connection. {savedAt ? `Showing details saved ${formatTimestamp(savedAt)}.` : 'Changes cannot be saved right now.'}
      </Text>
    </View>
  )
}

function Fade() {
  const s = useStyles()
  const c = useColors()
  return <LinearGradient pointerEvents="none" colors={[c.surface, alpha(c.surface, 0.6), alpha(c.surface, 0)]} style={s.fade} />
}

export function AppBar({ onMenu, onHome, action }) {
  const s = useStyles()
  const c = useColors()
  const insets = useSafeAreaInsets()
  return (
    <View style={[s.bar, { paddingTop: insets.top }]}>
      <View style={s.row}>
        <Press style={s.tab} label="Open menu" onPress={onMenu} hitSlop={{ top: 8, bottom: 8, left: 0, right: 10 }}>
          <MenuArrow to="right" />
        </Press>
        <Press label="Go to the first page" onPress={onHome} style={s.title}><Brand height={26} /></Press>
        <View>
          <IconButton icon={action.icon} label={action.label} onPress={action.onPress} color={c.text} size={20} />
          {!!action.dot && <View style={s.dot} pointerEvents="none" />}
        </View>
      </View>
      <OfflineStrip />
      <Fade />
    </View>
  )
}

export function TopBar() {
  const { setDrawer, badge } = useShell()
  return <AppBar onMenu={() => setDrawer(true)} onHome={() => router.navigate('/dashboard')} action={{ icon: 'bell', label: badge ? `Notifications, ${badge} unread` : 'Notifications', dot: badge > 0, onPress: () => router.navigate(navToPath('notifications')) }} />
}

export function DetailBar({ title, subtitle, right, onBack }) {
  const s = useStyles()
  const c = useColors()
  const insets = useSafeAreaInsets()
  return (
    <View style={[s.bar, { paddingTop: insets.top }]}>
      <View style={[s.row, { paddingLeft: 6, gap: 4 }]}>
        <IconButton icon="arrow-left" label="Back" color={c.text} size={20} onPress={onBack || (() => (router.canGoBack() ? router.back() : router.replace('/dashboard')))} />
        <View style={s.title}>
          <Text variant="heading" numberOfLines={1}>{title}</Text>
          {!!subtitle && <Text variant="small" numberOfLines={1}>{subtitle}</Text>}
        </View>
        {right}
      </View>
      <OfflineStrip />
      <Fade />
    </View>
  )
}
