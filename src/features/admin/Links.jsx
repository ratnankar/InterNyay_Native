import { useState } from 'react'
import { Linking, View } from 'react-native'
import { DEFAULT_LINK_ICON, LINK_ICONS } from '../../constants/linkIcons'
import useQuickLinks from '../../hooks/useQuickLinks'
import api from '../../services/api'
import { confirmDialog } from '../../utils/confirmDialog'
import { Button, Card, Divider, Empty, Icon, Input, Notice, Reorder, Row, Select, Skeleton, Text, Toggle, useColors } from '../../ui'
import { Actions, Editor, useDraft, useRecords, useTask } from './kit'

const source = api.quickLinks.admin

function GroupEditor({ group, onSave, busy, onClose }) {
  const { form: f, patch, dirty } = useDraft({ title: group?.title || '' })
  const title = f.title.trim()
  const save = () => { if (title) onSave(() => (group ? source.updateGroup(group.id, { title }) : source.createGroup({ title }))) }
  return <Editor title={group ? 'Rename group' : 'Add group'} dirty={dirty} busy={busy} disabled={!title} onSave={save} onClose={onClose}><Input label="Group name" required autoFocus maxLength={120} value={f.title} onChange={v => patch({ title: v })} onSubmitEditing={save} /></Editor>
}

function LinkEditor({ group, link, groups, onSave, busy, onClose }) {
  const { form: f, patch, dirty } = useDraft({ groupId: link?.groupId ?? group.id, label: link?.label || '', description: link?.description || '', url: link?.url || '', icon: link?.icon || DEFAULT_LINK_ICON, enabled: link?.enabled ?? true })
  const [errors, setErrors] = useState({})
  const change = p => { patch(p); setErrors({}) }
  function save() {
    const found = { ...(!f.label.trim() ? { label: 'Name is required' } : {}), ...(!/^https?:\/\/\S+$/i.test(f.url.trim()) ? { url: 'Enter a full address starting with http:// or https://' } : {}) }
    setErrors(found)
    if (Object.keys(found).length) return
    const body = { ...f, groupId: Number(f.groupId), label: f.label.trim(), description: f.description.trim(), url: f.url.trim() }
    onSave(() => (link ? source.updateLink(link.id, body) : source.createLink(body)))
  }
  return (
    <Editor title={link ? 'Edit link' : 'Add link'} dirty={dirty} busy={busy} onSave={save} onClose={onClose}>
      <Input label="Name" required maxLength={200} value={f.label} onChange={label => change({ label })} error={errors.label} />
      <Input label="Address (URL)" required maxLength={1000} keyboardType="url" autoCapitalize="none" autoCorrect={false} placeholder="https://" value={f.url} onChange={url => change({ url })} error={errors.url} />
      <Input label="Description" multiline rows={2} maxLength={500} value={f.description} onChange={description => change({ description })} />
      <Select label="Group" value={f.groupId} onChange={groupId => change({ groupId })} options={groups.map(g => ({ value: g.id, label: g.title }))} />
      <Select label="Icon" value={f.icon} onChange={icon => change({ icon })} options={LINK_ICONS.map(i => ({ ...i, icon: i.value }))} />
      <Toggle label="Show this link in Quick Access" checked={f.enabled} onChange={enabled => change({ enabled })} />
    </Editor>
  )
}

