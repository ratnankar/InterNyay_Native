import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, useColorScheme, useWindowDimensions, View } from 'react-native'
import { Image } from 'expo-image'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated'

const HOLD = 1300
const EMBLEM = 190
const FOOT = 68
const NAME_WIDTH = 200
const NAME_RATIO = 1040 / 334
const ART = {
  light: { back: '#f7f1e0', emblem: require('../../assets/splash.png'), name: require('../../assets/brand/wordmark-tag.png') },
  dark: { back: '#0a1628', emblem: require('../../assets/splash-dark.png'), name: require('../../assets/brand/wordmark-tag-dark.png') },
}

export default function Opening({ ready }) {
  const dark = useColorScheme() === 'dark'
  const { width, height } = useWindowDimensions()
  const [shown, setShown] = useState(false)
  const [held, setHeld] = useState(false)
  const art = ART[dark ? 'dark' : 'light']
  const nameWidth = Math.min(NAME_WIDTH, width - 64)
  const nameHeight = nameWidth / NAME_RATIO
  const foot = Math.max(16, Math.min(FOOT, (height - EMBLEM) / 2 - nameHeight - 12))

  const reveal = useCallback(() => {
    SplashScreen.hideAsync()
    setShown(true)
  }, [])

  useEffect(() => {
    const timer = setTimeout(reveal, 600)
    return () => clearTimeout(timer)
  }, [reveal])

  useEffect(() => {
    if (!shown) return undefined
    const timer = setTimeout(() => setHeld(true), HOLD)
    return () => clearTimeout(timer)
  }, [shown])

  if (held && ready) return null
  return (
    <Animated.View exiting={FadeOut.duration(280)} style={[styles.cover, { backgroundColor: art.back }]} accessible accessibilityLabel="InterNyay. Your chamber, in your pocket">
      <StatusBar key={String(ready)} style={dark ? 'light' : 'dark'} />
      <View style={styles.centre}>
        <Image source={art.emblem} style={styles.emblem} contentFit="contain" onLoadEnd={reveal} />
      </View>
      {shown && (
        <Animated.View entering={FadeInDown.delay(150).duration(500)} style={[styles.below, { bottom: foot }]}>
          <Image source={art.name} style={{ width: nameWidth, height: nameHeight }} contentFit="contain" />
        </Animated.View>
      )}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 100, elevation: 100 },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emblem: { width: EMBLEM, height: EMBLEM },
  below: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
})
