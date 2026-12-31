import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useCourtSelection } from '../../constants/courts'
import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { getErrorMessage } from '../../utils/errorMessages'
import { Card, Chips, Empty, InfoGrid, Notice, Skeleton, Text } from '../../ui'
import ArchiveTree from '../documents/ArchiveTree'
import { CourtFilter, DateChips, DistrictPdf, placeParams, useLoader, Validity } from './shared'

const issued = r => r.issuedOn

function Roster({ scope, section, source, problem, empty, renderCard }) {
  const place = useCourtSelection(scope)
  const { court, district, ready } = place
  const { data, loading, error, load } = useLoader(() => source.list(placeParams(court, district)), [court, district], ready, problem)
  return (
    <>
      <CourtFilter {...place} />
      <DistrictPdf section={section} district={district} />
      {loading ? <Skeleton count={3} height={120} /> : error ? <Notice tone="error" action="Retry" onAction={() => load()}>{error}</Notice> : data.length === 0 ? <Empty icon="gavel" title={empty} />
        : <ArchiveTree stateKey={`${scope}_${district}`} items={data} getDate={issued} renderItems={rows => rows.map(renderCard)} />}
    </>
  )
}

const judgeText = j => (j ? [j.name, j.designation].filter(Boolean).join('\n') : '—')

export const BailCard = ({ entry: b, actions }) => (
  <Card>
    {(b.judicialOfficers || []).length > 0 ? b.judicialOfficers.map(j => <View key={j.id}><Text variant="subheading">{j.name}</Text>{!!j.designation && <Text variant="small">{j.designation}</Text>}</View>) : <Text variant="subheading">{b.judicialOfficersText}</Text>}
    <InfoGrid columns={2} rows={[{ label: 'Police station & investigation agencies', value: b.policeStationAgencies || '—', wide: true }, { label: 'Link 1 Judicial Officer', value: judgeText(b.linkOneJudge) }, { label: 'Link 2 Judicial Officer', value: judgeText(b.linkTwoJudge) }]} />
    <Validity entry={b} />
    {actions}
  </Card>
)

export const DutyCard = ({ entry: m, actions }) => (
  <Card>
    <Text variant="subheading">{m.judgeName}</Text>
    <Text variant="small">{[m.designation, m.courtRoomNo && `Court No. ${m.courtRoomNo}`].filter(Boolean).join(' • ') || '—'}</Text>
    <DateChips label="Working days" value={m.workingDay} color="#0F6E56" />
    <DateChips label="Holidays" value={m.holiday} color="#8a6b1c" />
    <Validity entry={m} />
    {actions}
  </Card>
)

export const BailRoster = () => <Roster scope="qa_bail" section="BAIL_ROSTER" source={api.bailRoster} problem="We couldn't load the bail roster. Please try again." empty="No bail roster entries found." renderCard={b => <BailCard key={b.id} entry={b} />} />
export const DutyMagistrate = () => <Roster scope="qa_duty" section="DUTY_MAGISTRATE" source={api.dutyMagistrate} problem="We couldn't load the duty magistrate list. Please try again." empty="No duty magistrate entries found." renderCard={m => <DutyCard key={m.id} entry={m} />} />

export function CourtCalendar() {
  const { setDocPreview } = useApp()
  const { data, loading, error, load } = useLoader(() => api.courtCalendar.list(), [], true, 'Could not load available calendar years.')
  const [busy, setBusy] = useState(null)
  const [problem, setProblem] = useState('')
  useEffect(() => { setProblem('') }, [data])
  const years = [...new Set(data.map(c => c.year))].sort((a, b) => b - a)
  async function open(y) {
    setBusy(y)
    setProblem('')
    try { setDocPreview({ url: await api.courtCalendar.get(y), title: `${y} Court Calendar`, fileName: `court-calendar-${y}.pdf` }) } catch (e) { setProblem(getErrorMessage(e, `No calendar PDF found for ${y}.`)) } finally { setBusy(null) }
  }
  if (loading) return <Skeleton count={1} />
  if (error) return <Notice tone="error" action="Retry" onAction={() => load()}>{error}</Notice>
  if (years.length === 0) return <Empty icon="calendar" title="No court calendar has been uploaded yet." />
  return (
    <>
      <Text>{busy ? `Opening ${busy} calendar…` : 'Select a year to open the court calendar PDF.'}</Text>
      <Chips options={years.map(y => ({ value: y, label: String(y), icon: 'calendar' }))} value={busy} onChange={open} />
      {!!problem && <Notice tone="error">{problem}</Notice>}
    </>
  )
}
