import { useEffect, useMemo, useState } from 'react'
import { View } from 'react-native'
import { CLIENT_DOCUMENT_TYPES, DOCUMENT_TYPES, EVIDENCE_CATEGORIES } from '../../constants/data'
import { formatFileSize } from '../../constants/contact'
import { useApp } from '../../context/AppContext'
import { documentTypeLabel } from '../../utils/documentUtils'
import { Button, Card, Icon, Input, makeStyles, Notice, Press, Row, SearchBar, Select, Sheet, Text, useColors } from '../../ui'
import useFilePicker from './useFilePicker'

const MAX = 50 * 1024 * 1024
const useStyles = makeStyles(c => ({
  drop: { borderWidth: 1.6, borderStyle: 'dashed', borderColor: c.gold, borderRadius: 16, backgroundColor: c.goldTint, alignItems: 'center', gap: 6, padding: 24 },
}))

function FileDrop({ file, onFile, hint = 'PDF, DOCX, JPG, PNG (max 50MB)', icon = 'folder' }) {
  const s = useStyles()
  const c = useColors()
  const { addToast } = useApp()
  const picker = useFilePicker({ onPick: ([picked]) => { if (picked.size > MAX) addToast('That file is larger than 50 MB', 'error'); else onFile(picked) } })
  return (
    <>
      <Press style={s.drop} onPress={picker.open} label={file ? `Selected ${file.name}, tap to change` : 'Select a file'}>
        <Icon name={file ? 'check' : icon} size={30} color={c.goldText} />
        <Text variant="strong" center>{file ? file.name : 'Tap to select a file or take a photo'}</Text>
        <Text variant="small" center>{file ? `${file.size ? `${formatFileSize(file.size)} · ` : ''}Tap to change` : hint}</Text>
      </Press>
      {picker.sheet}
    </>
  )
}

function UploadSheet({ title, note, onClose, fileRef, name, setName, ready, onUpload, children, hint, icon }) {
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => () => { fileRef.current = null }, [fileRef])
  function choose(picked) {
    fileRef.current = { files: [picked] }
    setFile(picked)
    setName(picked.name)
  }
  async function upload() { setBusy(true); try { await onUpload() } finally { setBusy(false) } }
  return (
    <Sheet title={title} onClose={onClose} footer={<><Button fill title="Cancel" onPress={onClose} /><Button fill kind="gold" title="Upload" busy={busy} disabled={!file || !name.trim() || !ready} onPress={upload} /></>}>
      {!!note && <Text variant="small">{note}</Text>}
      {children}
      <FileDrop file={file} onFile={choose} hint={hint} icon={icon} />
      {file && <Input label="Name shown in your list" required value={name} onChange={setName} maxLength={255} />}
    </Sheet>
  )
}

function CaseDoc() {
  const { setUploadDocCaseId, docName, setDocName, docType, setDocType, fileRef, handleUploadDoc } = useApp()
  const close = () => { setUploadDocCaseId(null); setDocName(''); setDocType('') }
  return (
    <UploadSheet title="Upload Document" onClose={close} fileRef={fileRef} name={docName} setName={setDocName} ready={!!docType} onUpload={handleUploadDoc}>
      <Select label="Document Type" required value={docType} onChange={setDocType} options={DOCUMENT_TYPES} placeholder="Select document type" />
    </UploadSheet>
  )
}

const MANUAL = 'Other (Type Manually)'

function ClientDoc() {
  const { setUploadDocClientId, clientDocName, setClientDocName, clientDocType, setClientDocType, clientDocTypeCustom, setClientDocTypeCustom, clientFileRef, handleUploadClientDoc } = useApp()
  const close = () => { setUploadDocClientId(null); setClientDocName(''); setClientDocType(''); setClientDocTypeCustom('') }
  return (
    <UploadSheet title="Upload Client Document" note="General-purpose document for this client — not linked to a specific case." onClose={close} fileRef={clientFileRef} name={clientDocName} setName={setClientDocName}
      ready={!!clientDocType && (clientDocType !== MANUAL || !!clientDocTypeCustom.trim())} onUpload={handleUploadClientDoc}>
      <Select label="Document Type" required value={clientDocType} onChange={setClientDocType} options={CLIENT_DOCUMENT_TYPES} placeholder="Select document type" />
      {clientDocType === MANUAL && <Input label="Specify Type" required value={clientDocTypeCustom} onChange={setClientDocTypeCustom} placeholder="Type the document name…" />}
    </UploadSheet>
  )
}

