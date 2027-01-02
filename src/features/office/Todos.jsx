import { useEffect, useMemo, useState } from 'react'
import { Keyboard, View } from 'react-native'
import { router } from 'expo-router'
import { useApp } from '../../context/AppContext'
import usePersistedState from '../../hooks/usePersistedState'
import useSeeMore from '../../hooks/useSeeMore'
import useSessionState from '../../hooks/useSessionState'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDay, isPastDate } from '../../utils/dateUtils'
import { Badge, Button, Card, Check, Chips, Columns, DateField, Divider, Empty, Icon, IconButton, Input, LinkText, makeStyles, PageHeader, Press, Row, Screen, SearchBar, SeeMore, Select, Sheet, Stat, Stats, Text, Toolbar, useColors, useLayout } from '../../ui'
import { CasePick } from '../misc/RecordPick'

const GENERAL = 'General'
const lower = v => String(v || '').trim().toLowerCase()
const created = t => new Date(t.createdAt).getTime() || 0

const useStyles = makeStyles(c => ({
  panes: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  side: { width: 196 },
  main: { flex: 1, gap: 10 },
  flow: { gap: 12 },
  category: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 34, paddingHorizontal: 9, borderRadius: 9 },
  categoryOn: { backgroundColor: c.gold },
  noRemove: { width: 30 },
}))

function TaskForm({ todo, category, categories, onClose }) {
  const { addTodo, updateTodo, addTaskCategory } = useApp()
  const [form, setForm] = useState({ title: todo?.title || '', description: todo?.description || '', dueDate: todo?.dueDate || '', category: category === GENERAL ? '' : category, caseId: todo?.caseId || null })
  const [start] = useState(() => JSON.stringify(form))
  const [saving, setSaving] = useState(false)
  const set = key => value => setForm(f => ({ ...f, [key]: value }))
  async function save() {
    if (!form.title.trim() || saving) return
    setSaving(true)
    try {
      let chosen = form.category
      if (chosen && !categories.some(c => lower(c) === lower(chosen))) {
        chosen = await addTaskCategory(chosen)
        if (chosen === null) return
      }
      if (!todo) {
        addTodo({ title: form.title, description: form.description, dueDate: form.dueDate, status: 'Pending', category: chosen, caseId: form.caseId, id: Date.now(), createdAt: Date.now() })
        onClose()
        return
      }
      const changes = { title: form.title.trim(), description: form.description, category: chosen, ...(form.dueDate ? { dueDate: form.dueDate } : { dueDate: null, clearDueDate: true }) }
      if (Number(form.caseId || 0) !== Number(todo.caseId || 0)) Object.assign(changes, form.caseId ? { caseId: form.caseId } : { caseId: null, clearCase: true })
      if (await updateTodo(todo.id, changes)) onClose()
    } finally {
      setSaving(false)
    }
  }
  return (
    <Sheet title={todo ? 'Edit Task' : 'New Task'} onClose={onClose} onSave={save} dirty={JSON.stringify(form) !== start} footer={<><Button fill title="Cancel" onPress={onClose} /><Button fill kind="gold" title={todo ? 'Save Changes' : 'Add Task'} busy={saving} disabled={!form.title.trim()} onPress={save} /></>}>
      <Input label="Title" required value={form.title} onChange={set('title')} placeholder="What needs to be done?" autoFocus={!todo} />
      <Input label="Description" multiline value={form.description} onChange={set('description')} placeholder="Add details…" />
      <Select label="Category" allowCustom clearable value={form.category} onChange={set('category')} options={categories} placeholder={GENERAL} hint="Type a new name to add your own category." />
      <DateField label="Due Date" value={form.dueDate} onChange={set('dueDate')} />
      <CasePick label="Linked Case" value={form.caseId} onChange={set('caseId')} />
    </Sheet>
  )
}

function CategorySheet({ list, onPick, onAdd, onRemove, onClose }) {
  const c = useColors()
  const [name, setName] = useState('')
  async function add() { Keyboard.dismiss(); if (name.trim() && await onAdd(name)) onClose() }
  return (
    <Sheet title="Categories" onClose={onClose}>
      <Row style={{ alignItems: 'flex-end' }}><View style={{ flex: 1 }}><Input label="New category" value={name} onChange={setName} maxLength={100} placeholder="Category name" onSubmitEditing={add} returnKeyType="done" /></View><Button kind="gold" title="Add" disabled={!name.trim()} onPress={add} /></Row>
      {list.map(x => (
        <Row key={x.name}>
          <Card onPress={() => { onPick(x.name); onClose() }} style={{ flex: 1, paddingVertical: 12 }} label={`${x.name}, ${x.count}`}><Row><Text variant="strong" style={{ flex: 1 }}>{x.name}</Text><Text variant="strong">{x.count}</Text></Row></Card>
          {x.name !== GENERAL && <IconButton icon="trash" label={`Delete ${x.name} category`} color={c.critical} onPress={() => onRemove(x.name)} />}
        </Row>
      ))}
    </Sheet>
  )
}

