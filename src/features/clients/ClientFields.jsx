import { View } from 'react-native'
import { CLIENT_LABELS, CLIENT_TYPES } from '../../constants/data'
import { RELATION_TYPES } from '../../utils/clientMatch'
import { Button, Field, IconButton, Input, Row, Segmented, Select } from '../../ui'

export default function ClientFields({ form, setForm, afterNames }) {
  const set = key => value => setForm(f => ({ ...f, [key]: value }))
  const names = form.otherNames || []
  return (
    <>
      <Input label="Full Name" required value={form.name} onChange={set('name')} placeholder="Client's full legal name" autoCapitalize="words" />
      <Field label="Son of / Daughter of / Wife of">
        <Segmented options={RELATION_TYPES.map(([value]) => ({ value, label: value }))} value={form.relationType || 'S/o'} onChange={set('relationType')} />
        <Input value={form.relationName} onChange={set('relationName')} maxLength={255} placeholder="Father's / husband's name (optional)" />
      </Field>
      <Field label="Other names (optional)">
        {names.map((n, i) => (
          <Row key={i}>
            <View style={{ flex: 1 }}><Input value={n} maxLength={255} placeholder="Another name this person is known by" onChange={v => set('otherNames')(names.map((x, j) => (j === i ? v : x)))} /></View>
            <IconButton icon="close" label="Remove this name" onPress={() => set('otherNames')(names.filter((_, j) => j !== i))} />
          </Row>
        ))}
        <Button small icon="plus" title="Add another name" onPress={() => set('otherNames')([...names, ''])} />
      </Field>
      {afterNames}
      <Input label="Email" value={form.email} onChange={set('email')} placeholder="client@email.com" keyboardType="email-address" autoCapitalize="none" />
      <Input label="WhatsApp Phone" value={form.whatsappPhone} onChange={set('whatsappPhone')} placeholder="+91 XXXXX XXXXX" keyboardType="phone-pad" maxLength={16} />
      <Input label="Additional Phone" value={form.additionalPhone} onChange={set('additionalPhone')} placeholder="+91 XXXXX XXXXX" keyboardType="phone-pad" maxLength={16} />
      <Input label="Address" multiline rows={2} value={form.address} onChange={set('address')} placeholder="Full address" />
      <Select label="Client Type" value={form.type || 'INDIVIDUAL'} onChange={set('type')} options={CLIENT_TYPES.map(([value, label]) => ({ value, label }))} />
      <Select label="Label" value={form.customLabel || ''} onChange={set('customLabel')} options={CLIENT_LABELS} placeholder="Select Label" clearable />
    </>
  )
}
