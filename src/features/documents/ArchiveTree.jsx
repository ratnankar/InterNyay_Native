import { useMemo } from 'react'
import { View } from 'react-native'
import useSeeMore from '../../hooks/useSeeMore'
import useSessionState from '../../hooks/useSessionState'
import { groupByYearMonth } from '../../utils/archiveUtils'
import { Button, Icon, makeStyles, Press, Row, SeeMore, Text, useColors } from '../../ui'

const useStyles = makeStyles(c => ({
  year: { backgroundColor: c.surface, borderRadius: 17, borderWidth: 1, borderColor: c.line, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 42, paddingHorizontal: 13, backgroundColor: c.surfaceAlt },
  month: { borderTopWidth: 1, borderTopColor: c.line },
  monthHead: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 40, paddingLeft: 15, paddingRight: 13 },
  count: { minWidth: 22, alignItems: 'center', borderRadius: 11, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface2, paddingHorizontal: 7 },
  items: { paddingHorizontal: 11, paddingBottom: 11, gap: 9 },
}))

function Month({ items, renderItems, resetKey }) {
  const { visible, remaining, showMore } = useSeeMore(items, resetKey, 20)
  return <>{renderItems(visible)}<SeeMore remaining={remaining} onPress={showMore} /></>
}

function Head({ label, count, open, onPress, month }) {
  const s = useStyles()
  const c = useColors()
  return (
    <Press scale={0.995} style={month ? s.monthHead : s.head} onPress={onPress} state={{ expanded: open }} label={`${label}, ${count}`}>
      <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}><Icon name="chevron-right" size={16} color={c.text} /></View>
      <Text variant={month ? 'subheading' : 'heading'} style={{ flex: 1 }}>{label}</Text>
      <View style={s.count}><Text variant="smallStrong" color={c.muted} style={{ fontSize: 12 }}>{count}</Text></View>
    </Press>
  )
}

export default function ArchiveTree({ items, getDate, renderItems, stateKey, forceOpen }) {
  const s = useStyles()
  const groups = useMemo(() => groupByYearMonth(items, getDate), [items, getDate])
  const [open, setOpen] = useSessionState(`archive_${stateKey}`, {})
  const years = groups.map(y => ({ ...y, id: String(y.key), months: (y.months || []).map(m => ({ ...m, id: `${y.key}/${m.key}` })) }))
  const first = [years[0]?.id, years[0]?.months[0]?.id]
  const isOpen = id => forceOpen || (open[id] ?? first.includes(id))
  const toggle = id => setOpen(o => ({ ...o, [id]: !isOpen(id) }))
  const all = value => setOpen(Object.fromEntries(years.flatMap(y => [y.id, ...y.months.map(m => m.id)]).map(id => [id, value])))
  return (
    <>
      {!forceOpen && (
        <Row gap={7} style={{ justifyContent: 'flex-end' }}>
          <Button small title="Expand all" onPress={() => all(true)} />
          <Button small title="Collapse all" onPress={() => all(false)} />
        </Row>
      )}
      {years.map(y => (
        <View key={y.id} style={s.year}>
          <Head label={y.label ?? y.key} count={y.months.reduce((n, m) => n + m.items.length, 0)} open={isOpen(y.id)} onPress={() => toggle(y.id)} />
          {isOpen(y.id) && y.months.map(m => (
            <View key={m.id} style={s.month}>
              <Head month label={m.label ?? m.key} count={m.items.length} open={isOpen(m.id)} onPress={() => toggle(m.id)} />
              {isOpen(m.id) && <View style={s.items}><Month items={m.items} renderItems={renderItems} resetKey={m.id} /></View>}
            </View>
          ))}
        </View>
      ))}
    </>
  )
}
