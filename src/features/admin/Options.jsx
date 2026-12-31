import { useState } from 'react'
import { View } from 'react-native'
import { loadOptions } from '../../constants/optionsStore'
import useSessionState from '../../hooks/useSessionState'
import api from '../../services/api'
import { confirmDialog } from '../../utils/confirmDialog'
import { Badge, Button, Card, Divider, Icon, IconButton, Input, Notice, Press, Reorder, Row, Segmented, Select, Skeleton, Text, useColors } from '../../ui'
import { Editor, useDraft, useRecords, useTask } from './kit'

const CATALOGUE = 'CASE_CATALOGUE'
const SEP = '||'

function RenameChoice({ item, busy, onSave, onClose }) {
  const { form: f, patch, dirty } = useDraft({ label: item.label })
  const label = f.label.trim()
  const save = () => { if (label && dirty) onSave(label) }
  return <Editor title="Rename" dirty={dirty} busy={busy} disabled={!label || !dirty} onSave={save} onClose={onClose}><Input label="Wording" required autoFocus maxLength={255} value={f.label} onChange={v => patch({ label: v })} onSubmitEditing={save} /></Editor>
}

function Choices({ info, items, parent, onChanged, onOpen, note }) {
  const c = useColors()
  const [added, setAdded] = useState('')
  const [open, setOpen] = useState(null)
  const [busy, run] = useTask()
  const apply = (work, done) => run('edit', async () => { await work(); await onChanged(); return true }, { done, problem: 'Could not save the change' })
  const add = async () => { if (added.trim() && await apply(() => api.admin.options.create({ listKey: info.key, parent, label: added.trim() }), 'Added')) setAdded('') }
  const rename = async label => { if (await apply(() => api.admin.options.update(open.item.id, info.keyed ? { label } : { label, value: label }), 'Saved')) setOpen(null) }
  const toggle = item => apply(() => api.admin.options.update(item.id, { label: item.label, value: item.value, enabled: !item.enabled }), item.enabled ? 'Hidden from the app' : 'Shown in the app')
  async function remove(item) {
    if (await confirmDialog({ message: `Delete "${item.label}"${info.key === 'CASE_RELIEF' ? ' and every case type under it' : ''}? Cases that already use it keep their saved text. To only stop offering it, use Hide instead.`, confirmLabel: 'Delete', danger: true })) apply(() => api.admin.options.remove(item.id), 'Deleted')
  }
  return (
    <Card>
      <Row><Text variant="small" style={{ flex: 1 }}>{items.length} choice{items.length === 1 ? '' : 's'}</Text>{items.length > 1 && <Button small title="Arrange" onPress={() => setOpen({ kind: 'sort' })} />}</Row>
      {items.length === 0 && <Text variant="small">Nothing here yet.</Text>}
      {items.map(item => {
        const deletable = !item.locked && info.deletable && !(info.key === 'CLIENT_TYPE' && item.value === 'INDIVIDUAL')
        const body = <View style={{ flex: 1, gap: 3 }}><Text variant="strong" color={item.enabled ? c.text : c.muted}>{item.label}</Text>{onOpen && <Text variant="small">{note(item)}</Text>}{!!(item.locked || !item.enabled) && <Row gap={6}>{!!item.locked && <Badge label="Used by the app" />}{!item.enabled && <Badge label="Hidden" color="#D4A017" />}</Row>}</View>
        return (
          <View key={item.id} style={{ gap: 8 }}>
            <Divider />
            <Row gap={2}>
              {onOpen ? <Press style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 44 }} label={`${item.label}, ${note(item)}`} onPress={() => onOpen(item)}>{body}<Icon name="chevron-right" size={20} color={c.muted} /></Press> : body}
              {!!(!item.locked || info.keyed) && <IconButton small icon="edit" label={`Rename ${item.label}`} disabled={!!busy} onPress={() => setOpen({ kind: 'rename', item })} />}
              {!item.locked && <IconButton small icon={item.enabled ? 'eye-off' : 'eye'} label={`${item.enabled ? 'Hide' : 'Show'} ${item.label}`} disabled={!!busy} onPress={() => toggle(item)} />}
              {!!deletable && <IconButton small icon="trash" color={c.critical} label={`Delete ${item.label}`} disabled={!!busy} onPress={() => remove(item)} />}
            </Row>
          </View>
        )
      })}
      {(!info.keyed || info.key === 'CLIENT_TYPE') && (
        <>
          <Divider />
          <Input value={added} onChange={setAdded} maxLength={255} placeholder={info.key === 'CLIENT_TYPE' ? 'Add back a deleted client type' : `Add to ${info.title.toLowerCase()}`} onSubmitEditing={add} />
          <Button kind="gold" icon="plus" title="Add" busy={!!busy} disabled={!added.trim()} onPress={add} />
        </>
      )}
      {open?.kind === 'rename' && <RenameChoice item={open.item} busy={!!busy} onSave={rename} onClose={() => setOpen(null)} />}
      {open?.kind === 'sort' && <Reorder title={`Arrange ${info.title.toLowerCase()}`} items={items.map(i => ({ id: i.id, label: i.label }))} onClose={() => setOpen(null)} onMove={(ids, id) => apply(() => api.admin.options.moveTo(id, ids.indexOf(id)))} />}
    </Card>
  )
}

