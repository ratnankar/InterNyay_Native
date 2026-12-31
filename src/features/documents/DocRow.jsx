import { View } from 'react-native'
import { docIcon } from '../../components/misc/miscUtils'
import { useApp } from '../../context/AppContext'
import { formatDisplayDate } from '../../utils/dateUtils'
import { confirmDialog } from '../../utils/confirmDialog'
import { documentTitle, documentTypeLabel, evidenceTitle, isEvidenceDocument, isOrderDocument } from '../../utils/documentUtils'
import { Button, ButtonRow, Card, Icon, IconButton, makeStyles, Row, Text, useColors } from '../../ui'

const useStyles = makeStyles(c => ({
  icon: { width: 32, height: 32, borderRadius: 8, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  flat: { gap: 7, paddingVertical: 4 },
}))

const TINT = { pdf: 'critical', word: 'onhold', sheet: 'active', image: 'pending' }

export default function DocRow({ doc, onDelete, flat, compact }) {
  const s = useStyles()
  const c = useColors()
  const { handleViewDocument, handleDownloadDocument, setRenameDocTarget } = useApp()
  const evidence = isEvidenceDocument(doc)
  const title = evidence ? evidenceTitle(doc) : documentTitle(doc)
  const icon = docIcon(doc.fileName || doc.name)
  const label = documentTypeLabel(doc)
  async function remove() {
    if (await confirmDialog(`Delete ${evidence ? 'evidence' : 'document'} "${title}"?`)) onDelete(doc)
  }
  const body = (
    <>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={s.icon}><Icon name={icon} size={17} color={c[TINT[icon]] || c.muted} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="strong">{title}</Text>
          <Text variant="caption">{[label, doc.size || 'Unknown size', doc.date && formatDisplayDate(String(doc.date).slice(0, 10))].filter(Boolean).join(' • ')}</Text>
        </View>
        {!isOrderDocument(doc) && <IconButton small icon="edit" label={`Rename ${title}`} color={c.muted} size={15} onPress={() => setRenameDocTarget({ ...doc, _edit: true })} />}
      </Row>
      <ButtonRow>
        <Button fill small icon="eye" title="Open" onPress={() => handleViewDocument(doc)} />
        {!compact && <Button fill small icon="download" title="Download" onPress={() => handleDownloadDocument(doc)} />}
        {onDelete && <Button fill={!compact} small kind="danger" icon="trash" title={compact ? '' : 'Delete'} onPress={remove} />}
      </ButtonRow>
    </>
  )
  return flat ? <View style={s.flat}>{body}</View> : <Card>{body}</Card>
}
