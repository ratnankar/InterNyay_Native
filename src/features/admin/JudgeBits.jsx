import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { nameSearchMatches } from '../../utils/judgeMatch'
import { toPortrait } from '../../platform/photo'
import { Button, Card, Field, Icon, IconButton, Row, SearchBar, Sheet, Text, useColors } from '../../ui'
import useFilePicker from '../documents/useFilePicker'
import { JudgePhoto } from '../quick/JudgeCard'

export function PhotoField({ value, name, onChange, hint }) {
  const picker = useFilePicker({ title: 'Judge photo', portrait: true, filesToo: false, onPick: async ([f]) => onChange(await toPortrait(f)) })
  return (
    <Field label="Photo" hint={hint}>
      <Row><JudgePhoto key={value} uri={value} name={name || 'Judge'} size={72} /><View style={{ flex: 1, gap: 8 }}><Button small icon="camera-photo" title={value ? 'Change photo' : 'Add photo'} onPress={picker.open} />{!!value && <Button small title="Remove photo" onPress={() => onChange('')} />}</View></Row>
      {picker.sheet}
    </Field>
  )
}

export function ProfilePick({ judges, value, onChange, exclude }) {
  const c = useColors()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const shown = useMemo(() => judges.filter(j => j.id !== exclude && (!q || j.name.toLowerCase().includes(q) || nameSearchMatches(query, j.name))).sort((a, b) => Number(b.id) - Number(a.id)), [judges, q, exclude])
  const body = j => <><JudgePhoto uri={j.photo} name={j.name} size={46} /><View style={{ flex: 1 }}><Text variant="strong">{j.name}</Text>{j.courtCount === 0 ? <Text variant="small">Not holding a court</Text> : (j.courts || []).map(x => <Text key={x} variant="small">{x}</Text>)}</View></>
  return (
    <Field label="Judge" required>
      {value ? <Card style={{ paddingVertical: 11 }}><Row>{body(value)}<IconButton small icon="close" label={`Remove ${value.name}`} onPress={() => onChange(null)} /></Row></Card> : <Button icon="search" title="Choose a judge" onPress={() => { setQuery(''); setOpen(true) }} />}
      {open && (
        <Sheet title="Choose a judge" tall onClose={() => setOpen(false)}>
          <SearchBar autoFocus value={query} onChange={setQuery} placeholder="Type the judge's name…" />
          {shown.length === 0 && <Text>No judge found. Add the judge in the Judges section first, or add a new judge here.</Text>}
          {shown.slice(0, 40).map(j => <Card key={j.id} label={j.name} style={{ paddingVertical: 11 }} onPress={() => { onChange(j); setOpen(false) }}><Row>{body(j)}<Icon name="chevron-right" color={c.muted} /></Row></Card>)}
          {shown.length > 40 && <Text variant="small">Showing 40 of {shown.length}. Type more to narrow down.</Text>}
        </Sheet>
      )}
    </Field>
  )
}
