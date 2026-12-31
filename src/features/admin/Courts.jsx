import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { loadCourts, useCourts } from '../../constants/courts'
import { useApp } from '../../context/AppContext'
import useSessionState from '../../hooks/useSessionState'
import api from '../../services/api'
import { confirmDialog } from '../../utils/confirmDialog'
import { naturalOrder, plural } from '../../utils/text'
import { Badge, Button, Card, Check, Chips, Columns, Empty, Icon, Input, makeStyles, Press, Row, SearchBar, Section, Select, Sheet, Skeleton, Text, Toggle, useColors } from '../../ui'
import { buildingsAt, buildTree, floorsAt, matching } from './courtTree'
import { Editor, useDraft, useTask } from './kit'

const LEVELS = [['court', 'Court'], ['district', 'District'], ['building', 'Building'], ['floor', 'Floor'], ['courtNo', 'Court no.']].map(([value, label]) => ({ value, label }))
const RENAME = { court: ['Rename court', 'Court name', 100], district: ['Rename district', 'District name', 100], building: ['Rename building', 'Building', 50], floor: ['Rename floor', 'Floor', 50] }
const placeText = (d, b, f) => `${d || 'no district'}${b ? `, building ${b}` : ', no building'}${f ? `, floor ${f}` : ''}`
const REFUSED = 'It is refused if judges, cases, rosters or the police directory still use it.'

const useStyles = makeStyles(c => ({
  number: { minHeight: 46, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.bg, flexDirection: 'row', alignItems: 'center', gap: 8 },
}))

function AddPlace({ at, onClose }) {
  const { addToast } = useApp()
  const { rows, courtNames, highCourts, hierarchy } = useCourts()
  const [level, setLevel] = useState(at.court ? (at.district || at.high ? 'courtNo' : 'district') : 'court')
  const blank = { court: '', district: '', building: '', floor: '', courtNo: '', highCourt: false, ...at }
  const { form: f, patch, setForm } = useDraft(blank)
  const [busy, run] = useTask()
  const high = highCourts.includes(f.court)
  const buildings = buildingsAt(rows, f.court, f.district)
  const floors = floorsAt(rows, f.court, f.district, f.building)
  const pick = next => { setLevel(next); setForm({ ...blank, court: next === 'court' ? '' : blank.court, district: next === 'court' || next === 'district' ? '' : blank.district }) }
  async function add() {
    const text = v => String(v || '').trim()
    const issue = level === 'court' ? (text(f.court) ? '' : 'Enter the court name') : !f.court ? 'Choose a court' : text(f[level]) ? '' : `Enter the ${level === 'courtNo' ? 'court no.' : level === 'district' ? 'district name' : level}`
    if (issue) { addToast(issue, 'error'); return }
    const building = level === 'court' || level === 'district' ? '' : matching(buildings, f.building)
    const floor = level === 'floor' || level === 'courtNo' ? matching(floors, f.floor) : ''
    const body = { court: text(f.court), district: level === 'court' ? '' : text(f.district), building, floor, courtNo: level === 'courtNo' ? text(f.courtNo) : '', highCourt: level === 'court' && f.highCourt }
    if (await run('add', async () => { await api.courts.add(body); await loadCourts(true) }, { done: 'Added to the court table', problem: 'Could not add' })) patch({ [level]: '', building: level === 'building' ? '' : building })
  }
  return (
    <Sheet title="Add to the court table" tall onClose={onClose} footer={<><Button fill title="Done" onPress={onClose} /><Button fill kind="gold" icon="plus" title="Add" busy={!!busy} onPress={add} /></>}>
      <Chips options={LEVELS} value={level} onChange={pick} />
      {level === 'court' ? <><Input label="Court name" required value={f.court} onChange={court => patch({ court })} /><Toggle label="High court" note="Has no districts" checked={f.highCourt} onChange={highCourt => patch({ highCourt })} /></>
        : <Select label="Court" required value={f.court} options={level === 'district' ? courtNames : [...courtNames, ...highCourts]} onChange={court => patch({ court, district: '', building: '', floor: '' })} placeholder="Select court" />}
      {level === 'district' && <Input label="District name" required value={f.district} onChange={district => patch({ district })} />}
      {['building', 'floor', 'courtNo'].includes(level) && !!f.court && !high && <Select label="District" clearable value={f.district} options={hierarchy[f.court] || []} onChange={district => patch({ district, building: '', floor: '' })} placeholder="No district (assign later)" />}
      {level === 'building' && <Input label="Building" required maxLength={50} value={f.building} onChange={building => patch({ building })} />}
      {(level === 'floor' || level === 'courtNo') && <Select label="Building" clearable allowCustom value={f.building} options={buildings} onChange={building => patch({ building, floor: level === 'floor' ? f.floor : '' })} placeholder="No building" hint={level === 'courtNo' ? 'Pick one or type a new building.' : ''} />}
      {level === 'floor' && <Input label="Floor" required maxLength={50} value={f.floor} onChange={floor => patch({ floor })} />}
      {level === 'courtNo' && <><Select label="Floor" clearable allowCustom value={f.floor} options={floors.map(x => ({ value: x, label: `Floor ${x}` }))} onChange={floor => patch({ floor })} placeholder="No floor" hint="Pick one or type a new floor." /><Input label="Court no." required value={f.courtNo} onChange={courtNo => patch({ courtNo })} onSubmitEditing={add} blurOnSubmit={false} /></>}
    </Sheet>
  )
}

