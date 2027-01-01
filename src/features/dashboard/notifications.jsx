import { useState } from 'react'
import { View } from 'react-native'
import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { formatDisplayDate, formatShortDate, formatTimestamp } from '../../utils/dateUtils'
import { Badge, Button, Card, Icon, LinkText, makeStyles, Press, Row, Sheet, Text, useColors } from '../../ui'

const useStyles = makeStyles(c => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: c.bg },
  body: { flex: 1, gap: 2 },
  title: { fontSize: 13.5, lineHeight: 19 },
  pdf: { width: 36, height: 36, borderRadius: 9, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' },
  tag: { borderRadius: 12, backgroundColor: '#A32D2D', paddingHorizontal: 8, paddingVertical: 1 },
  tagText: { fontSize: 12 },
}))

function ImportantTag() {
  const s = useStyles()
  return <View style={s.tag}><Text variant="smallStrong" color="#fff" style={s.tagText}>Important</Text></View>
}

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
  const s = useStyles()
  const c = useColors()
  const viewPdf = useNotificationPdf()
  if (!full) {
    return (
      <View style={s.row}>
        <Press style={s.body} scale={0.99} onPress={onPress} label={n.title}>
          <Row wrap gap={8} style={{ rowGap: 2 }}>
            <Text variant="smallStrong" color={c.goldText}>{n.source}</Text>
            {!!n.important && <ImportantTag />}
          </Row>
          <Text variant="body" color={c.text} numberOfLines={1} style={s.title}>{n.title}</Text>
          <Text variant="caption">{n.createdAt ? formatTimestamp(n.createdAt) : formatShortDate(n.date)}</Text>
        </Press>
        {!!n.hasPdf && (
          <Press style={s.pdf} onPress={() => viewPdf(n)} label={`View PDF of ${n.title}`} hitSlop={6}>
            <Icon name="pdf" size={16} color={c.text} />
          </Press>
        )}
      </View>
    )
  }
  return (
    <Card nested={!!n.hasPdf} onPress={onPress} label={n.title} style={{ gap: 4 }}>
      <Row wrap gap={9} style={{ rowGap: 3 }}>
        <Text variant="smallStrong" color={c.goldText}>{n.source}</Text>
        {!!n.date && <Text variant="caption">{formatShortDate(n.date)}</Text>}
        {!!n.important && <ImportantTag />}
      </Row>
      <Text variant="heading" style={{ fontSize: 14, lineHeight: 20 }}>{n.title}</Text>
      {!!n.createdAt && <Text variant="caption">Published {formatTimestamp(n.createdAt)}</Text>}
      {!!n.message && <Text variant="small" color={c.textMid} numberOfLines={3}>{n.message}</Text>}
      {!!n.hasPdf && <Button small icon="pdf" title="View PDF" label={`View PDF of ${n.title}`} style={{ alignSelf: 'flex-start', marginTop: 5 }} onPress={() => viewPdf(n)} />}
    </Card>
  )
}
