import { View } from 'react-native'
import { isDisposed, statusText } from '../../components/misc/miscUtils'
import { formatTime, isMediationDisposed, mediationStatusText } from '../../components/mediation/mediationUtils'
import { caseCourtParts } from '../../constants/courts'
import { MEDIATION_FAILED, MEDIATION_SETTLED, MISC_ALLOWED, MISC_DISALLOWED, MISC_WITHDRAWN } from '../../constants/data'
import useClockTick from '../../hooks/useClockTick'
import { formatDisplayDate, hearingBoxPhase, hearingCountdown } from '../../utils/dateUtils'
import { Badge, Card, CardIds, CardTitle, Divider, InfoGrid, radius, readable, useColors } from '../../ui'
import { HearingBox, NextHearingBox } from '../cases/HearingBits'

export const TINTS = { pending: '#0B7A75', disposed: '#C62828', [MISC_ALLOWED]: '#E67E22', [MISC_DISALLOWED]: '#6b7385', [MISC_WITHDRAWN]: '#7E57C2', [MEDIATION_SETTLED]: '#2E7D32', [MEDIATION_FAILED]: '#E67E22' }
export const applicationTint = a => (isDisposed(a) ? TINTS[a.disposalOutcome] || TINTS.disposed : TINTS.pending)
export const mediationTint = m => (isMediationDisposed(m) ? TINTS[m.disposalOutcome] || TINTS.disposed : TINTS.pending)

export function ApplicationCard({ app: a, onOpen, onUpdate }) {
  const colors = useColors()
  const now = useClockTick()
  const { district, court } = caseCourtParts({ court: a.court, district: a.district })
  const disposed = isDisposed(a)
  const listed = a.portalSynced && a.causeListNo != null && a.listingDate === a.hearingDate
  return (
    <Card nested onPress={() => onOpen(a.id)} style={{ borderRadius: radius.card }}>
      <Badge dot label={statusText(a)} color={applicationTint(a)} />
      <CardTitle accent={readable(applicationTint(a), colors)} onPress={() => onOpen(a.id)}>{a.applicationType}</CardTitle>
      <CardIds caseNo={a.caseNo} cnrNo={a.cnrNo} />
      <Divider />
      <InfoGrid blanks columns={2} rows={[
        { label: 'Case', value: a.caseTitle, wide: true }, { label: 'File No', value: a.fileNo }, { label: 'Filing Date', value: a.filingDate ? formatDisplayDate(a.filingDate) : '' },
        { label: 'Client', value: a.clientName }, { label: 'Court', value: court }, { label: 'District', value: district }, { label: 'Court No', value: a.courtNo },
        listed && { label: 'Cause List No', value: a.causeListNo },
      ]} />
      <View style={{ flexGrow: 1, justifyContent: 'flex-end' }}>
        {disposed ? <HearingBox quiet label="Disposed Off" value={a.disposedOn ? formatDisplayDate(a.disposedOn) : 'Date not recorded'} />
          : !a.hearingDate ? <HearingBox quiet label="Next Hearing" value="Not scheduled" />
            : !a.portalSynced && hearingBoxPhase(a.hearingDate, now) === 'expired' ? <HearingBox quiet label="Last Hearing" value={formatDisplayDate(a.hearingDate)} />
              : <NextHearingBox date={a.hearingDate} onRefresh={a.portalSynced ? () => onUpdate(a) : undefined} />}
      </View>
    </Card>
  )
}

export function MediationCard({ mediation: m, onOpen }) {
  const colors = useColors()
  const { district, court } = caseCourtParts({ court: m.court, district: m.district })
  const disposed = isMediationDisposed(m)
  const count = m.hearingDate ? hearingCountdown(m.hearingDate) : null
  return (
    <Card onPress={() => onOpen(m.id)} style={{ borderRadius: radius.card }} label={m.title}>
      <Badge dot label={mediationStatusText(m)} color={mediationTint(m)} />
      <CardTitle accent={readable(mediationTint(m), colors)}>{m.title}</CardTitle>
      <CardIds caseNo={m.caseNo} />
      <Divider />
      <InfoGrid blanks columns={2} rows={[
        { label: 'Case', value: m.caseTitle || 'Not linked', wide: true }, { label: 'Client', value: m.clientName }, { label: 'Mediator', value: m.mediatorName }, { label: 'Court', value: court }, { label: 'District', value: district },
      ]} />
      {(disposed || !m.hearingDate) && <HearingBox quiet label={disposed ? 'Disposed Off' : 'Next Mediation'} value={disposed ? (m.disposedOn ? formatDisplayDate(m.disposedOn) : 'Date not recorded') : 'Not scheduled'} />}
      {!disposed && !!m.hearingDate && (
        <HearingBox label="Next Mediation" value={[formatDisplayDate(m.hearingDate), formatTime(m.hearingTime)].filter(Boolean).join(', ')}
          note={count && (count.tone === 'past' ? 'Update due' : count.text)} tone={count?.tone === 'past' ? colors.critical : count?.tone === 'soon' ? colors.sunday : colors.muted} />
      )}
    </Card>
  )
}