function Rename({ target, onRenamed, onClose }) {
  const [title, label, max] = RENAME[target.level]
  const { form, patch, dirty } = useDraft({ name: target[target.level] })
  const [busy, run] = useTask()
  const name = form.name.trim()
  async function save() {
    if (!name || !dirty) return
    const body = { level: target.level, court: target.court, district: target.district || '', building: target.building || '', floor: target.floor || '', newName: name }
    if (await run('rename', async () => { await api.courts.rename(body); await loadCourts(true) }, { done: `Renamed to ${name}`, problem: 'Could not rename' })) { onRenamed(target.level, name); onClose() }
  }
  return (
    <Editor title={title} busy={!!busy} saveLabel="Rename" disabled={!name || !dirty} onSave={save} onClose={onClose}>
      <Input label={label} required autoFocus maxLength={max} value={form.name} onChange={v => patch({ name: v })} onSubmitEditing={save} />
      <Text variant="small">The new name replaces the old one everywhere it is used: cases, judges and their court history, the rosters, judges on leave, district PDFs and the police directory.</Text>
      {(target.level === 'court' || target.level === 'district') && <Text variant="small">The court websites that are read automatically (cause lists, judges on leave) are matched by the original court and district names, so renaming one of those can stop its automatic updates.</Text>}
    </Editor>
  )
}

function CourtNumber({ row, high, onClose }) {
  const { addToast } = useApp()
  const { rows, hierarchy } = useCourts()
  const now = { district: row.district || '', building: row.building || '', floor: row.floor || '' }
  const { form: f, patch, dirty } = useDraft({ ...now, correction: false })
  const [busy, run] = useTask()
  const building = matching(buildingsAt(rows, row.court, f.district), f.building)
  const floors = floorsAt(rows, row.court, f.district, building)
  const floor = matching(floors, f.floor)
  const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase()
  const change = (work, options) => run('edit', async () => { await work(); await loadCourts(true) }, options)
  async function move() {
    const where = placeText(f.district, building, floor)
    const issue = f.district === now.district && same(building, now.building) && same(floor, now.floor) ? `Court no. ${row.courtNo} is already there`
      : rows.some(r => r.id !== row.id && r.court === row.court && (r.district || '') === f.district && same(r.building, building) && same(r.floor, floor) && same(r.courtNo, row.courtNo)) ? `Court no. ${row.courtNo} already exists in ${where}` : ''
    if (issue) { addToast(issue, 'error'); return }
    if (!(await confirmDialog({ title: 'Move this court?', message: `Move court no. ${row.courtNo} from ${placeText(now.district, now.building, now.floor)} to ${where}? A judge listed in this court room moves with it.`, confirmLabel: 'Move' }))) return
    if (await change(() => api.courts.move(row.id, { district: f.district, building, floor, correction: f.correction }), { done: `Court no. ${row.courtNo} moved to ${where}`, problem: 'Could not move the court no.' })) onClose()
  }
  async function mahila() {
    if (await change(() => api.courts.setMahila(row.id, !row.mahilaCourt), { done: row.mahilaCourt ? `Court no. ${row.courtNo} is no longer a Mahila court` : `Court no. ${row.courtNo} marked as a Mahila court`, problem: 'Could not update the court' })) onClose()
  }
  async function remove() {
    if (await confirmDialog(`Remove court no. ${row.courtNo}? ${REFUSED}`) && await change(() => api.courts.remove(row.id, 'row'), { done: 'Removed', problem: 'Could not remove' })) onClose()
  }
  return (
    <Sheet title={`Court No. ${row.courtNo}`} subtitle={`${row.court} · ${placeText(now.district, now.building, now.floor)}`} onClose={onClose}>
      <Card>
        <Text variant="heading">Move to another place</Text>
        {!high && <Select label="District" clearable value={f.district} options={hierarchy[row.court] || []} onChange={district => patch({ district, building: '', floor: '' })} placeholder="No district" />}
        <Select label="Building" clearable allowCustom value={f.building} options={buildingsAt(rows, row.court, f.district)} onChange={v => patch({ building: v, floor: '' })} placeholder="No building" />
        <Select label="Floor" clearable allowCustom value={f.floor} options={floors.map(x => ({ value: x, label: `Floor ${x}` }))} onChange={v => patch({ floor: v })} placeholder="No floor" />
        <Check checked={f.correction} onChange={correction => patch({ correction })} label="The old place was wrong, do not keep it in the history" />
        <Button kind="gold" title="Move" busy={!!busy} disabled={!dirty} onPress={move} />
      </Card>
      <Button icon="scale" title={row.mahilaCourt ? 'Unmark Mahila court' : 'Mark as Mahila court'} disabled={!!busy} onPress={mahila} />
      {!row.mahilaCourt && <Text variant="small">Orders are not declared in a Mahila court.</Text>}
      <Button kind="danger" icon="trash" title="Remove court number" disabled={!!busy} onPress={remove} />
    </Sheet>
  )
}

