import { useEffect, useMemo, useState } from 'react'
import { Keyboard, View } from 'react-native'
import { router } from 'expo-router'
import { useApp } from '../../context/AppContext'
import usePersistedState from '../../hooks/usePersistedState'
import useSeeMore from '../../hooks/useSeeMore'
import useSessionState from '../../hooks/useSessionState'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDay, isPastDate } from '../../utils/dateUtils'
import { Badge, Button, Card, Check, Chips, Columns, DateField, Divider, Empty, Icon, IconButton, Input, LinkText, PageHeader, Press, Row, Screen, SearchBar, SeeMore, Select, Sheet, Stat, Stats, Text, useColors } from '../../ui'
import { CasePick } from '../misc/RecordPick'

const GENERAL = 'General'
const lower = v => String(v || '').trim().toLowerCase()
const created = t => new Date(t.createdAt).getTime() || 0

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
      <SearchBar value={search} onChange={setSearch} placeholder="Search tasks" />
      <Chips filter options={['All', 'Pending', 'Completed']} value={status} onChange={setStatus} />
      <Row gap={8}>
        <View style={{ flex: 1 }}><Select compact title="Category" value={chosen} onChange={setChosen} options={[{ value: 'All', label: `All Tasks (${base.length})` }, ...list.map(x => ({ value: x.name, label: `${x.name} (${x.count})` }))]} /></View>
        <View style={{ flex: 1 }}><Select compact title="Sort by" value={sortBy} onChange={setSortBy} options={[{ value: 'date', label: 'Newest First' }, { value: 'oldest', label: 'Oldest First' }, { value: 'dueDate', label: 'Due Date' }]} /></View>
        <IconButton bordered icon="tag" label="Manage categories" onPress={() => setManaging(true)} />
      </Row>
      {rows.length === 0 && <Empty icon="check" title={todos.length === 0 ? 'No tasks yet' : 'No matching tasks'} note={todos.length === 0 ? 'Add a task to keep track of your work.' : 'No tasks match your filters.'} action={todos.length === 0 ? 'Add Task' : ''} onAction={() => setForm({})} />}
      <Columns>
        {visible.map(t => {
          const complete = t.status === 'Completed'
          const linked = byId.get(t.caseId)
          const overdue = !complete && isPastDate(String(t.dueDate || '').slice(0, 10))
          return (
            <Card key={t.id}>
              <Check checked={complete} label={t.title} onChange={() => updateTodo(t.id, { status: complete ? 'Pending' : 'Completed' })}><Text variant="subheading" color={complete ? c.muted : c.text} style={[{ flex: 1 }, complete && { textDecorationLine: 'line-through' }]}>{t.title}</Text></Check>
              <View style={{ gap: 9, paddingLeft: 35, marginTop: -6 }}>
                {!!t.description && <LinkText text={t.description} />}
                <Row wrap gap={6}><Badge label={t.status} color={complete ? '#0F6E56' : '#B7791F'} />{chosen === 'All' && <Badge label={categoryOf(t)} />}</Row>
                {linked && (
                  <Press role="link" scale={0.99} hitSlop={5} label={`Open case ${linked.title}`} onPress={() => router.push(`/cases/${linked.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Icon name="clip" size={16} color={c.muted} />
                    <Text variant="smallStrong" color={c.onhold} numberOfLines={2} style={{ flex: 1 }}>{linked.title}</Text>
                  </Press>
                )}
              </View>
              <View style={{ flexGrow: 1, justifyContent: 'flex-end', gap: 4 }}>
                <Divider />
                <Row gap={6} style={{ marginBottom: -8 }}>
                  <Icon name="calendar" size={17} color={overdue ? c.critical : c.muted} />
                  <Text variant={overdue ? 'smallStrong' : 'small'} color={overdue ? c.critical : undefined} style={{ flex: 1 }}>{t.dueDate ? `${overdue ? 'Overdue since' : 'Due'} ${formatDay(t.dueDate)}` : 'No due date'}</Text>
                  <IconButton small icon="edit" size={19} label={`Edit ${t.title}`} onPress={() => setForm({ todo: t })} />
                  <IconButton small icon="trash" size={19} color={c.critical} label={`Delete ${t.title}`} onPress={() => deleteTodo(t.id)} />
                </Row>
              </View>
            </Card>
          )
        })}
      </Columns>
      <SeeMore remaining={remaining} onPress={showMore} />
      {form && <TaskForm todo={form.todo} category={form.todo ? categoryOf(form.todo) : ''} categories={categories} onClose={() => setForm(null)} />}
      {managing && <CategorySheet list={list} onPick={setChosen} onAdd={addCategory} onRemove={removeCategory} onClose={() => setManaging(false)} />}
    </Screen>
  )
}
