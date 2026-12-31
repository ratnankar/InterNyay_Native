import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { useApp } from '../../context/AppContext'
import usePersistedState from '../../hooks/usePersistedState'
import useSeeMore from '../../hooks/useSeeMore'
import useSessionState from '../../hooks/useSessionState'
import { caseTypeLabel } from '../../utils/caseClassification'
import { isEvidenceDocument, isMiscDocument, isOrderDocument } from '../../utils/documentUtils'
import { plural } from '../../utils/text'
import { Bar, Button, Card, Columns, Empty, Icon, PageHeader, Row, Screen, SearchBar, Section, SeeMore, Segmented, Select, Sheet, Skeleton, Text, useColors } from '../../ui'
import DocRow from './DocRow'
import MiscDocs from './MiscDocs'

const SOURCES = [['Case Documents', 'Case', 'Find, preview and manage every document filed against your cases'], ['Client Documents', 'Client', 'Keep your clients’ IDs, agreements and papers organised in one place'], ['Advocate Documents', 'Advocate', 'Your own certificates, templates and professional papers, always at hand']]
const SORTS = [{ value: 'date', label: 'Newest First' }, { value: 'oldest', label: 'Oldest First' }, { value: 'name', label: 'Name A–Z' }]
const dateOf = d => String(d.date || d.uploadedAt || '')
const lower = v => String(v || '').toLowerCase()
const COMPARE = { name: (a, b) => lower(a.name).localeCompare(lower(b.name)), oldest: (a, b) => dateOf(a).localeCompare(dateOf(b)), date: (a, b) => dateOf(b).localeCompare(dateOf(a)) }
const plain = d => !isEvidenceDocument(d) && !isOrderDocument(d)

function buildGroups({ owners, sort, q, docText, describe, keepEmpty }) {
  const groups = owners.map(o => {
    const all = o.documents || []
    const head = describe(o)
    const docs = all.filter(plain).filter(d => !q || lower(d.name).includes(q) || docText(o).some(v => lower(v).includes(q))).sort(COMPARE[sort])
    return { ...head, id: o.id, docs, evidence: all.filter(isEvidenceDocument).sort(COMPARE.date), first: docs[0] }
  }).filter(g => g.docs.length || (!q && (keepEmpty || g.evidence.length)))
  const filled = groups.filter(g => g.first).sort((a, b) => COMPARE[sort](a.first, b.first))
  return [...filled, ...groups.filter(g => !g.first)]
}

function UploadSearch({ client, onClose }) {
  const { cases, clients, setUploadDocCaseId, setUploadDocClientId } = useApp()
  const [search, setSearch] = useState('')
  const q = search.trim().toLowerCase()
  const word = client ? 'client' : 'case'
  const matches = (client ? clients.filter(x => lower(x.name).includes(q)) : cases.filter(x => [x.title, x.caseNo, x.clientName].some(v => lower(v).includes(q)))).slice(0, 25)
  const choose = x => { onClose(); if (client) setUploadDocClientId(x.id); else setUploadDocCaseId(x.id) }
  return (
    <Sheet title="Upload Document" subtitle={`Choose the ${word} you want to upload a document for`} tall onClose={onClose}>
      <SearchBar autoFocus value={search} onChange={setSearch} placeholder={`Search a ${word}…`} />
      {!!q && matches.length === 0 && <Text>No {word} matches “{search}”.</Text>}
      {matches.map(x => (
        <Card key={x.id} onPress={() => choose(x)} label={x.name || x.title}>
          <Row><Icon name={client ? 'user' : 'folder'} /><View style={{ flex: 1 }}><Text variant="strong">{x.name || x.title}</Text><Text variant="small">{client ? 'Client' : [x.caseNo, x.clientName].filter(Boolean).join(' • ') || 'Case'}</Text></View><Icon name="upload" /></Row>
        </Card>
      ))}
    </Sheet>
  )
}

function Group({ g, client, open, onToggle }) {
  const c = useColors()
  const { setUploadDocCaseId, setUploadDocClientId, setEvidenceCategory, setEvidenceTargetId, setShowUploadEvidence, handleDeleteDocument, handleDeleteClientDocument } = useApp()
  const remove = d => (client ? handleDeleteClientDocument(g.id, d.id) : handleDeleteDocument(g.id, d.id))
  const row = d => <DocRow key={d.id} doc={d} flat onDelete={remove} />
  const own = g.docs.filter(d => !isMiscDocument(d))
  function evidence() { setEvidenceCategory(client ? 'Client' : 'Case'); setEvidenceTargetId(Number(g.id)); setShowUploadEvidence(true) }
  return (
    <Section icon={client ? 'user' : 'folder'} title={g.title} summary={g.note} note={[plural(g.docs.length, 'file'), g.evidence.length > 0 && `${g.evidence.length} evidence`, g.kind].filter(Boolean).join(' • ')} open={open} onToggle={onToggle}>
      <Row gap={8}>
        <Button fill small icon="plus" title="Document" onPress={() => (client ? setUploadDocClientId(Number(g.id)) : setUploadDocCaseId(Number(g.id)))} />
        <Button fill small icon="film" title="Evidence" onPress={evidence} />
      </Row>
      {g.docs.length === 0 && <Text color={c.muted}>No documents uploaded yet.</Text>}
      {own.map(row)}
      {!client && <MiscDocs docs={g.docs.filter(isMiscDocument)} renderRow={row} />}
      {g.evidence.length > 0 && <Text variant="label">Evidence ({g.evidence.length})</Text>}
      {g.evidence.map(row)}
    </Section>
  )
}

