import { memo } from 'react'
import Svg, { Path } from 'react-native-svg'

const SHAPES = { right: 'M9 6l6 6-6 6', left: 'M15 6l-6 6 6 6' }

export default memo(function MenuArrow({ to }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path d={SHAPES[to]} fill="none" stroke="#0a1628" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  )
})
