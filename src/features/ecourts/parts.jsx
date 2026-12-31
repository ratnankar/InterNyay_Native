import { useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import useSeeMore from '../../hooks/useSeeMore'
import { Button, Card, InfoGrid, Notice, Row, SeeMore, Select, Sheet, Text, useColors } from '../../ui'
import { CaptchaField } from '../cases/CnrLookup'

export function Working({ children }) {
  const c = useColors()
  return <Row gap={9}><ActivityIndicator color={c.gold} /><Text color={c.muted} style={{ flex: 1 }}>{children}</Text></Row>
}

const when = at => new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export function SavedNote({ item, working, captcha }) {
  if (!item?.stale) return null
  const saved = `Showing the copy saved on ${when(item.savedAt)}.`
  if (working && !captcha) return <Working>{saved} Refreshing…</Working>
  return <Notice tone="warn">{`${saved} ${captcha ? 'Type the CAPTCHA to refresh it.' : 'It has not been refreshed, search again for the latest.'}`}</Notice>
}

export function CaptchaSheet({ image, note, message, busy, onSubmit, onRefresh, onCancel }) {
  const [text, setText] = useState('')
  useEffect(() => { setText('') }, [image])
  const submit = () => { if (!busy && text.trim()) onSubmit(text.trim()) }
  return (
    <Sheet title="Type the CAPTCHA" onClose={onCancel} footer={<><Button fill title="Cancel" disabled={busy} onPress={onCancel} /><Button fill kind="gold" title="Submit" busy={busy} disabled={!text.trim()} onPress={submit} /></>}>
      {!!note && <Text>{note}</Text>}
      <CaptchaField image={image} value={text} onChange={setText} onRefresh={onRefresh} onSubmit={submit} problem={message} busy={busy} />
    </Sheet>
  )
}

export function Choice({ label, value, onChange, list, placeholder, disabled }) {
  const options = list.rows.map(o => ({ value: o.value, label: o.text }))
  return <Select label={label} side={list.fetching ? (list.rows.length ? 'refreshing…' : 'loading…') : ''} value={value} onChange={onChange} options={options} disabled={disabled} searchable placeholder={list.loading ? 'Loading…' : placeholder} />
}

const SERIAL = /^(sr|s|serial)\.?\s*(no|number)?\.?$/i

export function ResultRows({ section, onViewCase, resetKey }) {
  const { visible, remaining, showMore } = useSeeMore(section.rows, resetKey, 25)
  const serial = section.headers.findIndex(h => SERIAL.test(String(h).trim()))
  return (
    <View style={{ gap: 10 }}>
      {!!section.title && <Text variant="heading">{section.title}</Text>}
      {visible.map((r, i) => (
        <Card key={i} style={{ gap: 9 }}>
          <Row>
            <Text variant="smallStrong" style={{ flex: 1 }}>{serial >= 0 && r.cells[serial] ? `No. ${r.cells[serial]}` : `No. ${i + 1}`}</Text>
            {!!r.cnr && <Button small kind="gold" title="View case" onPress={() => onViewCase(r.cnr)} />}
          </Row>
          <InfoGrid rows={r.cells.map((value, n) => ({ label: section.headers[n] || '', value: value || '—', wide: String(value || '').length > 22 })).filter((_, n) => n !== serial)} />
        </Card>
      ))}
      <SeeMore remaining={remaining} onPress={showMore} />
    </View>
  )
}