function Groups({ client }) {
  const { cases, clients, dataLoaded } = useApp()
  const store = client ? 'clients' : 'cases'
  const [search, setSearch] = useSessionState(client ? 'documents_client_search' : 'documents_search', '')
  const [sort, setSort] = usePersistedState(client ? 'client_documents_sort' : 'documents_sort', 'date', SORTS.map(s => s.value))
  const [open, setOpen] = useSessionState(`documents_open_${store}`, {})
  const q = search.trim().toLowerCase()
  const names = useMemo(() => new Map(clients.map(x => [Number(x.id), x.name])), [clients])
  const groups = useMemo(() => {
    if (client) return buildGroups({ owners: clients, sort, q, docText: x => [x.name], describe: x => ({ title: x.name || 'Unknown Client' }), keepEmpty: false })
    const owner = x => x.clientName || names.get(Number(x.clientId)) || 'Unknown'
    return buildGroups({ owners: cases, sort, q, docText: x => [x.title, x.caseNo, owner(x)], describe: x => ({ title: x.title || 'Unknown Case', note: [x.caseNo, owner(x)].filter(Boolean).join(' • '), kind: caseTypeLabel(x) }), keepEmpty: true })
  }, [client, cases, clients, names, sort, q])
  const { visible, remaining, showMore } = useSeeMore(groups, `${client}|${q}|${sort}`, 12)
  const any = (client ? clients : cases).some(o => (o.documents || []).some(plain))
  const isOpen = id => open[id] ?? !!q
  return (
    <>
      <Bar sizes={[2, 1]}>
        <SearchBar value={search} onChange={setSearch} placeholder={client ? 'Search by file name or client' : 'Search by file, case, client or case number'} />
        <Select compact title="Sort by" icon="list" value={sort} onChange={setSort} options={SORTS} />
      </Bar>
      {!dataLoaded && groups.length === 0 && <Skeleton count={4} height={70} />}
      {dataLoaded && groups.length === 0 && <Empty icon="inbox" title={any ? 'No documents match your search' : client ? 'No client documents uploaded yet' : 'No documents uploaded yet'} note={any ? 'Try adjusting your search.' : client ? 'Open a client and upload a general-purpose document to get started.' : 'Open a case and upload documents to get started.'} action={any && q ? 'Clear search' : ''} onAction={() => setSearch('')} />}
      {visible.map(g => <Group key={g.id} g={g} client={client} open={isOpen(g.id)} onToggle={() => setOpen(o => ({ ...o, [g.id]: !isOpen(g.id) }))} />)}
      <SeeMore remaining={remaining} onPress={showMore} />
    </>
  )
}

function Own() {
  const { advocateDocs, handleDeleteAdvocateDoc } = useApp()
  const [search, setSearch] = useSessionState('documents_advocate_search', '')
  const q = search.trim().toLowerCase()
  const all = useMemo(() => (advocateDocs || []).filter(plain), [advocateDocs])
  const rows = useMemo(() => all.filter(d => !q || lower(d.name).includes(q) || lower(d.type).includes(q)).sort(COMPARE.date), [all, q])
  const { visible, remaining, showMore } = useSeeMore(rows, q, 25)
  return (
    <>
      <SearchBar value={search} onChange={setSearch} placeholder="Search by file name or type" />
      {rows.length === 0 && <Empty icon="inbox" title={all.length ? 'No documents match your search' : 'No advocate documents uploaded yet'} note={all.length ? 'Try adjusting your search.' : 'Upload a personal document — not linked to any case or client — to get started.'} action={all.length ? 'Clear search' : ''} onAction={() => setSearch('')} />}
      <Columns>{visible.map(d => <DocRow key={d.id} doc={d} onDelete={() => handleDeleteAdvocateDoc(d.id)} />)}</Columns>
      <SeeMore remaining={remaining} onPress={showMore} />
    </>
  )
}

export default function Documents() {
  const { setUploadDocAdvocate, setShowUploadEvidence, setEvidenceCategory } = useApp()
  const [source, setSource] = usePersistedState('documents_source', 'Case Documents', SOURCES.map(s => s[0]))
  const [picking, setPicking] = useState(false)
  const advocate = source === 'Advocate Documents'
  const client = source === 'Client Documents'
  return (
    <Screen form>
      <PageHeader title="Documents" subtitle={SOURCES.find(s => s[0] === source)[2]}>
        <Button kind="gold" icon="upload" title="Upload Document" onPress={() => (advocate ? setUploadDocAdvocate(true) : setPicking(true))} />
        {!advocate && <Button icon="film" title="Evidence" onPress={() => { setEvidenceCategory(client ? 'Client' : 'Case'); setShowUploadEvidence(true) }} />}
      </PageHeader>
      <Segmented options={SOURCES.map(([value, label]) => ({ value, label }))} value={source} onChange={setSource} />
      {advocate ? <Own /> : <Groups key={source} client={client} />}
      {picking && <UploadSearch client={client} onClose={() => setPicking(false)} />}
    </Screen>
  )
}
