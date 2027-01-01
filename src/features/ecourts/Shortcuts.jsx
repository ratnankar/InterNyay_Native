import { View } from 'react-native'
import { CNR_PARTS, ECOURT_GUIDE } from '../../constants/ecourtGuide'
import { Card, Columns, Icon, makeStyles, Row, Text, useColors } from '../../ui'

const useStyles = makeStyles(c => ({
  pick: { paddingVertical: 10, borderRadius: 13 },
  step: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: c.goldTint, borderWidth: 1, borderColor: c.goldLine },
  parts: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingTop: 10, borderTopWidth: 1, borderTopColor: c.lineSoft },
  part: { alignItems: 'center', minWidth: 52, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface2 },
}))

export function Picks({ title, items }) {
  const s = useStyles()
  const c = useColors()
  if (!items.length) return null
  return (
    <View style={{ gap: 8 }}>
      <Text variant="label" color={c.muted}>{title}</Text>
      <Columns>
        {items.map(item => (
          <Card key={item.key} label={item.title} onPress={item.onPick} style={s.pick}>
            <Row>
              <Icon name={item.icon} color={c.muted} />
              <View style={{ flex: 1 }}><Text variant="strong" numberOfLines={1}>{item.title}</Text><Text variant="caption" numberOfLines={1}>{item.note}</Text></View>
              <Icon name="chevron-right" color={c.muted} />
            </Row>
          </Card>
        ))}
      </Columns>
    </View>
  )
}

export function SearchGuide({ mode }) {
  const s = useStyles()
  const guide = ECOURT_GUIDE[mode]
  if (!guide) return null
  return (
    <Card>
      <Text variant="heading">{guide.title}</Text>
      {guide.steps.map((step, i) => (
        <Row key={step} gap={9} style={{ alignItems: 'flex-start' }}>
          <View style={s.step}><Text variant="caption">{i + 1}</Text></View>
          <Text style={{ flex: 1 }}>{step}</Text>
        </Row>
      ))}
      {mode === 'cnr' && (
        <View style={s.parts} accessible accessibilityLabel="Parts of the CNR number DLND020047882015">
          {CNR_PARTS.map(([value, label]) => <View key={label} style={s.part}><Text variant="strong">{value}</Text><Text variant="caption">{label}</Text></View>)}
        </View>
      )}
    </Card>
  )
}
