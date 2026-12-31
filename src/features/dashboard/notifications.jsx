import { useState } from 'react'
import { View } from 'react-native'
import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { formatDisplayDate, formatShortDate, formatTimestamp } from '../../utils/dateUtils'
import { Badge, Button, Card, LinkText, Row, Sheet, Text, useColors } from '../../ui'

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
    <Card nested={!!(full && n.hasPdf)} onPress={onPress} label={n.title} style={{ gap: 4 }}>
      <Row wrap gap={9} style={{ rowGap: 3 }}>
        <Text variant="smallStrong" color={c.goldText}>{n.source}</Text>
        {!!n.date && <Text variant="caption">{formatShortDate(n.date)}</Text>}
        {!!n.important && <View style={{ borderRadius: 12, backgroundColor: '#A32D2D', paddingHorizontal: 8, paddingVertical: 1 }}><Text variant="smallStrong" color="#fff" style={{ fontSize: 12 }}>Important</Text></View>}
      </Row>
      <Text variant="heading" numberOfLines={full ? undefined : 2} style={{ fontSize: 14, lineHeight: 20 }}>{n.title}</Text>
      {!!n.createdAt && <Text variant="caption">Published {formatTimestamp(n.createdAt)}</Text>}
      {full && !!n.message && <Text variant="small" color={c.textMid} numberOfLines={3}>{n.message}</Text>}
      {full && !!n.hasPdf && <Button small icon="pdf" title="View PDF" label={`View PDF of ${n.title}`} style={{ alignSelf: 'flex-start', marginTop: 5 }} onPress={() => viewPdf(n)} />}
    </Card>
  )
}
