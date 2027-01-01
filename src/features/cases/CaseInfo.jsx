import { useState } from 'react'
import { View } from 'react-native'
import { useApp } from '../../context/AppContext'
import { PARTY_SIDES, SIDE_ACCUSED, SIDE_COMPLAINANT } from '../../constants/caseCatalog'
import { caseCourtParts, roomLabel, useCourts, stateOf } from '../../constants/courts'
import useLastHearingDate from '../../hooks/useLastHearingDate'
import { caseNatureOf } from '../../utils/caseClassification'
import { caseClientEntries, caseClientLabels } from '../../utils/caseClients'
import { nonClientsOf, opponentsOf, partySubText, partyText } from '../../utils/caseParties'
import { formatDisplayDate, isPastDate } from '../../utils/dateUtils'
import { formatCurrency } from '../../utils/formatUtils'
import { plural } from '../../utils/text'
import { Badge, Button, Divider, InfoGrid, LinkText, Row, Section, Text, useColors } from '../../ui'
import { HearingLink } from './HearingBits'

const day = v => (v ? formatDisplayDate(v) : '')

export function summaryRows(c) {
  const { district, court } = caseCourtParts(c)
  return [
    { label: 'File No', value: c.fileNo },
    { label: 'Filing Date', value: day(c.filingDate) },
    { label: 'Case Stage', value: c.caseStage },
    { label: 'Case Nature', value: caseNatureOf(c) },
    { label: 'Case Type', value: c.caseType },
    { label: 'Relief Sought', value: c.reliefSought },
    { label: 'Court', value: court },
    { label: 'District', value: district },
    { label: 'State', value: stateOf(c.court) },
    { label: 'Court No', value: c.courtNo },
    { label: 'Opposite Party', value: c.opposingParty },
    { label: 'Building', value: roomLabel(c), wide: true },
  ]
}

export function CaseFields({ caseItem: c, clients = [], hearing = null, showParties = true, withLastHearing = false, hearingDate = '', causeListAction = null }) {
  const colors = useColors()
  useCourts()
  const last = useLastHearingDate(c.id, withLastHearing, hearingDate)
  const { district, court } = caseCourtParts(c)
  const building = roomLabel(c)
  const names = caseClientLabels(c, clients)
  const relief = c.reliefSought || ''
  const type = c.caseType && c.caseType.toLowerCase() !== relief.toLowerCase() ? c.caseType : ''
  const isHearing = !!hearing
  const number = hearing?.causeListNo
  const judge = hearing?.judgeName || c.judgeName
  const vc = hearing?.vcLink || c.vcLink
  const vcRow = { label: 'VC Link', value: vc && !isPastDate(hearingDate) ? <HearingLink href={vc} /> : '', wide: true }
  const others = nonClientsOf(c).map(n => (n.subType ? `${n.name} (${n.subType})` : n.name))
  const opponents = opponentsOf(c)
  const rows = [
    !isHearing && { label: 'Case Nature', value: caseNatureOf(c) },
    { label: 'Relief Sought', value: relief },
    !isHearing && { label: 'Case Type', value: type },
    { label: 'Case No', value: c.caseNo || '—', always: true },
    ...(isHearing ? [
      { label: 'Court No', value: c.courtNo },
      { label: 'Building', value: building },
      causeListAction
        ? { label: 'Cause List No', always: true, value: <Row gap={4}><Text variant="strong">{number != null && number !== '' ? number : '—'}</Text>{causeListAction}</Row> }
        : { label: 'Cause List No', value: number },
      { label: 'Judge', value: judge },
      vcRow,
    ] : []),
    { label: 'File No', value: c.fileNo },
    { label: 'CNR No', value: c.cnrNo, mono: true },
    { label: 'Filing Date', value: day(c.filingDate) },
    { label: 'Registration Date', value: day(c.registrationDate) },
    { label: 'First Hearing', value: day(c.firstHearingDate) },
    withLastHearing && { label: 'Last Hearing', value: last === undefined ? ' ' : last ? formatDisplayDate(last) : '—', always: true },
    isHearing && { label: 'Status', value: c.status },
    { label: 'Case Stage', value: c.caseStage },
    { label: 'Acts & Sections', value: c.actsSections || c.firSection },
    { label: 'State', value: stateOf(c.court) },
    { label: 'District', value: district },
    { label: 'Court', value: court },
    ...(isHearing ? [] : [{ label: 'Court No', value: c.courtNo }, { label: 'Building', value: building }, { label: 'Judge', value: judge }, vcRow]),
    { label: 'Decision Date', value: day(c.decisionDate) },
    { label: 'Nature of Disposal', value: c.disposalNature || (c.status === 'Decided' ? 'Not recorded' : '') },
    { label: 'FIR No', value: c.firNo },
    { label: 'Police Station', value: c.policeStation },
    ...(showParties ? [
      { label: names.length > 1 ? 'Clients' : 'Client', value: names.join(', ') || '—', always: true, wide: names.length > 1 },
      { label: others.length > 1 ? 'Non-clients' : 'Non-client', value: others.join(', ') },
      ...(opponents.length > 1
        ? [{ label: 'Opposite Parties', value: opponents.map((o, i) => `${i + 1}. ${partyText(o)}`).join('\n'), wide: true }]
        : [
          { label: 'Opposite Party', value: opponents[0]?.name || c.opposingParty },
          { label: "Father's Name", value: opponents[0]?.fatherName },
          { label: 'Address', value: opponents[0]?.address, wide: true },
          { label: 'Phone', value: opponents[0]?.phone },
        ]),
    ] : []),
    c.description && { label: 'Description', value: <LinkText text={c.description} color={colors.text} />, wide: true },
  ].filter(Boolean)
  const cheque = [
    { label: 'Cheque No', value: c.chequeNo },
    { label: 'Cheque Date', value: day(c.chequeDate) },
    { label: 'Memo Date', value: day(c.memoDate) },
    { label: 'Bouncing Reason', value: c.bouncingReason },
    { label: 'Claim Amount', value: c.claimAmount != null && c.claimAmount !== '' ? formatCurrency(c.claimAmount) : '' },
    { label: 'Notice Date', value: day(c.noticeDate) },
  ].filter(r => r.value !== '' && r.value != null)
  return (
    <>
      <InfoGrid rows={rows} />
      {cheque.length > 0 && <><Divider /><Text variant="label">Cheque Dishonour Details (Sec 138 NI Act)</Text><InfoGrid rows={cheque} /></>}
    </>
  )
}

