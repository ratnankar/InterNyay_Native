import { useCallback, useEffect, useRef, useState } from 'react'
import { Linking, Pressable, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { isDisposed, statusText } from '../../components/misc/miscUtils'
import { caseCourtLabel, useCourts } from '../../constants/courts'
import { clientTypeLabel, STATUS_COLORS, isClosedCase } from '../../constants/data'
import { useApp } from '../../context/AppContext'
import useSeeMore from '../../hooks/useSeeMore'
import { toDataUrl } from '../../platform/photo'
import api from '../../services/api'
import { Avatar } from '../../shell/Drawer'
import { DetailBar } from '../../shell/TopBar'
import { caseClientSubType, caseHasClient } from '../../utils/caseClients'
import { cleanOtherNames, relationText } from '../../utils/clientMatch'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDisplayDate } from '../../utils/dateUtils'
import { isEvidenceDocument } from '../../utils/documentUtils'
import { onLiveRefresh } from '../../utils/liveRefresh'
import { telLink } from '../../utils/jurisdiction'
import { Badge, Button, ButtonRow, Card, Columns, Empty, InfoGrid, Row, Screen, Section, SeeMore, Sheet, Skeleton, Text, useColors } from '../../ui'
import { ZoomImage } from '../../ui/FileViewer'
import { plural } from '../../utils/text'
import DocRow from '../documents/DocRow'
import useFilePicker from '../documents/useFilePicker'
import ClientFields from './ClientFields'

function EditSheet({ client: x, onClose }) {
  const { handleUpdateClient } = useApp()
  const [form, setForm] = useState(() => ({
    name: x.name || '', email: x.email || '', whatsappPhone: x.whatsappPhone || x.phone || '', additionalPhone: x.additionalPhone || '', address: x.address || '',
    relationType: x.relationType || 'S/o', relationName: x.relationName || '', otherNames: [...(x.otherNames || [])], type: x.type || 'INDIVIDUAL', customLabel: x.customLabel === 'Blacklisted' ? '' : x.customLabel || '',
  }))
  const baseline = useRef(JSON.stringify(form))
  function save() {
    handleUpdateClient(x.id, {
      ...form, relationType: form.relationName?.trim() ? form.relationType || 'S/o' : '', relationName: (form.relationName || '').trim(), otherNames: cleanOtherNames(form.otherNames, form.name),
    })
    onClose()
  }
  return (
    <Sheet title="Edit Client" tall onClose={onClose} onSave={save} dirty={JSON.stringify(form) !== baseline.current} footer={<><Button fill title="Cancel" onPress={onClose} /><Button fill kind="gold" title="Save Changes" onPress={save} /></>}>
      <ClientFields form={form} setForm={setForm} />
    </Sheet>
  )
}

function MiscApps({ clientId }) {
  const [items, setItems] = useState([])
  const load = useCallback(() => { api.miscApplications.forClient(clientId).then(r => setItems(r || [])).catch(() => {}) }, [clientId])
  useEffect(() => { load(); return onLiveRefresh(load) }, [load])
  if (!items.length) return null
  return (
    <Section icon="folders" title="Misc. Applications" summary={plural(items.length, 'application')}>
      {items.map(a => (
        <Card key={a.id} onPress={() => router.navigate({ pathname: '/misc-applications', params: { openId: a.id } })} label={a.applicationType}>
          <Text variant="strong">{a.applicationType}</Text>
          <Text variant="small">{[a.caseTitle, a.caseNo && `Case No: ${a.caseNo}`, a.court].filter(Boolean).join(' • ')}</Text>
          <Row wrap gap={6}><Badge label={statusText(a)} /><Text variant="small">{isDisposed(a) ? `Disposed date: ${a.disposedOn ? formatDisplayDate(a.disposedOn) : 'Not recorded'}` : `Next Hearing: ${a.hearingDate ? formatDisplayDate(a.hearingDate) : '—'}`}</Text></Row>
        </Card>
      ))}
    </Section>
  )
}

