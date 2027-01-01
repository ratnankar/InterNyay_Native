import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { Dimensions, StyleSheet, useWindowDimensions } from 'react-native'
import * as SystemUI from 'expo-system-ui'

const light = {
  dark: false,
  navy: '#0a1628', gold: '#C9A84C', goldText: '#7a5d14', goldLight: '#e6cf83',
  goldTint: '#fbf5e4', goldLine: '#ead9a8',
  bg: '#f4f7fb', surface: '#ffffff', surfaceAlt: '#f7f9fc', surface2: '#f1f4f9',
  text: '#0f1b30', textMid: '#3d4859', muted: '#566176', faint: '#7b869b',
  line: '#dde4ee', lineSoft: '#e9eef5', input: '#d3dbe8', outline: '#c3cfe0', sunday: '#b45309', natureTint: '#e4eaf5', natureText: '#16386f',
  active: '#0F6E56', pending: '#BA7517', onhold: '#185FA5', critical: '#A32D2D', criticalTint: '#fbeeee', criticalLine: '#efcccc',
  successTint: '#e8f5f0', infoTint: '#e9f1fa', warnTint: '#fdf3e2',
  district: '#2e7d32', high: '#c62828',
  scrim: 'rgba(8, 16, 32, 0.52)', shadow: '#0a1628', ink: '#0a1628', onInk: '#ffffff',
}

const dark = {
  dark: true,
  navy: '#0a1628', gold: '#C9A84C', goldText: '#e3c872', goldLight: '#e6cf83',
  goldTint: '#2a2717', goldLine: '#4b431f',
  bg: '#0a1020', surface: '#121c30', surfaceAlt: '#0f1829', surface2: '#1a2740',
  text: '#e8edf6', textMid: '#c3cde0', muted: '#9aa7bf', faint: '#8793ab',
  line: '#212d46', lineSoft: '#1b2640', input: '#2d3b58', outline: '#34435f', sunday: '#e8ab5b', natureTint: '#1d2f52', natureText: '#a9c4f2',
  active: '#34c79a', pending: '#e5a540', onhold: '#62a6ea', critical: '#f07f7f', criticalTint: '#2c1a24', criticalLine: '#573039',
  successTint: '#10302d', infoTint: '#14283f', warnTint: '#2f2617',
  district: '#6fcf74', high: '#f07878',
  scrim: 'rgba(2, 5, 12, 0.68)', shadow: '#000000', ink: '#1d2c49', onInk: '#ffffff',
}

export const FONT = {
  body: 'SourceSans3_400Regular',
  medium: 'SourceSans3_500Medium',
  semi: 'SourceSans3_600SemiBold',
  bold: 'SourceSans3_700Bold',
  headingLight: 'PlayfairDisplay_400Regular',
  heading: 'PlayfairDisplay_600SemiBold',
  headingBold: 'PlayfairDisplay_700Bold',
}

const screen = Dimensions.get('screen')
export const TABLET = Math.min(screen.width, screen.height) >= 600
const SCALE = TABLET ? 1.15 : 1
export const px = n => (SCALE === 1 || Math.abs(n) < 3 ? n : Math.round(n * SCALE * 2) / 2)
const SIZED = /^(fontSize|lineHeight|gap|rowGap|columnGap|width|height|top|left|right|bottom|(min|max)(Width|Height)|(padding|margin)[A-Za-z]*|border[A-Za-z]*Radius)$/
const enlarged = new WeakSet()

function enlarge(style) {
  const out = {}
  for (const [key, value] of Object.entries(style)) out[key] = typeof value === 'number' && SIZED.test(key) ? px(value) : value
  enlarged.add(out)
  return out
}

export function textScale(style) {
  if (SCALE === 1 || !style) return style
  if (Array.isArray(style)) return style.map(textScale)
  if (enlarged.has(style) || !(style.fontSize || style.lineHeight)) return style
  return { ...style, ...(style.fontSize && { fontSize: px(style.fontSize) }), ...(style.lineHeight && { lineHeight: px(style.lineHeight) }) }
}

export const radius = { sm: 8, md: 10, card: 13, lg: 18, pill: 999 }

const KEY = 'internyay_theme'
const ThemeContext = createContext({ c: light, theme: 'light', toggleTheme: () => {} })

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => (localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'))
  const c = theme === 'dark' ? dark : light

  useEffect(() => {
    localStorage.setItem(KEY, theme)
    SystemUI.setBackgroundColorAsync(c.bg).catch(() => {})
  }, [theme, c])

  const toggleTheme = useCallback(() => setTheme(t => (t === 'dark' ? 'light' : 'dark')), [])
  const value = useMemo(() => ({ c, theme, toggleTheme }), [c, theme, toggleTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)
export const useColors = () => useContext(ThemeContext).c

const sized = styles => (SCALE === 1 ? styles : Object.fromEntries(Object.entries(styles).map(([name, style]) => [name, enlarge(style)])))

export function makeStyles(build, { fixed = false } = {}) {
  const cache = new Map()
  return function useStyles() {
    const c = useColors()
    if (!cache.has(c)) cache.set(c, StyleSheet.create(fixed ? build(c) : sized(build(c))))
    return cache.get(c)
  }
}

export const cardShadow = c => ({
  shadowColor: c.shadow, shadowOpacity: c.dark ? 0 : 0.045, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: c.dark ? 0 : 1,
})

const WIDE = 768
export const PAGE_MAX = 1180
export const PAGE_PAD = TABLET ? 18 : 12

export function useLayout() {
  const { width, height } = useWindowDimensions()
  const wide = width >= WIDE
  return { width, height, wide, narrow: width < 350, inner: Math.min(width, PAGE_MAX) - px(PAGE_PAD) * 2, columns: width >= 1100 ? 3 : wide ? 2 : 1 }
}

export const alpha = (hex, a) => {
  const n = parseInt(String(hex).slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

const LIFT = { '#0B7A75': '#35c2ba', '#C62828': '#f07f7f', '#6A4C93': '#b79be0', '#1F5FAF': '#62a6ea', '#2E7D32': '#6fcf74', '#1565C0': '#62a6ea', '#AD1457': '#f08ab4', '#8D6E63': '#c3a79d', '#558B2F': '#9ccc65', '#6b7385': '#9aa7bf', '#00897B': '#4db6ac', '#7E57C2': '#b39ddb' }
const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const luminance = rgb => rgb.map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
const fitted = new Map()

function fit(hex, dark) {
  const key = `${hex}${dark}`
  if (!fitted.has(key)) {
    let rgb = channels(hex)
    for (let i = 0; i < 20 && (dark ? luminance(rgb) < 0.3 : luminance(rgb) > 0.19); i++) rgb = rgb.map(v => Math.round(dark ? v + (255 - v) * 0.12 : v * 0.92))
    fitted.set(key, `#${rgb.map(v => v.toString(16).padStart(2, '0')).join('')}`)
  }
  return fitted.get(key)
}

export const readable = (hex, c) => {
  const color = (c.dark && LIFT[hex]) || hex
  return /^#[0-9a-f]{6}$/i.test(color) ? fit(color, !!c.dark) : color
}
