import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { makeStyles, Press, px } from '../ui'
import DraggableArrow from './DraggableArrow'
import MenuArrow from './MenuArrow'
import { useShell } from './ShellContext'

const useStyles = makeStyles(c => ({
  place: { position: 'absolute', left: -3.75 },
  tab: { width: 22.5, height: 34, boxShadow: '0px 2px 6px rgba(10, 22, 40, 0.18)', borderTopRightRadius: 17, borderBottomRightRadius: 17, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' },
}))

export default function MenuHandle() {
  const s = useStyles()
  const insets = useSafeAreaInsets()
  const { menuHandle, drawer, setDrawer } = useShell()
  if (!menuHandle || drawer) return null
  return (
    <DraggableArrow style={[s.place, { top: insets.top + px(7) }]}>
      <Press style={s.tab} label="Open menu" onPress={() => setDrawer(true)} hitSlop={{ top: 8, bottom: 8, left: 0, right: 10 }}>
        <MenuArrow to="right" />
      </Press>
    </DraggableArrow>
  )
}
