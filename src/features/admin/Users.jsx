import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { router } from 'expo-router'
import { useApp } from '../../context/AppContext'
import usePersistedState from '../../hooks/usePersistedState'
import useSessionState from '../../hooks/useSessionState'
import api from '../../services/api'
import { confirmDialog } from '../../utils/confirmDialog'
import { isValidIndianPhone } from '../../utils/validators'
import { Badge, Button, ButtonRow, Card, Chips, Divider, Input, Row, Select, Text } from '../../ui'
import SpecializationField from '../auth/SpecializationField'
import { Editor, PasswordPrompt, Record, Records, Toolbar, useDraft, useRecords, useTask } from './kit'
import { LoginLogSheet } from './LoginLog'

const FIELDS = ['name', 'email', 'phone', 'barNo', 'specialization', 'chamber', 'role', 'planCode', 'associateLimit', 'active', 'password']
const ASSOCIATE = ['name', 'email', 'phone', 'barNo', 'active', 'password']
const STRONG = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/
const roleLabel = role => String(role || '').charAt(0) + String(role || '').slice(1).toLowerCase()
const ROLES = [['ALL', 'All accounts'], ['ADVOCATE', 'Advocates'], ['ASSOCIATE', 'Associates'], ['ADMIN', 'Admins']]
const ROLE_COLORS = { ADMIN: '#8a6b1c', ASSOCIATE: '#2B6CB0', ADVOCATE: '#0F6E56' }

