import { View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useOffline } from '../platform/offlineCache'
import { navToPath } from '../routes/paths'
import { formatTimestamp } from '../utils/dateUtils'
import { Icon, IconButton, makeStyles, Press, Text, useColors } from '../ui'
import Brand from './Brand'
import { useShell } from './ShellContext'

const useStyles = makeStyles(c => ({
  bar: { backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.line },
  row: { height: 58, flexDirection: 'row', alignItems: 'center', paddingRight: 8, gap: 12 },
  tab: { width: 38, height: 44, borderTopRightRadius: 22, borderBottomRightRadius: 22, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1 },
  offline: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: c.warnTint, paddingHorizontal: 16, paddingVertical: 7 },
  dot: { position: 'absolute', top: 9, right: 9, width: 10, height: 10, borderRadius: 5, backgroundColor: '#C62828', borderWidth: 1.5, borderColor: c.surface },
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

export function AppBar({ onMenu, onHome, action }) {
  const s = useStyles()
  const c = useColors()
  const insets = useSafeAreaInsets()
  return (
    <View style={[s.bar, { paddingTop: insets.top }]}>
      <View style={s.row}>
        <Press style={s.tab} label="Open menu" onPress={onMenu} hitSlop={8}>
          <Icon name="chevron-right" size={24} color="#0a1628" />
        </Press>
        <Press label="Go to the first page" onPress={onHome} style={s.title}><Brand height={31} /></Press>
        <View>
          <IconButton icon={action.icon} label={action.label} onPress={action.onPress} color={c.text} size={23} />
          {!!action.dot && <View style={s.dot} pointerEvents="none" />}
        </View>
      </View>
      <OfflineStrip />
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
        <IconButton icon="arrow-left" label="Back" color={c.text} size={23} onPress={onBack || (() => (router.canGoBack() ? router.back() : router.replace('/dashboard')))} />
        <View style={s.title}>
          <Text variant="heading" numberOfLines={1}>{title}</Text>
          {!!subtitle && <Text variant="small" numberOfLines={1}>{subtitle}</Text>}
        </View>
        {right}
      </View>
      <OfflineStrip />
    </View>
  )
}
