import { memo } from 'react'
import Svg, { Path } from 'react-native-svg'
import { ICON_PATHS } from './iconPaths'
import { useColors } from './theme'

export default memo(function Icon({ name, size = 20, color }) {
  const c = useColors()
  const d = ICON_PATHS[name]
  if (!d) return null
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={d} fill={color || c.textMid} />
    </Svg>
  )
})
