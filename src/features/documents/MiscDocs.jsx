import { View } from 'react-native'
import { MISC_APP_NAME } from '../../constants/data'
import { groupMiscDocuments } from '../../utils/documentUtils'
import { Section, Text } from '../../ui'

export default function MiscDocs({ docs, renderRow }) {
  const groups = groupMiscDocuments(docs)
  const count = groups.reduce((n, g) => n + g.docs.length, 0)
  if (!count) return null
  return (
    <Section icon="folders" title={`${MISC_APP_NAME.short} Documents`} summary={`${groups.length} application${groups.length !== 1 ? 's' : ''} • ${count} file${count !== 1 ? 's' : ''}`}>
      {groups.map(g => <View key={g.id} style={{ gap: 8 }}><Text variant="label">{g.name}</Text>{g.docs.map(renderRow)}</View>)}
    </Section>
  )
}
