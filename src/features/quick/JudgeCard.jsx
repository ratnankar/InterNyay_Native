import { useState } from 'react'
import { Linking, View } from 'react-native'
import { Image } from 'expo-image'
import { buildingWithFloor, courtDistrictLabel } from '../../constants/courts'
import { Badge, Button, Card, Icon, InfoGrid, makeStyles, Row, Text, useColors } from '../../ui'
import { HearingLink } from '../cases/HearingBits'

const useStyles = makeStyles(() => ({
  photo: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#0a1628', borderWidth: 1, borderColor: '#C9A84C', overflow: 'hidden' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
}))

export function JudgePhoto({ uri, name, size = 42 }) {
  const s = useStyles()
  const [failed, setFailed] = useState(false)
  const shape = { width: size, height: size, borderRadius: size / 2 }
  return <View style={[s.photo, shape]}>{uri && !failed ? <Image source={{ uri }} style={shape} contentFit="cover" accessibilityLabel={name} onError={() => setFailed(true)} /> : <Icon name="scale" size={size * 0.44} color="#C9A84C" />}</View>
}

export default function JudgeCard({ judge: j, tags, note, actions }) {
  const s = useStyles()
  const c = useColors()
  const [all, setAll] = useState(false)
  const stations = String(j.jurisdiction || '').split(',').map(x => x.trim()).filter(Boolean)
  const link = (text, href) => <Text variant="strong" color={c.onhold} accessibilityRole="link" onPress={() => Linking.openURL(href)}>{text}</Text>
  return (
    <Card>
      <Row>
        <JudgePhoto uri={j.vacant ? '' : j.photo} name={j.name} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading">{j.vacant ? 'No judge at present' : j.name}</Text>
          {!!j.designation && <Text variant="small">{j.designation}</Text>}
          {!!j.court && <Text variant="smallStrong">{courtDistrictLabel(j.court, j.district)}</Text>}
        </View>
      </Row>
      {!!(j.vacant || j.mahilaCourt || tags) && <View style={s.chips}>{!!j.vacant && <Badge label="Vacant court" color="#A32D2D" />}{!!j.mahilaCourt && <Badge label="Mahila court" color="#7E57C2" />}{tags}</View>}
      {!!note && (typeof note === 'string' ? <Text variant="small">{note}</Text> : note)}
      <InfoGrid columns={2} rows={[
        { label: 'Court No.', value: j.courtRoomNo }, { label: 'Building', value: j.building ? buildingWithFloor(j.building, j.floor) : '' }, { label: 'Floor', value: j.building ? '' : j.floor }, { label: 'Court Code', value: j.courtCode }, { label: 'VC Meeting ID', value: j.vcMeetingId },
        { label: 'Court Email ID', value: j.courtEmail ? link(j.courtEmail, `mailto:${j.courtEmail}`) : '', wide: true },
        { label: 'Virtual Court Hearing', value: j.virtualCourtLink ? <HearingLink href={j.virtualCourtLink} /> : '', wide: true },
        { label: 'Court Reader', wide: true, value: j.courtReaderName || j.courtReaderPhone ? <View>{!!j.courtReaderName && <Text variant="strong">{j.courtReaderName}</Text>}{!!j.courtReaderPhone && link(j.courtReaderPhone, `tel:${j.courtReaderPhone.replace(/[\s-]/g, '')}`)}</View> : '' },
      ]} />
      {stations.length > 0 && (
        <View style={{ gap: 6 }}>
          <Text variant="small">Jurisdiction ({stations.length})</Text>
          <View style={s.chips}>{(all ? stations : stations.slice(0, 6)).map(x => <Badge key={x} label={x} />)}{stations.length > 6 && <Button small kind="ghost" title={all ? 'Show less' : `+${stations.length - 6} more`} onPress={() => setAll(v => !v)} />}</View>
        </View>
      )}
      {actions}
    </Card>
  )
}
