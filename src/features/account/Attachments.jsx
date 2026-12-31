import { useState } from 'react'
import { View } from 'react-native'
import { attachmentKind, CONTACT_ATTACH_EXT, CONTACT_ATTACH_MAX, CONTACT_ATTACH_MAX_BYTES, formatFileSize } from '../../constants/contact'
import { useApp } from '../../context/AppContext'
import { getErrorMessage } from '../../utils/errorMessages'
import { Button, Icon, IconButton, Row, Text } from '../../ui'
import useFilePicker from '../documents/useFilePicker'

const ICONS = { image: 'image', video: 'film', pdf: 'pdf' }

export function AttachmentPicker({ files, onChange, disabled }) {
  const { addToast } = useApp()
  const picker = useFilePicker({ multiple: true, types: ['image/*', 'video/*', 'application/pdf'], onPick: add })
  function add(picked) {
    const next = [...files]
    const problems = []
    for (const f of picked) {
      if (!CONTACT_ATTACH_EXT.includes(f.name.split('.').pop().toLowerCase())) problems.push(`"${f.name}" is not a photo, video or PDF`)
      else if (f.size > CONTACT_ATTACH_MAX_BYTES) problems.push(`"${f.name}" is larger than ${formatFileSize(CONTACT_ATTACH_MAX_BYTES)}`)
      else if (f.size === 0) problems.push(`"${f.name}" is empty`)
      else if (next.some(x => x.name === f.name && x.size === f.size)) continue
      else if (next.length >= CONTACT_ATTACH_MAX) { problems.push(`You can attach up to ${CONTACT_ATTACH_MAX} files`); break } else next.push(f)
    }
    if (next.length !== files.length) onChange(next)
    if (problems.length) addToast(problems[0], 'error')
  }
  return (
    <View style={{ gap: 8 }}>
      <Button small icon="image" title="Attach photos, videos or PDF" disabled={disabled || files.length >= CONTACT_ATTACH_MAX} onPress={picker.open} />
      <Text variant="small">Up to {CONTACT_ATTACH_MAX} files, {formatFileSize(CONTACT_ATTACH_MAX_BYTES)} each (optional)</Text>
      {files.map((f, i) => <Row key={`${f.name}-${f.size}-${i}`}><Icon name={ICONS[attachmentKind(f.name, f.type)]} /><View style={{ flex: 1 }}><Text numberOfLines={1}>{f.name}</Text><Text variant="small">{formatFileSize(f.size)}</Text></View><IconButton small icon="close" label={`Remove ${f.name}`} disabled={disabled} onPress={() => onChange(files.filter((_, j) => j !== i))} /></Row>)}
      {picker.sheet}
    </View>
  )
}

export default function Attachments({ attachments, load }) {
  const { addToast, setDocPreview } = useApp()
  const [busy, setBusy] = useState(null)
  if (!attachments?.length) return null
  async function open(a) {
    setBusy(a.id)
    try { setDocPreview({ url: await load(a.id), title: a.fileName, fileName: a.fileName }) } catch (e) { addToast(getErrorMessage(e, 'Could not open the file'), 'error') } finally { setBusy(null) }
  }
  return <View style={{ gap: 7 }}>{attachments.map(a => <Button key={a.id} small icon={ICONS[attachmentKind(a.fileName, a.mimeType || '')]} title={`${a.fileName} (${formatFileSize(a.sizeBytes)})`} busy={busy === a.id} onPress={() => open(a)} style={{ alignSelf: 'flex-start' }} />)}</View>
}
