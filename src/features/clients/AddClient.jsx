import { useMemo, useRef, useState } from 'react'
import { View } from 'react-native'
import { useApp } from '../../context/AppContext'
import { toDataUrl } from '../../platform/photo'
import { Avatar } from '../../shell/Drawer'
import { caseClientIds } from '../../utils/caseClients'
import { findClientMatches, relationText } from '../../utils/clientMatch'
import { Badge, Button, Card, Row, Sheet, Text } from '../../ui'
import useFilePicker from '../documents/useFilePicker'
import ClientFields from './ClientFields'

function Form() {
  const { showAddClient: mode, setShowAddClient, newClientForm: form, setNewClientForm: setForm, handleAddClient, markTarget, clients, caseClients, cases, attachExistingClient } = useApp()
  const baseline = useRef(JSON.stringify(form))
  const [saving, setSaving] = useState(false)
  const marking = mode === 'markNonClient'
  const canAttach = marking || mode === 'fromCase'
  const matches = useMemo(() => findClientMatches(clients, form), [clients, form])
  const exact = matches.some(m => m.exact)
  const onCase = useMemo(() => {
    if (marking && markTarget?.caseId != null) {
      const c = cases.find(x => x.id === markTarget.caseId)
      return new Set(c ? caseClientIds(c) : [])
    }
    return canAttach ? new Set(caseClients.map(c => Number(c.id))) : new Set()
  }, [marking, canAttach, caseClients, cases, markTarget])
  const photo = useFilePicker({ title: 'Client photo', square: true, filesToo: false, onPick: async ([file]) => { const profilePicture = await toDataUrl(file); setForm(f => ({ ...f, profilePicture })) } })
  const close = () => setShowAddClient(false)
  async function save() { setSaving(true); try { await handleAddClient(mode === 'fromCase') } finally { setSaving(false) } }
  return (
    <Sheet title={marking ? 'Mark as Client' : 'Register New Client'} tall onClose={close} onSave={save} dirty={JSON.stringify(form) !== baseline.current}
      footer={<><Button fill title="Cancel" onPress={close} /><Button fill kind="gold" title="Register Client" busy={saving} disabled={exact} onPress={save} /></>}>
      {marking && <Text>The details given for {markTarget?.nonClient?.name || 'this person'} are filled in below. Registering saves them in your clients and puts them on the case as a client.</Text>}
      <Row gap={14}>
        <Avatar picture={form.profilePicture} size={48} />
        <View style={{ flex: 1, gap: 6 }}>
          <Text variant="label">Photo (optional)</Text>
          <Row gap={8}><Button small title={form.profilePicture ? 'Change' : 'Add photo'} onPress={photo.open} />{!!form.profilePicture && <Button small kind="danger" title="Remove" onPress={() => setForm(f => ({ ...f, profilePicture: '' }))} />}</Row>
        </View>
      </Row>
      <ClientFields form={form} setForm={setForm} afterNames={matches.length > 0 && (
        <Card>
          <Text variant="heading">{exact ? 'This client is already added' : 'Similar clients already in your list'}</Text>
          {matches.map(({ client: x, exact: same }) => (
            <Row key={x.id}>
              <View style={{ flex: 1, gap: 2 }}><Row wrap gap={6}><Text variant="strong">{x.name}</Text>{same && <Badge label="Same client" color="#8a6b1c" />}</Row><Text variant="small">{[relationText(x), x.whatsappPhone, x.email].filter(Boolean).join(' · ') || 'No other details'}</Text></View>
              {!!canAttach && <Button small title={onCase.has(Number(x.id)) ? 'On this case' : 'Use'} disabled={onCase.has(Number(x.id))} onPress={() => attachExistingClient(x)} />}
            </Row>
          ))}
        </Card>
      )} />
      {photo.sheet}
    </Sheet>
  )
}

export default function AddClient() {
  const { showAddClient } = useApp()
  return showAddClient ? <Form key={String(showAddClient)} /> : null
}
