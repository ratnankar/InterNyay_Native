import '../platform/storage'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { View } from 'react-native'
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider as NavigationTheme } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useFonts } from 'expo-font'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { PlayfairDisplay_400Regular } from '@expo-google-fonts/playfair-display/400Regular'
import { PlayfairDisplay_600SemiBold } from '@expo-google-fonts/playfair-display/600SemiBold'
import { PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display/700Bold'
import { SourceSans3_400Regular } from '@expo-google-fonts/source-sans-3/400Regular'
import { SourceSans3_500Medium } from '@expo-google-fonts/source-sans-3/500Medium'
import { SourceSans3_600SemiBold } from '@expo-google-fonts/source-sans-3/600SemiBold'
import { SourceSans3_700Bold } from '@expo-google-fonts/source-sans-3/700Bold'
import { loadOptions } from '../constants/optionsStore'
import { AppProvider } from '../context/AppContext'
import Hosts from '../hosts/Hosts'
import Opening from '../shell/Opening'
import { OverlayProvider, useTheme } from '../ui'
import { ThemeProvider } from '../ui/theme'

SplashScreen.preventAutoHideAsync()

export { default as ErrorBoundary } from '../shell/ErrorScreen'

function Navigation() {
  const { c, theme } = useTheme()
  const colors = useMemo(() => {
    const base = theme === 'dark' ? DarkTheme : DefaultTheme
    return { ...base, colors: { ...base.colors, primary: c.gold, background: c.bg, card: c.surface, text: c.text, border: c.line } }
  }, [c, theme])
  return (
    <NavigationTheme value={colors}>
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'fade_from_bottom', animationDuration: 220 }} />
        <Hosts />
      </View>
    </NavigationTheme>
  )
}

export default function RootLayout() {
  const [fonts, fontError] = useFonts({ PlayfairDisplay_400Regular, PlayfairDisplay_600SemiBold, PlayfairDisplay_700Bold, SourceSans3_400Regular, SourceSans3_500Medium, SourceSans3_600SemiBold, SourceSans3_700Bold })
  const [options, setOptions] = useState(false)
  const [run, setRun] = useState(0)
  const ready = (fonts || fontError) && options

  useEffect(() => { loadOptions(3000).finally(() => setOptions(true)) }, [])

  const restart = useCallback(path => {
    router.replace(path)
    setRun(n => n + 1)
  }, [])

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {ready ? (
        <SafeAreaProvider>
          <KeyboardProvider>
            <ThemeProvider>
              <AppProvider key={run} restart={restart}>
                <OverlayProvider>
                  <Navigation />
                </OverlayProvider>
              </AppProvider>
            </ThemeProvider>
          </KeyboardProvider>
        </SafeAreaProvider>
      ) : null}
      <Opening ready={!!ready} />
    </GestureHandlerRootView>
  )
}
