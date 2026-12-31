import { useEffect, useMemo, useRef, useState } from 'react'
import { View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useApp } from '../../context/AppContext'
import { downloadFile, releaseFile, saveBase64 } from '../../platform/files'
import { printFile } from '../../platform/print'
import { legalForms } from '../../services/api'
import { DetailBar } from '../../shell/TopBar'
import { getErrorMessage } from '../../utils/errorMessages'
import { buildFillValues, getFormFields } from '../../utils/legalForms'
import { Button, Loading, makeStyles, Notice, Row, Select } from '../../ui'
import PdfView from '../../ui/PdfView'

const useStyles = makeStyles(c => ({
  page: { flex: 1, backgroundColor: c.bg },
  tools: { padding: 14, gap: 10, borderBottomWidth: 1, borderBottomColor: c.line, backgroundColor: c.surface },
  foot: { paddingHorizontal: 14, paddingTop: 11, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.surface },
}))

const names = c => [c.clientName, ...(c.additionalClients || []).map(x => x?.name)].filter(Boolean).join(', ')

export default function FillFormScreen() {
  const s = useStyles()
  const insets = useSafeAreaInsets()
  const { formId, caseId: first } = useLocalSearchParams()
  const { cases, addToast } = useApp()
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [caseId, setCaseId] = useState('')
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(true)
  const [working, setWorking] = useState('')
  const viewer = useRef(null)
  const seq = useRef(0)
  const current = useRef('')
  const started = useRef(false)
  const formats = useMemo(() => (form ? Object.fromEntries(getFormFields(form).filter(f => f.type === 'date').map(f => [f.name, f.dateFormat || 'dd/mm/yyyy'])) : {}), [form])

  useEffect(() => {
    let live = true
    legalForms.list().then(list => {
      if (!live) return
      const hit = (Array.isArray(list) ? list : []).find(f => String(f.id) === String(formId))
      if (hit) setForm(hit)
      else { setError('This form could not be found.'); setBusy(false) }
    }).catch(e => { if (live) { setError(getErrorMessage(e, 'Unable to load the form.')); setBusy(false) } })
    return () => { live = false }
  }, [formId])
  useEffect(() => () => { seq.current = -1; releaseFile(current.current) }, [])

  async function choose(id) {
    const ticket = ++seq.current
    setCaseId(id)
    setError('')
    setBusy(true)
    try {
      const match = id && cases.find(c => String(c.id) === String(id))
      const next = match ? await legalForms.fillBlob(formId, buildFillValues(form, match)) : await legalForms.previewBlob(formId)
      if (ticket !== seq.current) { releaseFile(next); return }
      const old = current.current
      current.current = next
      setUrl(next)
      if (old) releaseFile(old)
    } catch (e) {
      if (ticket === seq.current) setError(getErrorMessage(e, id ? 'Could not fill the form.' : 'Could not open the form.'))
    } finally {
      if (ticket === seq.current) setBusy(false)
    }
  }
  useEffect(() => {
    if (!form || started.current) return
    started.current = true
    choose(first && cases.some(c => String(c.id) === String(first)) ? String(first) : '')
  }, [form])

  async function finish(key, work, problem) {
    setWorking(key)
    try {
      const data = await viewer.current?.save()
      const file = data ? await saveBase64(data, `${form.name} (filled).pdf`, 'application/pdf') : url
      await work(file)
    } catch (e) {
      addToast(getErrorMessage(e, problem), 'error')
    } finally {
      setWorking('')
    }
  }
  const options = useMemo(() => cases.map(c => ({ value: String(c.id), label: c.title || 'Case', note: [c.caseNo, names(c), c.firNo && `FIR ${c.firNo}`, c.policeStation && `PS ${c.policeStation}`].filter(Boolean).join(' • ') })), [cases])
  return (
    <View style={s.page}>
      <DetailBar title={form?.name || 'Legal form'} />
      <View style={s.tools}>
        <Select label="Fill from case" searchable clearable disabled={!form} value={caseId} onChange={choose} options={options} placeholder="Search a case by title, client or number" hint="Tap any field on the page to type in it." />
        {!!error && <Notice tone="error">{error}</Notice>}
      </View>
      <View style={{ flex: 1 }}>
        {!!url && <PdfView key={url} ref={viewer} uri={url} forms dateFormats={formats} onError={e => setError(getErrorMessage(e, 'Could not show the form.'))} />}
        {busy && !url && <Loading text="Loading form…" />}
      </View>
      <View style={[s.foot, { paddingBottom: insets.bottom + 11 }]}>
        <Row>
          <Button fill icon="download" title="Download" disabled={!url} busy={working === 'save'} onPress={() => finish('save', async f => { if (await downloadFile(f, `${form.name} (filled).pdf`)) addToast('Form saved') }, 'Could not download the form.')} />
          <Button fill kind="gold" icon="print" title="Print" disabled={!url} busy={working === 'print'} onPress={() => finish('print', printFile, 'Could not print the form.')} />
        </Row>
      </View>
    </View>
  )
}
