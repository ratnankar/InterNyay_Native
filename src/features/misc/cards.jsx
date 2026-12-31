import { View } from 'react-native'
import { isDisposed, statusText } from '../../components/misc/miscUtils'
import { formatTime, isMediationDisposed, mediationStatusText } from '../../components/mediation/mediationUtils'
import { caseCourtParts } from '../../constants/courts'
import { MEDIATION_FAILED, MEDIATION_SETTLED, MISC_ALLOWED, MISC_DISALLOWED, MISC_WITHDRAWN } from '../../constants/data'
import useClockTick from '../../hooks/useClockTick'
import { formatDisplayDate, hearingBoxPhase, hearingCountdown } from '../../utils/dateUtils'
import { Badge, Card, Icon, InfoGrid, readable, Row, Text, useColors } from '../../ui'
import { NextHearingBox } from '../cases/HearingBits'

export const TINTS = { pending: '#0B7A75', disposed: '#C62828', [MISC_ALLOWED]: '#E67E22', [MISC_DISALLOWED]: '#6b7385', [MISC_WITHDRAWN]: '#7E57C2', [MEDIATION_SETTLED]: '#2E7D32', [MEDIATION_FAILED]: '#E67E22' }
export const applicationTint = a => (isDisposed(a) ? TINTS[a.disposalOutcome] || TINTS.disposed : TINTS.pending)
export const mediationTint = m => (isMediationDisposed(m) ? TINTS[m.disposalOutcome] || TINTS.disposed : TINTS.pending)

export function ApplicationCard({ app: a, onOpen, onUpdate }) {
  const colors = useColors()
  const now = useClockTick()
  const { district, court } = caseCourtParts({ court: a.court, district: a.district })
  const disposed = isDisposed(a)
  return (
    <Card nested onPress={() => onOpen(a.id)} accent={readable(applicationTint(a), colors)}>
      <Badge dot label={statusText(a)} color={applicationTint(a)} />
      <Text variant="heading" accessibilityRole="button" onPress={() => onOpen(a.id)}>{a.applicationType}</Text>
      <InfoGrid columns={2} rows={[
        { label: 'Case', value: a.caseTitle, wide: true }, { label: 'Case No', value: a.caseNo || '—' }, { label: 'Client', value: a.clientName }, { label: 'Court', value: court }, { label: 'District', value: district },
        { label: 'Court No', value: a.courtNo }, { label: 'Cause List No', value: a.portalSynced && a.causeListNo != null && a.listingDate === a.hearingDate ? a.causeListNo : '' },
        { label: 'Filing Date', value: a.filingDate ? formatDisplayDate(a.filingDate) : '' }, { label: 'Disposed On', value: disposed && a.disposedOn ? formatDisplayDate(a.disposedOn) : '' }, { label: 'CNR No', value: a.cnrNo, wide: true, mono: true },
      ]} />
      {!disposed && !!a.hearingDate && !!(a.portalSynced || hearingBoxPhase(a.hearingDate, now) !== 'expired') && <NextHearingBox date={a.hearingDate} onRefresh={a.portalSynced ? () => onUpdate(a) : undefined} />}
    </Card>
  )
}

export function MediationCard({ mediation: m, onOpen }) {
  const colors = useColors()
  const { district, court } = caseCourtParts({ court: m.court, district: m.district })
  const disposed = isMediationDisposed(m)
  const count = m.hearingDate ? hearingCountdown(m.hearingDate) : null
  return (
    <Card onPress={() => onOpen(m.id)} accent={readable(mediationTint(m), colors)} label={m.title}>
      <Badge dot label={mediationStatusText(m)} color={mediationTint(m)} />
      <Text variant="heading">{m.title}</Text>
      <InfoGrid columns={2} rows={[
        { label: 'Case', value: m.caseTitle || 'Not linked', wide: true }, { label: 'Case No', value: m.caseNo }, { label: 'Client', value: m.clientName }, { label: 'Mediator', value: m.mediatorName }, { label: 'Court', value: court }, { label: 'District', value: district },
        { label: 'Disposed On', value: disposed && m.disposedOn ? formatDisplayDate(m.disposedOn) : '' },
      ]} />
      {!disposed && !!m.hearingDate && (
        <Row style={{ backgroundColor: colors.surfaceAlt, borderRadius: 12, padding: 11 }}>
          <Icon name="calendar" color={colors.goldText} />
          <View style={{ flex: 1 }}><Text variant="small">Next Mediation</Text><Text variant="strong">{[formatDisplayDate(m.hearingDate), formatTime(m.hearingTime)].filter(Boolean).join(', ')}</Text></View>
          {!!count && <Text variant="smallStrong" color={count.tone === 'past' ? colors.critical : colors.goldText}>{count.tone === 'past' ? 'Update due' : count.text}</Text>}
        </Row>
      )}
    </Card>
  )
}
