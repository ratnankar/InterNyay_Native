import { useState } from 'react'
import { Linking, Share, View } from 'react-native'
import { useApp } from '../../context/AppContext'
import { copyText } from '../../utils/clipboard'
import { loadShareChoices, saveShareChoices, shareMessage } from '../../utils/shareText'
import { Button, ButtonRow, Card, Check, IconButton, Sheet, Text } from '../../ui'

function ShareSheet({ title, fields, onClose }) {
  const { addToast } = useApp()
  const [choices, setChoices] = useState(loadShareChoices)
  const picked = fields.filter(f => choices[f.label] ?? !f.off)
  const text = shareMessage(picked)
  const toggle = f => {
    const next = { ...choices, [f.label]: !(choices[f.label] ?? !f.off) }
    setChoices(next)
    saveShareChoices(next)
  }
  const open = url => Linking.openURL(url).catch(() => addToast('Could not open that app', 'error'))
  const encoded = value => encodeURIComponent(value)
  return (
    <Sheet title="Share details" onClose={onClose}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {fields.map(f => <View key={f.label} style={{ width: '50%' }}><Check label={f.label} checked={choices[f.label] ?? !f.off} onChange={() => toggle(f)} /></View>)}
      </View>
      <Card><Text selectable>{text || 'Tick at least one detail to share.'}</Text></Card>
      <ButtonRow>
        <Button fill kind="gold" icon="chat" title="WhatsApp" disabled={!text} onPress={() => open(`https://api.whatsapp.com/send?text=${encoded(shareMessage(picked, { bold: true }))}`)} />
        <Button fill icon="mail" title="Email" disabled={!text} onPress={() => open(`mailto:?subject=${encoded(title || 'Case details')}&body=${encoded(text)}`)} />
      </ButtonRow>
      <ButtonRow>
        <Button fill icon="share" title="More apps" disabled={!text} onPress={() => Share.share({ title, message: text }).catch(() => {})} />
        <Button fill icon="copy" title="Copy" disabled={!text} onPress={async () => addToast((await copyText(text)) ? 'Details copied' : 'Could not copy the details')} />
      </ButtonRow>
    </Sheet>
  )
}

export default function ShareButton({ title, getFields }) {
  const [fields, setFields] = useState(null)
  return (
    <>
      <IconButton small icon="share" label="Share" onPress={() => setFields(getFields())} />
      {fields && <ShareSheet title={title} fields={fields} onClose={() => setFields(null)} />}
    </>
  )
}
