import { Image } from 'expo-image'
import { useColors } from '../ui'

const LOGOS = {
  lockup: [require('../../assets/brand/lockup.png'), require('../../assets/brand/lockup-dark.png')],
  tagline: [require('../../assets/brand/lockup-tagline.png'), require('../../assets/brand/lockup-tagline-dark.png')],
}
export const RATIOS = { lockup: 758 / 176, tagline: 1070 / 264 }

export default function Brand({ kind = 'lockup', height, onDark }) {
  const c = useColors()
  const [light, dark] = LOGOS[kind]
  return <Image source={onDark ?? c.dark ? dark : light} style={{ height, width: height * RATIOS[kind] }} contentFit="contain" cachePolicy="memory" accessibilityLabel={kind === 'tagline' ? 'InterNyay. Your chamber, in your pocket' : 'InterNyay'} />
}