export default function ClientScreen() {
  useCourts()
  const c = useColors()
  const { clientId } = useLocalSearchParams()
  const {
    clients, cases, dataLoaded, handleUpdateClient, handleDeleteClient, openEditCase, openAddCaseForClient, setTransactionCaseId, isAssociate,
    setUploadDocClientId, handleDeleteClientDocument, setShowUploadEvidence, setEvidenceCategory, setEvidenceTargetId, clientEditRequest, setClientEditRequest,
  } = useApp()
  const x = clients.find(i => String(i.id) === String(clientId))
  const [editing, setEditing] = useState(false)
  const [photoOpen, setPhotoOpen] = useState(false)
  const linked = x ? cases.filter(i => caseHasClient(i, x.id)) : []
  const { visible, remaining, showMore } = useSeeMore(linked, String(clientId), 10)
  const photo = useFilePicker({ title: 'Client photo', square: true, filesToo: false, onPick: async ([file]) => handleUpdateClient(x.id, { profilePicture: await toDataUrl(file) }) })
  useEffect(() => {
    if (x && clientEditRequest != null && String(clientEditRequest) === String(x.id)) { setEditing(true); setClientEditRequest(null) }
  }, [x, clientEditRequest])

  if (!x) {
    return (
      <View style={{ flex: 1 }}>
        <DetailBar title="Client" />
        <Screen clearance={28}>{dataLoaded ? <Empty icon="user" title="Client not found" action="All clients" onAction={() => router.replace('/clients')} /> : <Skeleton kind="client" count={2} />}</Screen>
      </View>
    )
  }
  const docs = (x.documents || []).filter(d => !isEvidenceDocument(d))
  const evidence = (x.documents || []).filter(isEvidenceDocument)
  const phone = x.whatsappPhone || x.phone
  const row = d => <DocRow key={d.id} doc={d} flat compact onDelete={() => handleDeleteClientDocument(x.id, d.id)} />
  async function remove() {
    if (await confirmDialog(`Delete "${x.name}"?${linked.length ? ` This client has ${plural(linked.length, 'linked case')}.` : ''} This cannot be undone.`)) handleDeleteClient(x.id)
  }
  const link = (value, href) => (value ? <Text variant="strong" color={c.onhold} onPress={() => Linking.openURL(href)} accessibilityRole="link">{value}</Text> : '')
  return (
    <View style={{ flex: 1 }}>
      <DetailBar title={x.name} subtitle={clientTypeLabel(x.type)} />
      <Screen clearance={28}>
        <Card>
          <Row gap={14}>
            <Pressable onPress={() => (x.profilePicture ? setPhotoOpen(true) : photo.open())} accessibilityRole="button" accessibilityLabel={x.profilePicture ? 'View photo' : 'Add a photo'}><Avatar picture={x.profilePicture} size={48} /></Pressable>
            <View style={{ flex: 1, gap: 7 }}><Text variant="title">{x.name}</Text><Row wrap gap={6}><Badge label={clientTypeLabel(x.type)} color="#185FA5" />{!!x.customLabel && <Badge label={x.customLabel} color="#8a6b1c" />}</Row></View>
          </Row>
          <InfoGrid rows={[
            { label: 'Son of / Daughter of', value: relationText(x) }, { label: 'Other names', value: (x.otherNames || []).join(', ') },
            { label: 'WhatsApp Phone', value: link(phone, telLink(phone)) }, { label: 'Additional Phone', value: link(x.additionalPhone, telLink(x.additionalPhone)) },
            { label: 'Email', value: link(x.email, `mailto:${x.email}`), wide: true }, { label: 'Address', value: x.address, wide: true },
          ]} />
          <ButtonRow>
            <Button small grow icon="edit" title="Edit" onPress={() => setEditing(true)} />
            <Button small grow icon="camera-photo" title={x.profilePicture ? 'Change photo' : 'Add photo'} onPress={photo.open} />
            {!!x.profilePicture && <Button small grow title="Remove photo" onPress={() => handleUpdateClient(x.id, { profilePicture: '' })} />}
            <Button small grow kind="danger" icon="trash" title="Delete" onPress={remove} />
          </ButtonRow>
        </Card>
        <Row><Text variant="title" style={{ flex: 1 }}>Cases ({linked.length})</Text><Button small kind="gold" icon="plus" title="Add Case" onPress={() => openAddCaseForClient(x)} /></Row>
        {linked.length === 0 && <Text color={c.muted}>No cases linked to this client yet.</Text>}
        <Columns>
          {visible.map(i => (
            <Card nested key={i.id} onPress={() => router.push(`/cases/${i.id}`)}>
              <Text variant="subheading" accessibilityRole="button" onPress={() => router.push(`/cases/${i.id}`)}>{i.title}</Text>
              <Text variant="small">{i.caseNo ? `Case No: ${i.caseNo} • ` : ''}{caseCourtLabel(i)}</Text>
              <Row wrap gap={6}><Badge label={i.status} color={STATUS_COLORS[i.status]} />{!!caseClientSubType(i, x.id) && <Badge label={caseClientSubType(i, x.id)} />}<Text variant="small">{isClosedCase(i) ? `${i.status} date: ${i.decisionDate ? formatDisplayDate(i.decisionDate) : 'Not recorded'}` : `Next Hearing: ${i.nextHearing ? formatDisplayDate(i.nextHearing) : '—'}`}</Text></Row>
              <Row gap={8} style={{ flexGrow: 1, alignItems: 'flex-end' }}><Button small fill icon="edit" title="Edit" onPress={() => openEditCase(i)} />{!isAssociate && <Button small fill icon="money" title="Transactions" onPress={() => setTransactionCaseId(i.id)} />}</Row>
            </Card>
          ))}
        </Columns>
        <SeeMore remaining={remaining} onPress={showMore} />
        <MiscApps clientId={x.id} />
        <Section icon="file" title="Documents" summary={plural(docs.length, 'file')}>
          {docs.length === 0 && <Text color={c.muted}>No general documents uploaded for this client yet.</Text>}
          {docs.map(row)}
          <Button small icon="plus" title="Upload Document" onPress={() => setUploadDocClientId(x.id)} />
        </Section>
        <Section icon="film" title="Evidence" summary={plural(evidence.length, 'item')}>
          {evidence.length === 0 && <Text color={c.muted}>No evidence uploaded for this client yet.</Text>}
          {evidence.map(row)}
          <Button small icon="plus" title="Upload Evidence" onPress={() => { setEvidenceCategory('Client'); setEvidenceTargetId(x.id); setShowUploadEvidence(true) }} />
        </Section>
      </Screen>
      {editing && <EditSheet client={x} onClose={() => setEditing(false)} />}
      {photoOpen && <Sheet title={x.name} tall scroll={false} onClose={() => setPhotoOpen(false)}><View style={{ flex: 1, overflow: 'hidden' }}><ZoomImage uri={x.profilePicture} label={x.name} /></View></Sheet>}
      {photo.sheet}
    </View>
  )
}
