import { View } from 'react-native'
import { CASE_STATUS_OPTIONS, isClosedCase, STATUS_COLORS } from '../../constants/data'
import { useApp } from '../../context/AppContext'
import useSessionState from '../../hooks/useSessionState'
import { statusChangeQuestion } from '../../utils/caseStatus'
import { caseWarnings } from '../../utils/caseWarnings'
import { confirmDialog } from '../../utils/confirmDialog'
import { formatDay } from '../../utils/dateUtils'
import { isEvidenceDocument, isMiscDocument, isOrderDocument } from '../../utils/documentUtils'
import { plural } from '../../utils/text'
import { Badge, Button, ButtonRow, Card, Check, IconButton, Notice, readable, Row, Section, Segmented, Text, Toggle, useColors } from '../../ui'
import DocRow from '../documents/DocRow'
import MiscDocs from '../documents/MiscDocs'
import CaseHearings from './CaseHearings'
import { CaseFields, CaseParties } from './CaseInfo'

const CLOSED = { hearings: true, documents: false, evidence: false, todos: false }

export default function CaseDetail({ caseItem: c }) {
  const colors = useColors()
  const {
    clients, isAssociate, openEditCase, handleDeleteCase, handleUpdateCase, handleDeleteDocument, setUploadDocCaseId, setTransactionCaseId,
    setShowUploadEvidence, setEvidenceCategory, setEvidenceTargetId, hearingCountsByCase, todos, updateTodo,
    whatsappBusy, toggleCaseReminders, caseRemindersOn, caseHasReminderNumber, setCaseReminderDays, sendHearingReminder,
  } = useApp()
  const [open, setOpen] = useSessionState(`case_sections_${c.id}`, CLOSED)
  const toggle = key => () => setOpen(o => ({ ...o, [key]: !o[key] }))
  const all = c.documents || []
  const misc = all.filter(isMiscDocument)
  const evidence = all.filter(isEvidenceDocument)
  const docs = all.filter(d => !isOrderDocument(d) && !isEvidenceDocument(d) && !isMiscDocument(d))
  const tasks = todos.filter(t => t.caseId === c.id).sort((a, b) => (a.status === 'Completed') - (b.status === 'Completed') || (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
  const pending = tasks.filter(t => t.status !== 'Completed').length
  const closed = isClosedCase(c)
  const remindersOn = caseRemindersOn(c)
  const row = d => <DocRow key={d.id} doc={d} flat compact onDelete={() => handleDeleteDocument(c.id, d.id)} />

  async function changeStatus(next) {
    if (!next || next === c.status) return
    const question = statusChangeQuestion(c, next, c.nextHearing)
    if (question && !(await confirmDialog({ title: 'Change case status?', message: question, confirmLabel: 'Yes, continue' }))) return
    handleUpdateCase(c.id, { status: next })
  }
  async function remove() {
    if (await confirmDialog(`Delete case "${c.title}"? It will be removed from your cases, along with its documents and hearing history. This cannot be undone.`)) handleDeleteCase(c.id)
  }

  return (
    <View style={{ gap: 14 }}>
      <Card>
        <Segmented label="Status" options={CASE_STATUS_OPTIONS.map(v => ({ value: v, label: v, color: readable(STATUS_COLORS[v], colors) }))} value={c.status || 'Pending'} onChange={changeStatus} />
        <ButtonRow>
          <Button fill small icon="edit" title="Edit Case" onPress={() => openEditCase(c)} />
          <Button fill small kind="danger" icon="trash" title="Delete Case" onPress={remove} />
        </ButtonRow>
      </Card>
      {!c.clientId && !c.additionalClients?.length && !closed && <Notice tone="warn">No client is linked to this case, so hearing reminders cannot be sent. Use Edit Case to add one.</Notice>}
      {caseWarnings(c).map(n => <Notice key={n.key} tone="warn">{n.text}</Notice>)}
      <Card><CaseFields caseItem={c} clients={clients} showParties={false} withLastHearing /></Card>
      <CaseParties caseItem={c} clients={clients} />
      <Section icon="calendar" title="Hearing History" summary={plural(hearingCountsByCase.get(c.id) || 0, 'hearing')} open={open.hearings} onToggle={toggle('hearings')}><CaseHearings caseItem={c} /></Section>
      <Section icon="file" title="Documents" summary={plural(docs.length + misc.length, 'file')} open={open.documents} onToggle={toggle('documents')}>
        {docs.length === 0 && misc.length === 0 && <Text color={colors.muted}>No documents attached</Text>}
        {docs.map(row)}
        <MiscDocs docs={misc} renderRow={row} />
        <Button small icon="plus" title="Upload Document" onPress={() => setUploadDocCaseId(c.id)} />
      </Section>
      <Section icon="film" title="Evidence" summary={plural(evidence.length, 'item')} open={open.evidence} onToggle={toggle('evidence')}>
        {evidence.length === 0 && <Text color={colors.muted}>No evidence attached</Text>}
        {evidence.map(row)}
        <Button small icon="plus" title="Upload Evidence" onPress={() => { setEvidenceCategory('Case'); setEvidenceTargetId(c.id); setShowUploadEvidence(true) }} />
      </Section>
      {tasks.length > 0 && (
        <Section icon="clipboard" title="To-Do" summary={`${plural(tasks.length, 'task')}${pending ? ` • ${pending} pending` : ''}`} open={open.todos} onToggle={toggle('todos')}>
          {tasks.map(t => {
            const done = t.status === 'Completed'
            return (
              <Row key={t.id} style={{ alignItems: 'flex-start' }}>
                <View style={{ flex: 1 }}>
                  <Check checked={done} label={t.title} onChange={() => updateTodo(t.id, { status: done ? 'Pending' : 'Completed' })}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text variant="strong" style={done && { textDecorationLine: 'line-through' }}>{t.title}</Text>
                      {!!t.description && <Text variant="small">{t.description}</Text>}
                      <Row wrap gap={6}><Badge label={t.status} />{!!t.category && <Badge label={t.category} />}{!!t.dueDate && <Text variant="small">Due {formatDay(t.dueDate)}</Text>}</Row>
                    </View>
                  </Check>
                </View>
                <IconButton small icon="close" label="Unlink from this case" onPress={() => updateTodo(t.id, { clearCase: true, caseId: null })} />
              </Row>
            )
          })}
        </Section>
      )}
      {!closed && (
        <Card>
          <Text variant="heading">WhatsApp reminders</Text>
          <Toggle label="Automatic reminder" checked={remindersOn} disabled={!!whatsappBusy[`case-${c.id}`]} onChange={() => toggleCaseReminders(c)} note={caseHasReminderNumber(c) ? '' : 'No phone number saved'} />
          <Segmented label="Send it" options={[{ value: 1, label: '1 day before' }, { value: 2, label: '2 days before' }]} value={c.reminderDaysBefore || 1} disabled={!remindersOn || !!whatsappBusy[`case-${c.id}`]} onChange={n => setCaseReminderDays(c, n)} />
          <Button small icon="chat" title="Send reminder now" disabled={!c.nextHearing} busy={!!whatsappBusy[`hearing-${c.id}`]} onPress={() => sendHearingReminder(c)} />
          {!c.nextHearing && <Text variant="small">Set a next hearing date first.</Text>}
        </Card>
      )}
      {!isAssociate && <Button icon="money" title="Transaction Details" iconRight="chevron-right" onPress={() => setTransactionCaseId(c.id)} />}
    </View>
  )
}