export default function Todos() {
  const c = useColors()
  const s = useStyles()
  const { width, columns } = useLayout()
  const aside = width >= 700
  const { todos, updateTodo, deleteTodo, taskCategories, addTaskCategory, deleteTaskCategory, cases } = useApp()
  const [status, setStatus] = usePersistedState('todos_status', 'All')
  const [chosen, setChosen] = usePersistedState('todos_category', 'All')
  const [search, setSearch] = useSessionState('todos_search', '')
  const [sortBy, setSortBy] = usePersistedState('todos_sort', 'date', ['date', 'oldest', 'dueDate'])
  const [form, setForm] = useState(null)
  const [managing, setManaging] = useState(false)
  const categories = useMemo(() => {
    const map = new Map()
    for (const name of [...taskCategories.map(x => x.name), ...todos.map(t => t.category)]) {
      const clean = (name || '').trim()
      if (clean && lower(clean) !== lower(GENERAL) && !map.has(lower(clean))) map.set(lower(clean), clean)
    }
    return [...map.values()].sort((a, b) => a.localeCompare(b))
  }, [taskCategories, todos])
  const categoryOf = t => categories.find(x => lower(x) === lower(t.category)) || GENERAL
  const byId = useMemo(() => new Map(cases.map(x => [x.id, x])), [cases])
  useEffect(() => {
    if (['All', GENERAL].includes(chosen) || (!todos.length && !taskCategories.length)) return
    if (!categories.includes(chosen)) setChosen('All')
  }, [chosen, categories, todos.length, taskCategories.length])
  const q = search.trim().toLowerCase()
  const base = useMemo(() => todos.filter(t => (status === 'All' || t.status === status) && (!q || lower(t.title).includes(q) || lower(t.description).includes(q))), [todos, status, q])
  const list = [GENERAL, ...categories].map(name => ({ name, count: base.filter(t => categoryOf(t) === name).length }))
  const rows = useMemo(() => base.filter(t => chosen === 'All' || categoryOf(t) === chosen)
    .sort((a, b) => (sortBy === 'dueDate' ? (a.dueDate || '').localeCompare(b.dueDate || '') : sortBy === 'oldest' ? created(a) - created(b) : created(b) - created(a))), [base, chosen, sortBy, categories])
  const { visible, remaining, showMore } = useSeeMore(rows, [status, chosen, q, sortBy].join('|'), 20)
  const pending = todos.filter(t => t.status === 'Pending').length
  const done = todos.filter(t => t.status === 'Completed').length
  async function removeCategory(name) {
    if (!(await confirmDialog(`Remove the "${name}" category? Its tasks will move to General — they won't be deleted.`))) return
    const saved = taskCategories.find(x => lower(x.name) === lower(name))
    if (await deleteTaskCategory(name, saved ? saved.id : null)) setChosen('All')
  }
  async function addCategory(raw) {
    const typed = raw.trim().replace(/\s+/g, ' ')
    const known = lower(typed) === lower(GENERAL) ? GENERAL : categories.find(x => lower(x) === lower(typed))
    const name = known || (await addTaskCategory(typed))
    if (name === null) return false
    setChosen(name)
    return true
  }
  return (
    <Screen form>
      <PageHeader title="To-Do List" subtitle="Manage tasks and action items"><Button kind="gold" icon="plus" title="Add Task" onPress={() => setForm({})} /></PageHeader>
      <Stats><Stat label="Total" value={todos.length} /><Stat label="Pending" value={pending} tone={c.pending} /><Stat label="Completed" value={done} tone={c.active} /></Stats>
      <Toolbar>
        <SearchBar value={search} onChange={setSearch} placeholder="Search tasks…" />
        <Row gap={8}>
          <View style={{ flex: 1 }}><Select compact title="Status" value={status} onChange={setStatus} options={['All', 'Pending', 'Completed']} /></View>
          <View style={{ flex: 1 }}><Select compact title="Sort by" value={sortBy} onChange={setSortBy} options={[{ value: 'date', label: 'Newest First' }, { value: 'oldest', label: 'Oldest First' }, { value: 'dueDate', label: 'Due Date' }]} /></View>
        </Row>
      </Toolbar>
      <View style={aside ? s.panes : s.flow}>
        <View style={aside && s.side}>
      <Card style={{ overflow: 'hidden', borderRadius: 13 }}>
        <Row gap={7}>
          <Text variant="subheading" color={c.muted}>Categories</Text>
          <View style={{ flex: 1, alignItems: 'flex-start' }}><Badge label={list.length} /></View>
          <Button small title="+ Add" label="Add or remove categories" onPress={() => setManaging(true)} />
        </Row>
        {aside ? [{ value: 'All', label: 'All Tasks', count: base.length, icon: 'folders' }, ...list.map(x => ({ value: x.name, label: x.name, count: x.count, icon: x.name === GENERAL ? 'pin' : 'tag' }))].map(o => (
          <Row key={o.value} gap={4}>
            <Press style={[s.category, chosen === o.value && s.categoryOn]} scale={0.98} label={`${o.label}, ${o.count}`} state={{ selected: chosen === o.value }} onPress={() => setChosen(o.value)}>
              <Icon name={o.icon} size={16} color={chosen === o.value ? '#0a1628' : c.muted} />
              <Text variant="smallStrong" color={chosen === o.value ? '#0a1628' : c.textMid} numberOfLines={1} style={{ flex: 1 }}>{o.label}</Text>
              <Text variant="caption" color={chosen === o.value ? '#0a1628' : c.muted}>{o.count}</Text>
            </Press>
            {o.value === 'All' || o.value === GENERAL ? <View style={s.noRemove} /> : <IconButton small icon="trash" size={15} color={c.critical} label={`Remove category ${o.label}`} onPress={() => removeCategory(o.value)} />}
          </Row>
        )) : <Chips filter inCard gold value={chosen} onChange={setChosen} options={[{ value: 'All', label: 'All Tasks', count: base.length, icon: 'folders' }, ...list.map(x => ({ value: x.name, label: x.name, count: x.count, icon: x.name === GENERAL ? 'pin' : 'tag' }))]} />}
      </Card>
        </View>
        <View style={aside ? s.main : s.flow}>
      {rows.length === 0 && <Empty icon="check" title={todos.length === 0 ? 'No tasks yet' : 'No matching tasks'} note={todos.length === 0 ? 'Add a task to keep track of your work.' : 'No tasks match your filters.'} action={todos.length === 0 ? 'Add Task' : ''} onAction={() => setForm({})} />}
      <Columns columns={aside ? 1 : columns}>
        {visible.map(t => {
          const complete = t.status === 'Completed'
          const linked = byId.get(t.caseId)
          const overdue = !complete && isPastDate(String(t.dueDate || '').slice(0, 10))
          return (
            <Card key={t.id} style={[{ borderRadius: 13, gap: 7 }, complete && { backgroundColor: c.surface2 }]}>
              <Check checked={complete} label={t.title} onChange={() => updateTodo(t.id, { status: complete ? 'Pending' : 'Completed' })}><Text variant="heading" color={complete ? c.muted : c.text} style={[{ flex: 1, fontSize: 14 }, complete && { textDecorationLine: 'line-through' }]}>{t.title}</Text></Check>
              <View style={{ gap: 7, paddingLeft: 28, marginTop: -5 }}>
                {!!t.description && <LinkText variant="small" text={t.description} />}
                <Row wrap gap={6}><Badge label={t.status} color={complete ? '#0F6E56' : '#B7791F'} />{chosen === 'All' && <Badge label={categoryOf(t)} />}</Row>
                <Row wrap gap={9} style={{ rowGap: 5 }}>
                  {linked && (
                    <Press role="link" scale={0.99} hitSlop={5} label={`Open case ${linked.title}`} onPress={() => router.push(`/cases/${linked.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%', borderWidth: 1, borderColor: c.line, borderRadius: 11, paddingHorizontal: 8, paddingVertical: 2 }}>
                      <Icon name="clip" size={12} color={c.muted} />
                      <Text variant="smallStrong" numberOfLines={1} style={{ fontSize: 12, flexShrink: 1 }}>{linked.title}</Text>
                    </Press>
                  )}
                  {!!t.dueDate && <Row gap={5}><Icon name="calendar" size={12} color={overdue ? c.critical : c.muted} /><Text variant={overdue ? 'smallStrong' : 'caption'} color={overdue ? c.critical : c.muted} style={{ fontSize: 12 }}>{formatDay(t.dueDate)}</Text></Row>}
                </Row>
              </View>
              <View style={{ flexGrow: 1, justifyContent: 'flex-end', gap: 4 }}>
                <Divider />
                <Row gap={6} style={{ marginBottom: -7, justifyContent: 'flex-end' }}>
                  <IconButton small icon="edit" size={16} label={`Edit ${t.title}`} onPress={() => setForm({ todo: t })} />
                  <IconButton small icon="trash" size={16} color={c.critical} label={`Delete ${t.title}`} onPress={() => deleteTodo(t.id)} />
                </Row>
              </View>
            </Card>
          )
        })}
      </Columns>
      <SeeMore remaining={remaining} onPress={showMore} />
        </View>
      </View>
      {form && <TaskForm todo={form.todo} category={form.todo ? categoryOf(form.todo) : ''} categories={categories} onClose={() => setForm(null)} />}
      {managing && <CategorySheet list={list} onPick={setChosen} onAdd={addCategory} onRemove={removeCategory} onClose={() => setManaging(false)} />}
    </Screen>
  )
}