function Numbers({ list, onOpen }) {
  const s = useStyles()
  if (!list.length) return <Text variant="small">No court numbers yet.</Text>
  return <Row wrap gap={8}>{[...list].sort((a, b) => naturalOrder(a.courtNo, b.courtNo)).map(n => <Press key={n.id} style={s.number} label={`Court number ${n.courtNo}${n.mahilaCourt ? ', Mahila court' : ''}`} onPress={() => onOpen(n)}><Text variant="strong">{n.courtNo}</Text>{!!n.mahilaCourt && <Badge label="Mahila" color="#7E57C2" />}</Press>)}</Row>
}

function Places({ court, node, onNumber, onRename, onRemove }) {
  if (!node?.buildings.length) return <Empty icon="court" title="No court numbers yet." />
  return node.buildings.map(b => {
    const target = { court: court.court, district: node.district, building: b.building }
    const ids = groups => groups.flatMap(g => [...g.numbers.map(n => n.id), ...g.empty])
    const count = b.groups.reduce((n, g) => n + g.numbers.length, 0)
    return (
      <Section key={b.building || 'none'} icon="bank" title={b.building || 'No building'} summary={plural(count, 'court number')} defaultOpen={node.buildings.length < 4}>
        {!!b.building && <Row gap={8}><Button small icon="edit" title="Rename" onPress={() => onRename({ level: 'building', ...target })} /><Button small kind="danger" icon="trash" title="Remove" onPress={() => onRemove(ids(b.groups), `building ${b.building} with its floors and court numbers`)} /></Row>}
        {b.groups.map(g => (g.floor || g.numbers.length > 0) && (
          <View key={g.floor || 'none'} style={{ gap: 8 }}>
            {!!g.floor && <Row wrap gap={8}><Text variant="heading" style={{ flex: 1 }}>Floor {g.floor}</Text><Button small kind="ghost" title="Rename" onPress={() => onRename({ level: 'floor', ...target, floor: g.floor })} /><Button small kind="ghost" title="Remove" onPress={() => onRemove(ids([g]), `floor ${g.floor} with its court numbers`)} /></Row>}
            <Numbers list={g.numbers} onOpen={onNumber} />
          </View>
        ))}
        {count === 0 && b.groups.every(g => !g.floor) && <Text variant="small">No court numbers yet.</Text>}
      </Section>
    )
  })
}