function invalid(key, raw, isNew) {
  const v = String(raw ?? '').trim()
  if (key === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'Enter a valid email address'
  if (key === 'phone' && v && !isValidIndianPhone(v)) return 'Enter a valid 10-digit mobile number (optionally with +91)'
  if (key === 'associateLimit' && v && (!Number.isInteger(Number(v)) || Number(v) < -1 || Number(v) > 1000)) return 'Enter -1 (unlimited) or a whole number from 0 to 1000'
  if (key === 'password' && isNew && !v) return 'Password is required'
  if (key === 'password' && v && !STRONG.test(v)) return 'Min 8 characters, with upper & lower case, a number and a symbol'
  return ''
}

function UserEditor({ row, users, plans, onSaved, onClose, onRemove }) {
  const { addToast } = useApp()
  const isNew = !row
  const draft = useDraft(() => Object.fromEntries(FIELDS.map(k => [k, row?.[k] == null ? '' : String(row[k])])))
  const { form, set } = draft
  const [errors, setErrors] = useState({})
  const [confirming, setConfirming] = useState(false)
  const [log, setLog] = useState(false)
  const [busy, run] = useTask()
  const associate = row?.role === 'ASSOCIATE'
  const shown = FIELDS.filter(k => (!associate || ASSOCIATE.includes(k)) && (k !== 'associateLimit' || form.role !== 'ADMIN') && (k !== 'password' || isNew))
  const change = key => value => { const v = key === 'email' ? value.toLowerCase() : value; set(key)(v); setErrors(e => ({ ...e, [key]: invalid(key, v, isNew) })) }
  const wanted = (form.role || row?.role) === 'BUSINESS' ? 'BUSINESS' : 'ADVOCATE'
  const planOptions = plans.filter(p => p.code === form.planCode || (p.enabled !== false && !p.comingSoon && [wanted, 'BOTH', ...(row?.corporateAccount ? ['CORPORATE'] : [])].includes(p.audience || 'ADVOCATE'))).map(p => ({ value: p.code, label: p.name }))
  const planLimit = plans.find(p => p.code === (form.planCode || 'FREE'))?.associateLimit
  const team = row?.role === 'ADVOCATE' ? users.filter(u => u.role === 'ASSOCIATE' && u.advocateId === row.id) : []
  const advocate = associate ? users.find(u => u.id === row.advocateId) : null

  async function save(adminPassword) {
    const found = Object.fromEntries(shown.map(k => [k, invalid(k, form[k], isNew)]).filter(e => e[1]))
    setErrors(found)
    if (Object.keys(found).length) { addToast('Fix the highlighted fields before saving', 'error'); return }
    const promoting = !isNew && row.role === 'ADVOCATE' && form.role === 'ADMIN'
    if (promoting && typeof adminPassword !== 'string') { setConfirming(true); return }
    const body = {}
    shown.forEach(k => { if (form[k] !== '') body[k] = k === 'active' ? form[k] === 'true' : k === 'associateLimit' ? Number(form[k]) : form[k] })
    if (!isNew && shown.includes('associateLimit') && !form.associateLimit.trim()) body.clearAssociateLimit = true
    if (promoting) {
      await api.admin.users.update(row.id, { ...body, adminPassword })
      addToast(`${form.name || form.email} is now an administrator`)
      onSaved()
      return
    }
    if (await run('save', () => (isNew ? api.admin.users.create(body) : api.admin.users.update(row.id, body)), { done: 'Saved', problem: 'Save failed' })) onSaved()
  }
  async function toggleActive() {
    const on = row.active === false
    const message = on ? `Activate ${row.name}? They can sign in again.` : row.role === 'ADVOCATE' ? `Deactivate ${row.name}? They and all of their associates are blocked from signing in until reactivated.` : `Deactivate ${row.name}? They are blocked from signing in until reactivated.`
    if (!(await confirmDialog({ title: on ? 'Activate account?' : 'Deactivate account?', message, confirmLabel: on ? 'Activate' : 'Deactivate', danger: !on }))) return
    if (await run('active', () => api.admin.users.update(row.id, { active: on }), { done: on ? 'Account activated' : 'Account deactivated', problem: 'Update failed' })) onSaved()
  }
  async function resetPassword() {
    if (await confirmDialog(`Reset the password for ${row.name || row.email}?\n\nA temporary password will be emailed to ${row.email}. Their current password stops working immediately.`)) run('reset', () => api.admin.users.resetPassword(row.id), { done: `Temporary password sent to ${row.email}`, problem: 'Could not reset the password' })
  }
  const text = (key, label, props) => shown.includes(key) && <Input key={key} label={label} value={form[key]} onChange={change(key)} error={errors[key]} {...props} />
  return (
    <Editor title={isNew ? 'New advocate' : associate ? 'Edit associate' : 'Edit record'} tall dirty={draft.dirty} busy={busy === 'save'} onSave={() => save()} onClose={onClose}>
      {associate && <Text variant="small">Works with {row.advocateName || 'an advocate'}. An associate's advocate and role are fixed — remove the account to unlink it.</Text>}
      {text('name', 'Full name')}
      {text('email', 'Email', { keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false })}
      {text('phone', 'Phone', { keyboardType: 'phone-pad', maxLength: 16, hint: '10-digit mobile number, optionally with +91' })}
      {text('barNo', 'Bar council no.')}
      {shown.includes('specialization') && <SpecializationField value={form.specialization} onChange={set('specialization')} />}
      {text('chamber', 'Chamber')}
      {shown.includes('role') && <Select label="Role" value={form.role} onChange={set('role')} options={['ADVOCATE', 'ADMIN']} />}
      {shown.includes('planCode') && <Select label="Plan" value={form.planCode} onChange={set('planCode')} options={planOptions.length ? planOptions : [{ value: form.planCode || 'FREE', label: form.planCode || 'Free' }]} />}
      {text('associateLimit', 'Associate limit', { keyboardType: 'numbers-and-punctuation', placeholder: planLimit == null ? "Plan's limit" : `Plan's limit: ${planLimit < 0 ? 'unlimited' : planLimit}`, hint: 'How many associates this advocate can add. Leave blank to follow the plan; -1 means unlimited.' })}
      {shown.includes('active') && <Select label="Status" value={form.active} onChange={set('active')} options={[{ value: 'true', label: 'Active' }, { value: 'false', label: 'Disabled' }]} hint="Disabling an advocate also blocks all of their associates." />}
      {text('password', 'Password', { secret: true, hint: 'Min 8 characters with upper, lower, number & symbol. To change it later, use Reset password on the account.' })}
      {row && (
        <>
          <Divider />
          {row.role === 'ADVOCATE' && <Card><Text variant="heading">Associates ({team.length})</Text>{team.length === 0 && <Text variant="small">No associates are linked to this advocate.</Text>}{team.map(a => <Row key={a.id}><View style={{ flex: 1 }}><Text variant="strong">{a.name}</Text><Text variant="small">{a.email}{a.active === false ? ' · Disabled' : ''}</Text></View><Button small kind="danger" title="Remove" onPress={() => onRemove(a)} /></Row>)}</Card>}
          {associate && <Card><Text variant="heading">Advocate</Text><Text variant="strong">{row.advocateName || '—'}</Text><Text variant="small">{[advocate?.email, row.advocateBarNo && `Bar no. ${row.advocateBarNo}`].filter(Boolean).join(' · ')}</Text></Card>}
          <Card>
            <Text variant="heading">Account</Text>
            <ButtonRow>
              <Button small icon="shield" title="Login log" onPress={() => setLog(true)} />
              <Button small icon="key" title="Reset password" busy={busy === 'reset'} onPress={resetPassword} />
              <Button small title={row.active === false ? 'Activate account' : 'Deactivate account'} busy={busy === 'active'} onPress={toggleActive} />
              {row.role === 'ADVOCATE' && <Button small title="Make admin" onPress={() => { set('role')('ADMIN'); setConfirming(true) }} />}
              <Button small kind="danger" icon="trash" title={associate ? 'Remove account' : 'Delete account'} onPress={() => onRemove(row)} />
            </ButtonRow>
          </Card>
        </>
      )}
      {confirming && <PasswordPrompt danger={false} title={`Make ${row.name || 'this advocate'} an administrator?`} message="They get full access to this console and stop being an advocate: their advocate code is removed and their plan no longer applies. Enter your own password to confirm." confirmLabel="Make administrator" onConfirm={save} onClose={() => { setConfirming(false); set('role')(row.role) }} />}
      {log && <LoginLogSheet user={row} onClose={() => setLog(false)} />}
    </Editor>
  )
}

export default function Users({ refreshKey }) {
  const { currentUser, addToast } = useApp()
  const data = useRecords(() => api.admin.users.list(), 'Could not load the accounts', [refreshKey])
  const { rows: plans } = useRecords(() => api.admin.plans.list(), 'Could not load the plans', [refreshKey])
  const [search, setSearch] = useSessionState('admin_users_search', '')
  const [role, setRole] = usePersistedState('admin_users_role', 'ALL')
  const [editing, setEditing] = useState(null)
  const [removing, setRemoving] = useState(null)
  const counts = useMemo(() => data.rows.reduce((m, u) => { if (u.role === 'ASSOCIATE' && u.advocateId != null) m.set(u.advocateId, (m.get(u.advocateId) || 0) + 1); return m }, new Map()), [data.rows])
  const q = search.trim().toLowerCase()
  const visible = data.rows.filter(u => (role === 'ALL' || u.role === role) && (!q || [u.name, u.email, u.phone, u.barNo, u.advocateName, u.chamber, u.specialization, u.planCode, u.role].some(v => String(v || '').toLowerCase().includes(q))))
  function planText(u) {
    const plan = plans.find(p => p.code === (u.planCode || 'FREE'))
    const limit = u.associateLimit ?? plan?.associateLimit
    return `${plan?.name || u.planCode || 'Free'}${limit == null ? '' : ` · ${counts.get(u.id) || 0}/${limit < 0 ? '∞' : limit} associates${u.associateLimit != null ? ' (custom)' : ''}`}`
  }
  const removal = removing && {
    title: removing.role === 'ASSOCIATE' ? 'Remove account?' : 'Delete account?', confirmLabel: removing.role === 'ASSOCIATE' ? 'Remove' : 'Delete permanently',
    message: `${removing.role === 'ASSOCIATE' ? `Remove ${removing.name}? They lose access immediately. Nothing is deleted from ${removing.advocateName || 'the advocate'}'s practice.`
      : removing.role === 'ADVOCATE' ? `Delete ${removing.name}? Every case, client, task and document owned by this advocate${counts.get(removing.id) ? `, and their ${counts.get(removing.id)} associate account(s),` : ''} will also be removed.` : `Delete ${removing.name}?`} This cannot be undone.`,
  }
  return (
    <>
      <Toolbar add="New advocate" onAdd={() => setEditing({})} search={search} onSearch={setSearch} placeholder="Search accounts"><Chips filter options={ROLES.map(([value, label]) => ({ value, label }))} value={role} onChange={setRole} /></Toolbar>
      <Records data={data} items={visible} resetKey={`${search}|${role}`} noun="account" renderItem={u => (
        <Record key={u.id} label={`Open ${u.name}`} onPress={() => (u.id === currentUser?.id ? router.push('/admin/profile') : setEditing({ row: u }))} title={u.name} note={u.email}
          badges={<Badge label={roleLabel(u.role)} color={ROLE_COLORS[u.role]} />} rows={[{ label: 'Bar no.', value: u.barNo }, { label: 'Works with', value: u.role === 'ASSOCIATE' ? u.advocateName || '—' : '' }, { label: 'Plan', value: u.role === 'ADVOCATE' ? planText(u) : '', wide: true }, { label: 'Status', value: u.active === false ? (u.selfDeactivated ? 'Deactivated by user' : 'Disabled') : 'Active' }]} />
      )} />
      {editing && <UserEditor key={editing.row?.id || 'new'} row={editing.row} users={data.rows} plans={plans} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); data.load(true) }} onRemove={setRemoving} />}
      {!!removal && <PasswordPrompt {...removal} onClose={() => setRemoving(null)} onConfirm={async password => { await api.admin.users.remove(removing.id, password); addToast(removing.role === 'ASSOCIATE' ? 'Removed' : 'Deleted'); setEditing(e => (e?.row?.id === removing.id ? null : e)); data.load(true) }} />}
    </>
  )
}
