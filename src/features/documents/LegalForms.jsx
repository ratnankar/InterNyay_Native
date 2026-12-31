import { useCallback, useEffect, useState } from 'react'
import { router } from 'expo-router'
import { useApp } from '../../context/AppContext'
import { legalForms } from '../../services/api'
import { getErrorMessage } from '../../utils/errorMessages'
import { getFormFields } from '../../utils/legalForms'
import { Button, ButtonRow, Card, Columns, Empty, Notice, PageHeader, Screen, SearchBar, Skeleton, Text, Toolbar } from '../../ui'

export default function LegalForms() {
  const { setDocPreview } = useApp()
  const [forms, setForms] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [search, setSearch] = useState('')
  const load = useCallback(async () => {
    setError('')
    try { const r = await legalForms.list(); setForms(Array.isArray(r) ? r : []) } catch (e) { setForms([]); setError(getErrorMessage(e, 'We could not load the legal forms. Please try again.')) } finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])
  async function run(key, work, problem) {
    setError('')
    setBusy(key)
    try { await work() } catch (e) { setError(getErrorMessage(e, problem)) } finally { setBusy('') }
  }
  const q = search.trim().toLowerCase()
  const shown = q ? forms.filter(f => `${f.name || ''} ${f.description || ''}`.toLowerCase().includes(q)) : forms
  return (
    <Screen onRefresh={load}>
      <PageHeader title="Legal Forms" subtitle={loading ? 'Official court forms' : `${forms.length} official court forms — open, download or auto-fill from your cases`} />
      {!!error && <Notice tone="error" action={forms.length ? '' : 'Try again'} onAction={load}>{error}</Notice>}
      {forms.length > 0 && <Toolbar><SearchBar value={search} onChange={setSearch} placeholder="Search forms by name or description" /></Toolbar>}
      {loading && <Skeleton count={4} height={130} />}
      {!loading && !error && shown.length === 0 && <Empty icon="file" title={forms.length ? 'No forms match your search.' : 'No legal forms are available yet.'} />}
      <Columns>
        {shown.map(f => (
          <Card key={f.id} style={{ borderRadius: 13 }}>
            <Text variant="heading" style={{ fontSize: 14.5 }}>{f.name}</Text>
            {!!f.description?.trim() && <Text variant="small">{f.description.trim()}</Text>}
            {!!f.fillable && getFormFields(f).length > 0 && <Button kind="gold" icon="sign" title="Auto fill" onPress={() => router.push(`/forms/fill/${f.id}`)} />}
            <ButtonRow style={{ flexGrow: 1, alignItems: 'flex-end' }}>
              <Button fill small title="Open" busy={busy === `o${f.id}`} onPress={() => run(`o${f.id}`, async () => setDocPreview({ url: await legalForms.previewBlob(f.id, true), title: f.name || 'Legal Form', fileName: `${f.name || 'legal-form'}.pdf` }), 'We could not open this form. Please try again.')} />
              <Button fill small title="Download" busy={busy === `d${f.id}`} onPress={() => run(`d${f.id}`, () => legalForms.download(f.id, f.name), 'We could not download this form. Please try again.')} />
              <Button fill small title="Print" busy={busy === `p${f.id}`} onPress={() => run(`p${f.id}`, () => legalForms.print(f.id), 'We could not print this form. Please try again.')} />
            </ButtonRow>
          </Card>
        ))}
      </Columns>
    </Screen>
  )
}