export default function Courts() {
  const c = useColors()
  const { rows, loaded } = useCourts()
  const tree = useMemo(() => buildTree(rows), [rows])
  const [path, setPath] = useSessionState('admin_courts_path', { court: '', district: null })
  const [search, setSearch] = useSessionState('admin_courts_search', '')
  const [open, setOpen] = useState(null)
  const [, run] = useTask()
  const close = () => setOpen(null)
  const court = tree.find(x => x.court === path.court)
  const node = court && (court.high ? court.districts[0] : court.districts.find(d => d.district === path.district))
  const inside = court?.high || node
  const reload = async work => { try { await work() } finally { await loadCourts(true).catch(() => {}) } }
  async function removeRows(ids, what) { if (await confirmDialog(`Remove ${what}? ${REFUSED}`)) run('rm', () => reload(async () => { for (const id of ids) await api.courts.remove(id, 'row') }), { done: 'Removed', problem: 'Could not remove' }) }
  async function removeWhole(scope) {
    const what = scope === 'court' ? `the whole ${court.court} court with all its districts` : `${node.district} district with its buildings, floors and court numbers`
    if (await confirmDialog(`Remove ${what}? ${REFUSED}`) && await run('rm', () => reload(() => api.courts.remove(scope === 'court' ? court.id : node.id, scope)), { done: 'Removed', problem: 'Could not remove' })) setPath(scope === 'court' ? { court: '', district: null } : { court: court.court, district: null })
  }
  const board = () => run('jjb', () => reload(() => api.courts.setJuvenileJusticeBoard(court.court, !court.board)), { done: court.board ? `${court.court} is no longer a Juvenile Justice Board` : `${court.court} marked as a Juvenile Justice Board`, problem: 'Could not update the court' })
  const renamed = (level, name) => setPath(p => (level === 'court' ? { ...p, court: name } : level === 'district' ? { ...p, district: name } : p))
  if (!loaded) return <Skeleton count={5} height={70} />
  const q = search.trim().toLowerCase()
  const shown = tree.filter(x => !q || x.court.toLowerCase().includes(q) || x.districts.some(d => d.district.toLowerCase().includes(q)))
  const nav = (key, title, note, onPress, badge) => <Card key={key} onPress={onPress} label={`${title}, ${note}`}><Row><View style={{ flex: 1, gap: 4 }}><Text variant="subheading">{title}</Text><Text variant="small">{note}</Text>{!!badge && <Badge label={badge} color="#8a6b1c" />}</View><Icon name="chevron-right" color={c.muted} /></Row></Card>
  const numbers = n => plural(n, 'court number')
  return (
    <>
      {court && <Button small kind="ghost" icon="arrow-left" style={{ alignSelf: 'flex-start' }} title={node && !court.high ? court.court : 'All courts'} onPress={() => setPath(node && !court.high ? { court: court.court, district: null } : { court: '', district: null })} />}
      <Button kind="gold" icon="plus" title="Add court, district or court number" onPress={() => setOpen({ kind: 'add' })} />
      {!court && (
        <>
          <SearchBar value={search} onChange={setSearch} placeholder="Search courts or districts" />
          <Text variant="small">{rows.length} rows · {tree.length} courts</Text>
          {shown.length === 0 ? <Empty icon="court" title="No courts yet." /> : <Columns>{shown.map(x => nav(x.court, x.court, x.high ? numbers(x.count) : `${plural(x.districts.filter(d => d.district).length, 'district')} · ${numbers(x.count)}`, () => setPath({ court: x.court, district: null }), x.high ? 'High court' : x.board ? 'Juvenile Justice Board' : ''))}</Columns>}
        </>
      )}
      {court && (
        <Card>
          <Text variant="title">{node && !court.high ? node.district || 'No district' : court.court}</Text>
          <Text variant="small">{node && !court.high ? `${court.court} · ${numbers(node.count)}` : numbers(court.count)}</Text>
          {!!(court.high || !node) && (
            <Row wrap gap={8}>
              {!court.high && <Button small title={court.board ? 'Unmark JJB' : 'Mark as JJB'} onPress={board} />}
              <Button small icon="edit" title="Rename" onPress={() => setOpen({ kind: 'rename', target: { level: 'court', court: court.court } })} />
              <Button small kind="danger" icon="trash" title="Remove court" onPress={() => removeWhole('court')} />
            </Row>
          )}
          {!court.high && !node && <Text variant="small">For a Juvenile Justice Board, cases have no CNR and nothing is fetched from eCourts.</Text>}
          {!court.high && !!node?.district && <Row wrap gap={8}><Button small icon="edit" title="Rename" onPress={() => setOpen({ kind: 'rename', target: { level: 'district', court: court.court, district: node.district } })} /><Button small kind="danger" icon="trash" title="Remove district" onPress={() => removeWhole('district')} /></Row>}
        </Card>
      )}
      {court && !inside && (court.districts.length === 0 ? <Empty icon="court" title="No districts yet." /> : <Columns>{court.districts.map(d => nav(d.district || 'none', d.district || 'No district', numbers(d.count), () => setPath({ court: court.court, district: d.district })))}</Columns>)}
      {!!inside && <Places court={court} node={node} onNumber={row => setOpen({ kind: 'number', row })} onRename={target => setOpen({ kind: 'rename', target })} onRemove={removeRows} />}
      {open?.kind === 'add' && <AddPlace at={court ? { court: court.court, district: node?.district || '', high: court.high } : {}} onClose={close} />}
      {open?.kind === 'rename' && <Rename target={open.target} onRenamed={renamed} onClose={close} />}
      {open?.kind === 'number' && <CourtNumber row={open.row} high={court.high} onClose={close} />}
    </>
  )
}