export default function Options({ refreshKey }) {
  const { rows, loading, error, load } = useRecords(async () => [await api.admin.options.list()], 'Could not load the dropdown choices', [refreshKey])
  const [active, setActive] = useSessionState('admin_options_active', CATALOGUE)
  const [nature, setNature] = useSessionState('admin_options_nature', 'Civil')
  const [relief, setRelief] = useSessionState('admin_options_relief', null)
  const data = rows[0]
  if (!data) return loading ? <Skeleton count={4} /> : <Notice tone="error" action="Try again" onAction={() => load()}>{error}</Notice>
  const { lists, items } = data
  const info = key => lists.find(l => l.key === key) || { key, title: key === 'CASE_RELIEF' ? 'relief' : 'case type', keyed: false, deletable: true }
  const of = (key, parent = '') => items.filter(i => i.listKey === key && (i.parent || '') === parent)
  const reload = async () => { await load(true); loadOptions() }
  const chosen = relief && of('CASE_RELIEF', nature).find(i => i.value === relief)
  const parent = chosen && `${nature}${SEP}${chosen.value}`
  return (
    <>
      <Text variant="small">These are the choices offered in the app's dropdowns. Rename or reorder them, hide one to stop offering it, or delete it. Cases and clients that already use a choice keep their saved text. Changes reach the app the next time a page is opened.</Text>
      <Select label="List" searchable value={active} onChange={v => { setActive(v); setRelief(null) }} options={[{ value: CATALOGUE, label: 'Case catalogue (relief & case type)' }, ...lists.filter(l => l.key !== 'CASE_RELIEF' && l.key !== 'CASE_TYPE').map(l => ({ value: l.key, label: l.title }))]} />
      {active === CATALOGUE ? (
        <>
          <Segmented value={nature} onChange={v => { setNature(v); setRelief(null) }} options={['Civil', 'Criminal']} />
          {chosen ? (
            <>
              <Button small kind="ghost" icon="arrow-left" title={`${nature} reliefs`} style={{ alignSelf: 'flex-start' }} onPress={() => setRelief(null)} />
              <Text variant="title">Case types under {chosen.label}</Text>
              <Choices key={parent} info={info('CASE_TYPE')} items={of('CASE_TYPE', parent)} parent={parent} onChanged={reload} />
            </>
          ) : (
            <>
              <Text variant="title">{nature} — relief / category</Text>
              <Choices key={nature} info={info('CASE_RELIEF')} items={of('CASE_RELIEF', nature)} parent={nature} onChanged={reload} onOpen={i => setRelief(i.value)} note={i => `${of('CASE_TYPE', `${nature}${SEP}${i.value}`).length} case types`} />
            </>
          )}
        </>
      ) : (
        <>
          {!!info(active).keyed && <Notice>{active === 'CLIENT_TYPE' ? 'The app only supports these client types. You can rename or delete them (Individual is the default and stays), and add a deleted one back.' : "The choices of this list are fixed because the app's data depends on them. You can change the wording."}</Notice>}
          <Choices key={active} info={info(active)} items={of(active)} parent="" onChanged={reload} />
        </>
      )}
    </>
  )
}
