import { useMemo } from 'react'
import { View } from 'react-native'
import { useCourts, groupCourtsByState } from '../../constants/courts'
import { Chip, Strip, Text } from '../../ui'

export default function CourtPicker({ value = [], onChange, disabled }) {
  const { rows, loaded } = useCourts()
  const groups = useMemo(() => {
    const district = new Map()
    const high = new Map()
    rows.forEach(r => {
      if (r.building || r.floor || r.courtNo) return
      const map = r.highCourt ? high : r.district ? district : null
      map?.set(r.court, [...(map.get(r.court) || []), r.id])
    })
    const byState = groupCourtsByState([...district.keys()]).map(([state, names]) => [state ? `${state} District Courts` : 'District Courts', names.map(n => [n, district.get(n)])])
    return [...byState, ['High Courts', [...high]]].filter(g => g[1].length)
  }, [rows])
  if (!loaded) return <Text>Loading courts…</Text>
  if (!groups.length) return <Text>No courts are listed yet.</Text>
  const toggle = (ids, on) => { if (!disabled) onChange(on ? value.filter(v => !ids.includes(v)) : [...value, ...ids.filter(id => !value.includes(id))]) }
  return groups.map(([title, courts]) => (
    <View key={title} style={{ gap: 8 }}>
      <Text variant="label">{title}</Text>
      <Strip contentContainerStyle={{ gap: 8 }}>
        {courts.map(([name, ids]) => {
          const on = ids.some(id => value.includes(id))
          return <Chip key={name} label={name} active={on} icon={on ? 'check' : undefined} onPress={() => toggle(ids, on)} />
        })}
      </Strip>
    </View>
  ))
}