export default function Links({ refreshKey }) {
  const c = useColors()
  const data = useRecords(async () => (await source.directory())?.groups || [], 'Could not load important links', [refreshKey])
  const [open, setOpen] = useState(null)
  const [busy, run] = useTask()
  const groups = data.rows
  async function save(work, options = { done: 'Saved', problem: 'Save failed' }, key = 'save') {
    const res = await run(key, work, options)
    if (!res) { data.load(true); return false }
    const next = res.groups || []
    data.setRows(next)
    useQuickLinks.publish({ groups: next.map(g => ({ ...g, links: g.links.filter(l => l.enabled) })).filter(g => g.links.length) })
    return true
  }
  const submit = async work => { if (await save(work)) setOpen(null) }
  const order = { problem: 'Could not reorder' }
  async function removeGroup(g) { const n = g.links.length; if (await confirmDialog(n ? `Delete "${g.title}" and its ${n} link${n === 1 ? '' : 's'}?` : `Delete "${g.title}"?`)) save(() => source.removeGroup(g.id), { done: 'Deleted', problem: 'Delete failed' }) }
  async function removeLink(l) { if (await confirmDialog(`Delete "${l.label}"?`)) save(() => source.removeLink(l.id), { done: 'Deleted', problem: 'Delete failed' }) }
  const toggle = l => save(() => source.updateLink(l.id, { groupId: l.groupId, label: l.label, description: l.description || '', url: l.url, icon: l.icon, enabled: !l.enabled }), { problem: 'Could not update the link' }, `t${l.id}`)
  if (data.loading && !groups.length) return <Skeleton count={3} height={160} />
  if (data.error && !groups.length) return <Notice tone="error" action="Retry" onAction={() => data.load()}>{data.error}</Notice>
  return (
    <>
      <Row gap={8}><Button fill kind="gold" icon="plus" title="Add group" onPress={() => setOpen({ kind: 'group' })} />{groups.length > 1 && <Button fill title="Arrange groups" onPress={() => setOpen({ kind: 'sort' })} />}</Row>
      {groups.length === 0 && <Empty icon="clip" title="No groups added yet" />}
      {groups.map(g => (
        <Card key={g.id}>
          <Text variant="title">{g.title}</Text>
          <Row wrap gap={8}>
            <Button small kind="gold" icon="plus" title="Add link" onPress={() => setOpen({ kind: 'link', group: g })} />
            {g.links.length > 1 && <Button small title="Arrange" onPress={() => setOpen({ kind: 'sort', group: g })} />}
            <Button small title="Rename" onPress={() => setOpen({ kind: 'group', group: g })} />
            <Button small kind="danger" title="Delete" disabled={!!busy} onPress={() => removeGroup(g)} />
          </Row>
          {g.links.length === 0 && <Text variant="small">No links in this group</Text>}
          {g.links.map(l => (
            <View key={l.id} style={{ gap: 8 }}>
              <Divider />
              <Row style={{ alignItems: 'flex-start' }}><Icon name={l.icon} color={c.goldText} /><View style={{ flex: 1 }}><Text variant="strong">{l.label}</Text>{!!l.description && <Text variant="small">{l.description}</Text>}<Text variant="small" color={c.onhold} accessibilityRole="link" onPress={() => Linking.openURL(l.url)}>{l.url}</Text></View></Row>
              <Toggle label={l.enabled ? 'Shown in Quick Access' : 'Hidden'} checked={l.enabled} disabled={!!busy} onChange={() => toggle(l)} />
              <Actions busy={busy} onEdit={() => setOpen({ kind: 'link', group: g, link: l })} onDelete={() => removeLink(l)} />
            </View>
          ))}
        </Card>
      ))}
      {open?.kind === 'group' && <GroupEditor group={open.group} busy={!!busy} onSave={submit} onClose={() => setOpen(null)} />}
      {open?.kind === 'link' && <LinkEditor {...open} groups={groups} busy={!!busy} onSave={submit} onClose={() => setOpen(null)} />}
      {open?.kind === 'sort' && <Reorder title={open.group ? `Arrange ${open.group.title}` : 'Arrange groups'} items={(open.group ? open.group.links : groups).map(x => ({ id: x.id, label: x.label || x.title }))} onClose={() => setOpen(null)} onMove={ids => save(() => (open.group ? source.reorderLinks(open.group.id, ids) : source.reorderGroups(ids)), order)} />}
    </>
  )
}
