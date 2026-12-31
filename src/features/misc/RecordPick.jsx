import { useMemo } from 'react'
import { useApp } from '../../context/AppContext'
import { Select } from '../../ui'

const CLOSED = ['Decided', 'Withdrawn']

export function CasePick({ value, onChange, label = 'Case', required, hint, disabled }) {
  const { cases } = useApp()
  const options = useMemo(() => [...cases].sort((a, b) => CLOSED.includes(a.status) - CLOSED.includes(b.status))
    .map(c => ({ value: Number(c.id), label: c.title || c.caseNo || `Case #${c.id}`, note: [c.caseNo, c.clientName].filter(Boolean).join(' • ') })), [cases])
  return <Select label={label} required={required} searchable clearable disabled={disabled} value={value} options={options} placeholder="Search by case title or number" title="Choose a case" hint={hint || (options.length ? '' : 'You have no cases yet.')} onChange={v => onChange(v === '' ? null : Number(v))} />
}

export function ClientPick({ value, onChange, required }) {
  const { clients } = useApp()
  const options = useMemo(() => [...clients].sort((a, b) => Number(b.id) - Number(a.id)).map(c => ({ value: Number(c.id), label: c.name, note: [c.email, c.whatsappPhone].filter(Boolean).join(' • ') || 'No contact details' })), [clients])
  return <Select label="Client" required={required} searchable clearable value={value} options={options} placeholder="Search client by name, email or phone" title="Choose a client" onChange={v => onChange(v === '' ? null : Number(v))} />
}
