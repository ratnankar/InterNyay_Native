import { View } from 'react-native'
import { docIcon } from '../../components/misc/miscUtils'
import { useApp } from '../../context/AppContext'
import { formatDay } from '../../utils/dateUtils'
import { Button, ButtonRow, Icon, IconButton, Row, Section, Text, useColors } from '../../ui'
import useFilePicker from '../documents/useFilePicker'

function PlainDocRow({ doc, onDelete, disabled }) {
  const c = useColors()
  const { handleViewDocument, handleDownloadDocument } = useApp()
  return (
    <View style={{ gap: 9 }}>
      <Row><Icon name={docIcon(doc.fileName || doc.name)} size={24} color={c.goldText} /><View style={{ flex: 1 }}><Text variant="strong">{doc.name}</Text><Text variant="small">{[doc.size, `Uploaded ${formatDay(doc.date) || 'Unknown date'}`].filter(Boolean).join(' • ')}</Text></View></Row>
      <ButtonRow>
        <Button fill small icon="eye" title="Open" onPress={() => handleViewDocument(doc)} />
        <Button fill small icon="download" title="Download" onPress={() => handleDownloadDocument(doc)} />
        <Button fill small kind="danger" icon="trash" title="Delete" disabled={disabled} onPress={() => onDelete(doc)} />
      </ButtonRow>
    </View>
  )
}

function UploadButton({ title, busy, multiple, onPick }) {
  const picker = useFilePicker({ multiple, onPick })
  return <><Button small icon="upload" title={title} busy={busy} onPress={picker.open} />{picker.sheet}</>
}

export function FileField({ label, files, onChange, multiple, hint = 'You can upload it later.' }) {
  const picker = useFilePicker({ multiple, onPick: list => onChange(multiple ? [...files, ...list] : list.slice(0, 1)) })
  return (
    <View style={{ gap: 8 }}>
      <Text variant="label">{label}</Text>
      {files.map((f, i) => <Row key={`${f.uri}-${i}`}><Icon name={docIcon(f.name)} /><Text style={{ flex: 1 }} numberOfLines={2}>{f.name}</Text><IconButton small icon="close" label={`Remove ${f.name}`} onPress={() => onChange(files.filter((_, n) => n !== i))} /></Row>)}
      <Button small icon="folder" title={files.length ? (multiple ? 'Add more' : 'Change file') : 'Choose file'} onPress={picker.open} />
      {!files.length && <Text variant="small">{hint}</Text>}
      {picker.sheet}
    </View>
  )
}

export default function FileSection({ title, icon = 'file', docs, empty, upload, busy, multiple, onPick, onDelete, disabled }) {
  return (
    <Section icon={icon} title={title} summary={docs.length ? `${docs.length} file${docs.length === 1 ? '' : 's'}` : 'None uploaded'}>
      {docs.length === 0 && <Text variant="small">{empty}</Text>}
      {docs.map(d => <PlainDocRow key={d.id} doc={d} disabled={disabled} onDelete={onDelete} />)}
      <UploadButton title={upload} busy={busy} multiple={multiple} onPick={onPick} />
    </Section>
  )
}
