import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { useApp } from '../../context/AppContext'
import usePersistedState from '../../hooks/usePersistedState'
import useSessionState from '../../hooks/useSessionState'
import { UploadForm } from '../../platform/multipart'
import api from '../../services/api'
import { confirmDialog } from '../../utils/confirmDialog'
import { nameSearchMatches } from '../../utils/judgeMatch'
import { Badge, Empty, Input, Notice, Row, Select, Skeleton, Text } from '../../ui'
import JudgeCard from '../quick/JudgeCard'
import { JudgeGroups } from '../quick/JudgesList'
import { sortByPlace } from '../quick/judgeOrder'
import { PhotoField } from './JudgeBits'
import { Actions, Editor, Toolbar, useDraft, useRecords, useTask } from './kit'

function JudgeEditor({ row, onSaved, onClose }) {
  const { form: f, patch, dirty } = useDraft({ name: row?.name || '', photo: row?.photo || '' })
  const [error, setError] = useState('')
  const [busy, run] = useTask()
  async function save() {
    if (!f.name.trim()) { setError('Name is required'); return }
    const body = new UploadForm()
    body.append('name', f.name.trim())
    if (f.photo !== (row?.photo || '')) body.append('photo', f.photo)
    if (await run('save', () => (row ? api.judgeProfiles.update(row.id, body) : api.judgeProfiles.create(body)), { done: 'Saved', problem: 'Save failed' })) onSaved()
  }
  return (
    <Editor title={row ? 'Edit judge' : 'Add judge'} dirty={dirty} busy={!!busy} onSave={save} onClose={onClose}>
      <Input label="Name" required value={f.name} onChange={name => { patch({ name }); setError('') }} error={error} />
      <PhotoField value={f.photo} name={f.name} onChange={photo => patch({ photo })} hint="A judge is only a name and a photo. The court, court number, contacts and jurisdiction are set on the judge's listing in the Listing section." />
    </Editor>
  )
}

export default function JudgeProfiles({ refreshKey }) {
  const { addToast } = useApp()
  const data = useRecords(() => api.judgeProfiles.list(), 'Could not load judges', [refreshKey])
  const [search, setSearch] = useSessionState('admin_profiles_search', '')
  const [view, setView] = useSessionState('admin_judge_profiles_view', 'all')
  const [court, setCourt] = usePersistedState('admin_profiles_court', '')
  const [editing, setEditing] = useState(null)
  const [busy, run] = useTask()
  const q = search.trim().toLowerCase()
  const visible = data.rows.filter(j => (view !== 'free' || j.courtCount === 0) && (view !== 'multi' || j.courtCount > 1) && (!court || (j.courtNames || []).includes(court)) && (!q || [j.name, ...(j.courts || [])].some(v => v.toLowerCase().includes(q)) || nameSearchMatches(search, j.name)))
  const courts = useMemo(() => [...new Set(data.rows.flatMap(j => j.courtNames || []))].sort((a, b) => a.localeCompare(b)), [data.rows])
  const entries = visible.flatMap(j => {
    const seats = (j.seats || []).filter(x => !court || x.court === court)
    return seats.length ? seats.map(x => ({ ...x, key: `${j.id}-${x.id}`, judge: j, name: j.name })) : [{ key: `${j.id}-none`, judge: j, name: j.name, court: '', district: '', building: '', floor: '', courtRoomNo: '' }]
  })
  const sorted = [...sortByPlace(entries.filter(e => e.court)), ...entries.filter(e => !e.court).sort((a, b) => a.name.localeCompare(b.name))]
  async function remove(j) {
    if (j.courtCount > 0) { addToast(`"${j.name}" still holds ${j.courtCount === 1 ? 'a court' : `${j.courtCount} courts`}. Change the judge of ${j.courtCount === 1 ? 'that court' : 'those courts'} from the Listing section first.`, 'error'); return }
    if (await confirmDialog(`Remove "${j.name}" from the Judges list? Their court history is kept.`) && await run(j.id, () => api.judgeProfiles.remove(j.id), { done: 'Removed', problem: 'Remove failed' })) data.load(true)
  }
  return (
    <>
      <Toolbar add="Add judge" onAdd={() => setEditing({})} search={search} onSearch={setSearch} placeholder="Search judges">
        <Row gap={8} style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}><Select compact clearable title="Court" value={court} onChange={setCourt} options={courts} placeholder="All courts" /></View>
          <View style={{ flex: 1 }}><Select compact title="Show" value={view} onChange={setView} options={[{ value: 'all', label: 'All judges' }, { value: 'free', label: 'Not holding a court' }, { value: 'multi', label: 'Holding more than one court' }]} /></View>
        </Row>
      </Toolbar>
      {data.loading && !data.rows.length ? <Skeleton count={3} height={130} /> : data.error && !data.rows.length ? <Notice tone="error" action="Try again" onAction={() => data.load()}>{data.error}</Notice>
        : visible.length === 0 ? <Empty icon="scale" title={view === 'all' ? 'No judges found' : 'No judge matches this view'} /> : (
          <>
            <Text variant="small">{visible.length} judge{visible.length === 1 ? '' : 's'}</Text>
            <JudgeGroups judges={sorted} courtLevel={!court} districtLevel searching={!!q} stateKey="admin_judges_closed" resetKey={`${search}|${view}|${court}`} emptyLabel="Not holding a court" renderCard={e => {
              const j = e.judge
              return <JudgeCard key={e.key} judge={{ name: j.name, photo: j.photo, courtRoomNo: e.courtRoomNo }} tags={j.courtCount === 0 ? <Badge label="Not holding a court" /> : j.courtCount > 1 && <Badge label={`Holds ${j.courtCount} courts`} color="#2B6CB0" />} note={j.courtCount > 1 ? `Sits in: ${j.courts.join('; ')}` : ''} actions={<Actions busy={busy} onEdit={() => setEditing({ row: j })} onDelete={() => remove(j)} />} />
            }} />
          </>
        )}
      {editing && <JudgeEditor row={editing.row} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); data.load(true) }} />}
    </>
  )
}
