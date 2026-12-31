import { View } from 'react-native'
import { buildingWithFloor, courtDistrictLabel } from '../../constants/courts'
import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { Card, Check, Chips, DateField, Field, Input, Notice, Row, Select, Text } from '../../ui'
import { JudgePhoto } from '../quick/JudgeCard'
import { PhotoField, ProfilePick } from './JudgeBits'
import { Editor, useDraft, useTask } from './kit'

const seatText = l => [courtDistrictLabel(l.court, l.district), l.building && `Building ${buildingWithFloor(l.building, l.floor)}`, l.courtRoomNo && `Court No. ${l.courtRoomNo}`].filter(Boolean).join(' · ')

export default function ChangeJudge({ listing, judges, listings, onDone, onClose }) {
  const { addToast } = useApp()
  const wasVacant = !!listing.vacant
  const { form: f, patch, dirty } = useDraft({ mode: 'existing', picked: null, name: '', photo: '', from: '', plan: 'KEEP_BOTH', leavingId: '', replacementId: '' })
  const [busy, run] = useTask()
  const others = id => listings.filter(l => l.judgeId === id && l.id !== listing.id)
  const leaving = f.mode === 'existing' && f.picked ? others(f.picked.id) : []
  const elsewhere = wasVacant ? [] : others(listing.judgeId)
  const incoming = f.mode === 'vacant' ? 'Vacant' : f.mode === 'existing' ? f.picked?.name : f.name.trim()
  const left = leaving.find(l => String(l.id) === String(f.leavingId)) || (leaving.length === 1 ? leaving[0] : null)
  const moves = leaving.length > 0 && f.plan !== 'KEEP_BOTH'
  async function save() {
    const issue = !incoming ? (f.mode === 'existing' ? 'Choose a judge' : 'Enter the judge name') : moves && !left ? 'Choose the court the judge is leaving' : moves && f.plan === 'REPLACE' && !f.replacementId ? 'Choose the judge who takes that court' : ''
    if (issue) { addToast(issue, 'error'); return }
    const body = f.mode === 'vacant' ? { vacant: true } : f.mode === 'existing' ? { judgeId: f.picked.id } : { name: f.name.trim(), photo: f.photo }
    if (f.from) body.effectiveFrom = f.from
    if (moves) Object.assign(body, { leavingPlan: f.plan, fromListingId: left.id }, f.plan === 'REPLACE' ? { replacementJudgeId: Number(f.replacementId) } : {})
    if (await run('save', () => api.judgesList.changeJudge(listing.id, body), { done: f.mode === 'vacant' ? 'Court marked vacant' : wasVacant ? 'Judge assigned' : 'Judge changed', problem: 'Could not change the judge' })) onDone()
  }
  const notes = incoming ? [
    'Only the judge changes. Court, building, floor, court no., designation and contacts stay as they are, and the history is kept.',
    f.mode === 'vacant' ? 'This court will show as Vacant until a judge is assigned to it.' : `${incoming} will be the judge of this listing.`,
    leaving.length > 0 && f.plan === 'KEEP_BOTH' && `${incoming} will hold ${leaving.length + 1} courts.`,
    moves && f.plan === 'SWAP' && left && (wasVacant ? `${seatText(left)} becomes vacant.` : `${listing.name} takes ${seatText(left)}.`),
    moves && f.plan === 'REPLACE' && left && `${seatText(left)} gets the judge you choose.`,
    !wasVacant && f.plan !== 'SWAP' && (elsewhere.length ? `${listing.name} still holds ${elsewhere.length === 1 ? 'another court' : `${elsewhere.length} other courts`}.` : `${listing.name} stays in the Judges list as not holding a court.`),
  ].filter(Boolean) : []
  const plan = (value, label) => <Check round checked={f.plan === value} label={label} onChange={() => patch({ plan: value })} />
  return (
    <Editor title={wasVacant ? 'Assign a judge' : 'Change judge'} tall dirty={dirty} busy={!!busy} disabled={!incoming} saveLabel={f.mode === 'vacant' ? 'Mark court vacant' : wasVacant ? 'Assign judge' : 'Change judge'} onSave={save} onClose={onClose}>
      <Card style={{ paddingVertical: 12 }}><Row><JudgePhoto uri={wasVacant ? '' : listing.photo} name={listing.name} /><View style={{ flex: 1 }}><Text variant="strong">{wasVacant ? 'Court vacant (no judge)' : listing.name}</Text><Text variant="small">{seatText(listing)}</Text></View></Row></Card>
      <Chips value={f.mode} onChange={mode => patch({ mode })} options={[{ value: 'existing', label: 'Existing judge' }, { value: 'new', label: 'New judge' }, ...(wasVacant ? [] : [{ value: 'vacant', label: 'Court vacant' }])]} />
      {f.mode === 'vacant' && <Text variant="small">Use this when {listing.name} has left this court and the next judge has not joined yet. The court stays in the list marked Vacant, and the gap shows in its history. When a judge joins, use Assign judge on this court.</Text>}
      {f.mode === 'existing' && <ProfilePick judges={judges} value={f.picked} exclude={listing.judgeId} onChange={picked => patch({ picked, plan: 'KEEP_BOTH', leavingId: '', replacementId: '' })} />}
      {f.mode === 'new' && <><Input label="Name" required value={f.name} onChange={name => patch({ name })} /><PhotoField value={f.photo} name={f.name} onChange={photo => patch({ photo })} /></>}
      <DateField label={f.mode === 'vacant' ? 'Court is vacant from' : 'Starts in this court on'} value={f.from} onChange={from => patch({ from })} hint={wasVacant ? 'Leave empty to start today. The court stays marked vacant in its history up to the day before.' : `Leave empty to start today. ${listing.name} stays in this court's history up to the day before.`} />
      {leaving.length > 0 && (
        <Field label={`${f.picked.name} already sits in ${leaving.length === 1 ? 'another court' : 'other courts'}. What happens there?`}>
          {plan('KEEP_BOTH', `Nothing changes there, ${f.picked.name} holds both courts`)}
          {plan('SWAP', wasVacant ? 'That court becomes vacant' : `${listing.name} takes that court (swap)`)}
          {plan('REPLACE', 'Another judge takes that court')}
          {moves && leaving.length > 1 && <Select title={`Which court is ${f.picked.name} leaving?`} value={f.leavingId} onChange={leavingId => patch({ leavingId })} options={leaving.map(l => ({ value: l.id, label: seatText(l) }))} placeholder="Choose the court" />}
          {f.plan === 'REPLACE' && <Select searchable title="Judge who takes that court" value={f.replacementId} onChange={replacementId => patch({ replacementId })} options={judges.filter(j => j.id !== f.picked.id).map(j => ({ value: j.id, label: j.name }))} placeholder="Choose the judge" />}
        </Field>
      )}
      {notes.length > 0 && <Notice tone="gold" icon="note"><View style={{ gap: 5 }}>{notes.map(n => <Text key={n} style={{ fontSize: 14.5 }}>{n}</Text>)}</View></Notice>}
    </Editor>
  )
}
