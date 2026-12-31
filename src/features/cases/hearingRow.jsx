import { View } from 'react-native'
import { formatDisplayDate } from '../../utils/dateUtils'
import { Icon, makeStyles, radius, Text, useColors } from '../../ui'

export const useHearingStyles = makeStyles(c => ({
  entry: { flexDirection: 'row', gap: 9 },
  rail: { width: 11, alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2.5, borderColor: c.gold, backgroundColor: c.surface, marginTop: 5 },
  line: { flex: 1, width: 2, backgroundColor: c.line, marginTop: 3 },
  body: { flex: 1, gap: 6, paddingBottom: 14 },
  order: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.surfaceAlt, borderRadius: radius.md, paddingVertical: 5, paddingLeft: 9, paddingRight: 6, borderWidth: 1, borderColor: c.lineSoft },
  head: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 30, marginTop: -5 },
  headText: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
}))

export function OrderRow({ children, date }) {
  const s = useHearingStyles()
  const c = useColors()
  return (
    <View style={s.order}>
      <Icon name="file" size={15} color={c.critical} />
      <View style={{ flex: 1, paddingLeft: 3 }}>
        <Text variant="smallStrong">Order</Text>
        {!!date && <Text variant="small">{formatDisplayDate(date)}</Text>}
      </View>
      {children}
    </View>
  )
}