const sideLabel = side => PARTY_SIDES.find(s => s.value === side)?.label || ''

export function CaseParties({ caseItem: c, clients }) {
  const colors = useColors()
  const { startMarkAsClient } = useApp()
  const [marking, setMarking] = useState(null)
  const ours = c.clientSide === SIDE_ACCUSED ? SIDE_ACCUSED : SIDE_COMPLAINANT
  const theirs = ours === SIDE_ACCUSED ? SIDE_COMPLAINANT : SIDE_ACCUSED
  const entries = caseClientEntries(c, clients)
  const others = nonClientsOf(c)
  const listed = opponentsOf(c)
  const opponents = listed.length ? listed : c.opposingParty ? [{ name: c.opposingParty }] : []
  const summary = [entries.length && plural(entries.length, 'client', 'clients'), others.length && plural(others.length, 'non-client', 'non-clients')].filter(Boolean).join(' · ')
  return (
    <>
      {(entries.length > 0 || others.length > 0) && (
        <Section icon="user" title={sideLabel(ours)} summary={summary}>
          {entries.map(e => (
            <View key={`c-${e.id}`} style={{ gap: 3 }}>
              <Row wrap gap={7}><Text variant="strong">{e.name}</Text><Badge label="Client" color={colors.active} />{!!e.subType && <Badge label={e.subType} />}</Row>
              {!!e.phone && <Text variant="small">{e.phone}</Text>}
              {!!e.clientName && e.clientName !== e.name && <Text variant="small">Saved as {e.clientName} in your clients</Text>}
            </View>
          ))}
          {others.map(n => (
            <View key={n.id ?? n.name} style={{ gap: 6 }}>
              <Row wrap gap={7}><Text variant="strong">{n.name}</Text><Badge label="Non-client" />{!!n.subType && <Badge label={n.subType} />}</Row>
              <Text variant="small">{partySubText(n) || 'No other details'}</Text>
              <Button small title="Mark as client" busy={marking === n.name} onPress={async () => { setMarking(n.name); await startMarkAsClient(n, c.id); setMarking(null) }} style={{ alignSelf: 'flex-start' }} />
            </View>
          ))}
        </Section>
      )}
      {opponents.length > 0 && (
        <Section icon="user" title={sideLabel(theirs)} summary={plural(opponents.length, 'party', 'parties')}>
          {opponents.map((o, i) => (
            <View key={o.id ?? `${o.name}-${i}`} style={{ gap: 2 }}>
              <Text variant="strong">{o.name}</Text>
              {!!partySubText(o) && <Text variant="small">{partySubText(o)}</Text>}
              {!!o.address && <Text variant="small">{o.address}</Text>}
            </View>
          ))}
        </Section>
      )}
    </>
  )
}
