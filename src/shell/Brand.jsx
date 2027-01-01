import { Image } from 'expo-image'
import { useColors } from '../ui'

const LOGOS = {
  lockup: [require('../../assets/brand/lockup.png'), require('../../assets/brand/lockup-dark.png')],
  tagline: [require('../../assets/brand/lockup-tag.png'), require('../../assets/brand/lockup-tag-dark.png')],
}
const RATIO = 758 / 176

export default function Brand({ kind = 'lockup', height, onDark }) {
  const c = useColors()
  const [light, dark] = LOGOS[kind]
  return <Image source={onDark ?? c.dark ? dark : light} style={{ height, width: height * RATIO }} contentFit="contain" accessibilityLabel={kind === 'tagline' ? 'InterNyay. Your chamber, in your pocket' : 'InterNyay'} />
}