function AdvocateDoc() {
  const { setUploadDocAdvocate, advocateDocName, setAdvocateDocName, advocateFileRef, handleUploadAdvocateDoc } = useApp()
  const close = () => { setUploadDocAdvocate(false); setAdvocateDocName('') }
  return <UploadSheet title="Upload Advocate Document" note="Your own document — not linked to any case or client." hint="Any document file (max 50MB)" onClose={close} fileRef={advocateFileRef} name={advocateDocName} setName={setAdvocateDocName} ready onUpload={handleUploadAdvocateDoc} />
}

function Evidence() {
  const { cases, clients, setShowUploadEvidence, evidenceCategory: category, setEvidenceCategory, evidenceTargetId: target, setEvidenceTargetId, evidenceName, setEvidenceName, evidenceFileRef, handleUploadEvidence } = useApp()
  const [search, setSearch] = useState('')
  const client = category === 'Client'
  const list = client ? clients : cases
  const nameOf = o => (client ? o.name : o.title || o.caseNo || `Case #${o.id}`)
  const owner = o => o.clientName || clients.find(x => Number(x.id) === Number(o.clientId))?.name || ''
  const chosen = target && list.find(o => Number(o.id) === Number(target))
  const matches = useMemo(() => {
    const q = search.trim().toLowerCase()
    return q ? list.filter(o => [nameOf(o), !client && o.caseNo, !client && owner(o)].some(v => String(v || '').toLowerCase().includes(q))).slice(0, 8) : []
  }, [search, list, client])
  const close = () => { setShowUploadEvidence(false); setEvidenceCategory(''); setEvidenceTargetId(null); setEvidenceName('') }
  return (
    <UploadSheet title="Upload Evidence" icon="film" hint="Any file type (max 50MB)" note="Upload any file as evidence. Evidence is filed under a case or client, never under an advocate." onClose={close} fileRef={evidenceFileRef} name={evidenceName} setName={setEvidenceName}
      ready={!!category && !!target} onUpload={handleUploadEvidence}>
      <Select label="Category" required value={category} onChange={v => { setEvidenceCategory(v); setEvidenceTargetId(null) }} options={EVIDENCE_CATEGORIES} placeholder="Select category" />
      {!!category && (chosen ? (
        <Notice tone="gold" icon="target" action="Change" onAction={() => setEvidenceTargetId(null)}>{`Filing under: ${category} — ${nameOf(chosen)}`}</Notice>
      ) : (
        <>
          <SearchBar value={search} onChange={setSearch} placeholder={client ? 'Type to search a client…' : 'Type to search a case, number or client…'} />
          {!!search.trim() && !matches.length && <Text variant="small">No {client ? 'client' : 'case'} matches "{search}".</Text>}
          {matches.map(o => <Card key={o.id} onPress={() => { setEvidenceTargetId(o.id); setSearch('') }} label={nameOf(o)}><Text variant="strong">{nameOf(o)}</Text>{!client && <Text variant="small">{[o.caseNo, owner(o)].filter(Boolean).join(' • ')}</Text>}</Card>)}
        </>
      ))}
    </UploadSheet>
  )
}

function Rename({ doc }) {
  const { setRenameDocTarget, handleRenameDocument } = useApp()
  const [name, setName] = useState(doc.name || '')
  const [saving, setSaving] = useState(false)
  const close = () => setRenameDocTarget(null)
  async function save() {
    setSaving(true)
    const ok = await handleRenameDocument(doc, name)
    setSaving(false)
    if (ok) close()
  }
  return (
    <Sheet title="Rename document" onClose={close} footer={<><Button fill title="Cancel" onPress={close} /><Button fill kind="gold" title="Save name" busy={saving} disabled={!name.trim() || name.trim() === String(doc.name || '').trim()} onPress={save} /></>}>
      {!!doc.fileName && <Row><Icon name="file" /><View style={{ flex: 1 }}><Text variant="small">Original file</Text><Text variant="strong">{doc.fileName}</Text></View></Row>}
      <Text variant="small">{[documentTypeLabel(doc), doc.size, doc.date && `Uploaded ${String(doc.date).slice(0, 10)}`].filter(Boolean).join(' • ')}</Text>
      <Input label="Name shown in your list" required value={name} onChange={setName} maxLength={255} autoFocus selectTextOnFocus />
    </Sheet>
  )
}

export default function UploadSheets() {
  const { uploadDocCaseId, uploadDocClientId, uploadDocAdvocate, showUploadEvidence, renameDocTarget } = useApp()
  return (
    <>
      {uploadDocCaseId != null && <CaseDoc key={uploadDocCaseId} />}
      {uploadDocClientId != null && <ClientDoc key={uploadDocClientId} />}
      {uploadDocAdvocate && <AdvocateDoc />}
      {showUploadEvidence && <Evidence />}
      {renameDocTarget && <Rename key={renameDocTarget.id} doc={renameDocTarget} />}
    </>
  )
}
