import { useMemo } from 'react'
import useSeeMore from '../../hooks/useSeeMore'
import useSessionState from '../../hooks/useSessionState'
import { groupByYearMonth } from '../../utils/archiveUtils'
import { Section, SeeMore, Text } from '../../ui'

function Month({ items, renderItems, resetKey }) {
  const { visible, remaining, showMore } = useSeeMore(items, resetKey, 20)
  return <>{renderItems(visible)}<SeeMore remaining={remaining} onPress={showMore} /></>
}

export default function ArchiveTree({ items, getDate, renderItems, stateKey, forceOpen }) {
  const groups = useMemo(() => groupByYearMonth(items, getDate), [items, getDate])
  const [open, setOpen] = useSessionState(`archive_${stateKey}`, {})
  const first = groups[0] && `${groups[0].key}/${groups[0].months?.[0]?.key}`
  const months = groups.flatMap(y => (y.months || []).map(m => ({ ...m, year: y, id: `${y.key}/${m.key}` })))
  let year = null
  return months.map(m => {
    const heading = year !== m.year.key
    year = m.year.key
    const shown = forceOpen || (open[m.id] ?? m.id === first)
    return [
      heading && months.length > 1 && <Text key={`y${m.year.key}`} variant="title">{m.year.label ?? m.year.key}</Text>,
      <Section key={m.id} icon="calendar" title={m.label ?? m.key} summary={`${m.items.length} item${m.items.length === 1 ? '' : 's'}`} open={shown} onToggle={() => setOpen(o => ({ ...o, [m.id]: !shown }))}>
        <Month items={m.items} renderItems={renderItems} resetKey={m.id} />
      </Section>,
    ]
  })
}
