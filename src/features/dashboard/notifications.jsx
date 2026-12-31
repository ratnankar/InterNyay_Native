import { useState } from 'react'
import { View } from 'react-native'
import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { formatDisplayDate, formatShortDate, formatTimestamp } from '../../utils/dateUtils'
import { Badge, Button, Card, IconButton, LinkText, Row, Sheet, Text, useColors } from '../../ui'

function useNotificationPdf() {
  const { setDocPreview, addToast } = useApp()
  return item => api.notifications.preview(item.id).then(url => setDocPreview({ url, title: item.title })).catch(() => addToast('Could not open the PDF.', 'error'))
}

export function NotificationSheet({ item: n, onClose }) {
  const c = useColors()
  const viewPdf = useNotificationPdf()
  const [busy, setBusy] = useState(false)
  const published = formatTimestamp(n.createdAt)
  return (
    <Sheet title={n.title} onClose={onClose}>
      <Row wrap gap={8}><Badge label={n.source} color="#8a6b1c" />{!!n.important && <Badge label="Important" color={c.critical} />}</Row>
      {!!n.date && <Text variant="small">Notice date: {formatDisplayDate(n.date)}</Text>}
      {!!published && <Text variant="small">Published: {published}</Text>}
      {n.message ? <LinkText text={n.message} selectable /> : <Text color={c.muted}>No additional message.</Text>}
      {!!n.hasPdf && <Button icon="pdf" title="View attached PDF" busy={busy} onPress={async () => { setBusy(true); await viewPdf(n); setBusy(false) }} />}
    </Sheet>
  )
}

export function NotificationRow({ item: n, onPress, full }) {
  const c = useColors()
  const viewPdf = useNotificationPdf()
  return (
    <Card nested={!!n.hasPdf} onPress={onPress} label={n.title} style={{ padding: 13, gap: 6 }} accent={n.important ? c.critical : undefined}>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: 5 }}>
          <Row wrap gap={7}><Badge label={n.source} color="#8a6b1c" />{!!n.important && <Badge label="Important" color={c.critical} />}</Row>
          <Text variant="strong" numberOfLines={full ? undefined : 2}>{n.title}</Text>
          {full && !!n.message && <Text variant="small" numberOfLines={3}>{n.message}</Text>}
          <Text variant="small">{n.createdAt ? formatTimestamp(n.createdAt) : n.date ? formatShortDate(n.date) : ''}</Text>
        </View>
        {!!n.hasPdf && <IconButton icon="pdf" label={`View PDF of ${n.title}`} color={c.critical} size={25} onPress={() => viewPdf(n)} />}
      </Row>
    </Card>
  )
}
