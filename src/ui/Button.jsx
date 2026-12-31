import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { LinearGradient } from 'expo-linear-gradient'
import { haptic } from '../utils/haptics'
import Icon from './Icon'
import Text from './Text'
import { FONT, makeStyles, radius, useColors } from './theme'

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

export function Press({ onPress, disabled, style, children, scale = 0.97, feedback = false, hitSlop, label, role = 'button', state, ...rest }) {
  const down = useSharedValue(0)
  const base = StyleSheet.flatten(style)?.opacity ?? 1
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: 1 - down.value * (1 - scale) }], opacity: base * (1 - down.value * 0.12) }))
  return (
    <AnimatedPressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, ...state }}
      disabled={disabled}
      hitSlop={hitSlop}
      onPressIn={() => { down.value = withTiming(1, { duration: 90 }) }}
      onPressOut={() => { down.value = withTiming(0, { duration: 160 }) }}
      onPress={onPress && (e => { if (feedback) haptic('commit'); onPress(e) })}
      {...rest}
      style={[animated, style]}
    >
      {children}
    </AnimatedPressable>
  )
}

const useStyles = makeStyles(c => ({
  base: { minHeight: 34, borderRadius: radius.md, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderColor: 'transparent' },
  small: { minHeight: 30, paddingHorizontal: 11, borderRadius: radius.sm, gap: 5 },
  gold: { borderWidth: 0, backgroundColor: '#C9A84C', shadowColor: '#8a6a1c', shadowOpacity: 0.28, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  outline: { backgroundColor: c.surface, borderColor: c.outline },
  danger: { backgroundColor: c.surface, borderColor: c.criticalLine },
  solidDanger: { backgroundColor: '#A32D2D' },
  navy: { backgroundColor: c.ink },
  ghost: { backgroundColor: 'transparent', paddingHorizontal: 8 },
  soft: { backgroundColor: c.surface2 },
  disabled: { opacity: 0.5 },
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  gradient: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius.md },
  text: { fontFamily: FONT.semi, fontSize: 13, lineHeight: 17, flexShrink: 1 },
  textSmall: { fontSize: 12, lineHeight: 15 },
  textGold: { fontFamily: FONT.bold, letterSpacing: 0.1 },
  icon: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  iconSmall: { width: 30, height: 30, borderRadius: radius.sm },
  bordered: { borderWidth: 1, borderColor: c.outline, backgroundColor: c.surface },
}))

export default function Button({ title, icon, kind = 'outline', small, busy, disabled, onPress, fill, grow, style, iconRight, label, role, selected, tint: ownTint }) {
  const s = useStyles()
  const c = useColors()
  const tint = ownTint || { gold: c.navy, outline: c.text, danger: c.critical, solidDanger: '#fff', navy: '#fff', ghost: c.goldText, soft: c.text }[kind]
  return (
    <Press onPress={onPress} disabled={disabled || busy} hitSlop={small ? 6 : 5} feedback={kind === 'gold' || kind === 'solidDanger'} label={label || title} role={role} state={role === 'tab' ? { selected: !!selected } : undefined}
      style={[s.base, small && s.small, s[kind], fill && s.fill, grow && s.grow, (disabled || busy) && s.disabled, style]}>
      {kind === 'gold' && <LinearGradient colors={['#e6cf83', '#C9A84C']} style={[s.gradient, small && { borderRadius: radius.sm }]} />}
      {busy ? <ActivityIndicator size="small" color={tint} /> : icon ? <View><Icon name={icon} size={small ? 14 : 16} color={tint} /></View> : null}
      {!!title && <Text style={[s.text, small && s.textSmall, kind === 'gold' && s.textGold]} color={tint} numberOfLines={2} center>{title}</Text>}
      {iconRight && <View><Icon name={iconRight} size={small ? 14 : 16} color={tint} /></View>}
    </Press>
  )
}

export function IconButton({ icon, onPress, label, color, size = 18, small, bordered, disabled, busy, style }) {
  const s = useStyles()
  const c = useColors()
  return (
    <Press onPress={onPress} disabled={disabled || busy} label={label} hitSlop={small ? 8 : 6}
      style={[s.icon, small && s.iconSmall, bordered && s.bordered, disabled && s.disabled, style]}>
      {busy ? <ActivityIndicator size="small" color={color || c.muted} /> : <Icon name={icon} size={size} color={color || c.textMid} />}
    </Press>
  )
}

export function ButtonRow({ children, style }) {
  return <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, style]}>{children}</View>
}
