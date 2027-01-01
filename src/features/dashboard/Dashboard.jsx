import { Fragment, memo, useMemo, useState } from 'react'
import { View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { router } from 'expo-router'
import { formatTime, isMediationDisposed, mediationStatusText } from '../../components/mediation/mediationUtils'
import { isDisposed } from '../../components/misc/miscUtils'
import { caseCourtParts, roomLabel, useMyCourts } from '../../constants/courts'
import { caseAccentColor, isClosedCase } from '../../constants/data'
import { NOTIFICATION_SOURCES } from '../../constants/notifications'
import { useApp } from '../../context/AppContext'
import useHearingLeave from '../../hooks/useHearingLeave'
import useMediationsOn from '../../hooks/useMediationsOn'
import useMiscHearingsOn from '../../hooks/useMiscHearingsOn'
import useNotifications from '../../hooks/useNotifications'
import { caseNatureOf } from '../../utils/caseClassification'
import { formatDisplayDate, isPastDate } from '../../utils/dateUtils'
import { greetingName } from '../../utils/nameUtils'
import { caseShareFields, miscShareFields } from '../../utils/shareText'
import { plural } from '../../utils/text'
import { alpha, FONT, radius, Badge, Button, ButtonRow, Card, Divider, Empty, Icon, IconButton, InfoGrid, makeStyles, Notice, Press, readable, Row, Screen, Select, Skeleton, TABLET, Text, useColors, useLayout } from '../../ui'
import CaseHearings from '../cases/CaseHearings'
import { CaseFields } from '../cases/CaseInfo'
import { CauseListButton, HearingLink, Tag } from '../cases/HearingBits'
import ShareButton from '../cases/ShareSheet'
import { TINTS } from '../misc/cards'
import { MiscHearingPanel } from '../misc/MiscHearings'
import HearingCalendar from './HearingCalendar'
import { NotificationRow, NotificationSheet } from './notifications'

const LISTED_TINT = '#1565C0'
const SIDE_BY_SIDE = 860
const useStyles = makeStyles(c => ({
  hello: { gap: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headDate: { fontFamily: FONT.headingLight, fontVariant: ['lining-nums'], fontSize: 14 },
  newsTitle: { flex: 1, fontSize: 14.5 },
  newsBar: { alignItems: 'stretch' },
  more: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.goldTint },
  court: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 2 },
  courtIcon: { width: 23, height: 23, borderRadius: 12, backgroundColor: '#0a1628', alignItems: 'center', justifyContent: 'center' },
  courtLine: { flex: 1, height: 1, backgroundColor: c.line },
  courtCount: { borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface2, paddingHorizontal: 9, paddingVertical: 1 },
  hearing: { borderRadius: 13, paddingVertical: 10, paddingRight: 10, gap: 7, shadowOpacity: 0, elevation: 0 },
  side: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 7 },
  bell: { width: 32, height: 32, borderRadius: 16 },
  bellOn: { borderColor: c.active, backgroundColor: c.successTint },
  split: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
  stacked: { gap: 6 },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 6 },
  indent: { paddingLeft: 17 },
  body: { paddingLeft: 17, gap: 7 },
  beside: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  main: { flex: 1, gap: 7 },
  hearings: { padding: TABLET ? 20 : 11, gap: TABLET ? 13 : 10 },
}))

function greeting() {
  const hour = new Date().getHours()
  return hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening'
}

function dayWord(date) {
  const start = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const diff = Math.round((start(date) - start(new Date())) / 86400000)
  return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : ''
}

const Fact = Tag

function CardHead({ title, open, onToggle, badges, children, right }) {
  const s = useStyles()
  const c = useColors()
  const beside = TABLET && !open
  const head = (
    <Press style={beside ? s.inline : [s.stacked, { flex: 1 }]} scale={0.99} onPress={onToggle} label={title} state={{ expanded: open }}>
      <Row gap={3} style={[{ alignItems: 'flex-start' }, beside && { flexShrink: 1 }]}>
        <View style={{ paddingTop: 3, transform: [{ rotate: open ? '90deg' : '0deg' }] }}><Icon name="chevron-right" size={14} color={c.text} /></View>
        <Text variant="subheading" color={c.text} style={beside ? { flexShrink: 1 } : { flex: 1 }}>{title}</Text>
      </Row>
      <Row wrap gap={5} style={beside ? null : s.indent}>{badges}</Row>
    </Press>
  )
  const body = <View style={s.body}>{children}</View>
  if (beside) return <View style={s.beside}><View style={s.main}>{head}{body}</View>{right}</View>
  return (
    <>
      <Row style={{ alignItems: 'flex-start' }} gap={2}>{head}{right}</Row>
      {body}
    </>
  )
}

const HearingCard = memo(function HearingCard({ c, info, dateKey, open, onToggle, showCourt, reload }) {
  const s = useStyles()
  const colors = useColors()
  const { clients, whatsappBusy, sendHearingReminder, toggleCaseReminders, caseRemindersOn, caseHasReminderNumber, openEditFee, openCase } = useApp()
  const past = isPastDate(dateKey)
  const number = info?.causeListNo
  const hasNumber = number != null && number !== ''
  const scheduled = c.nextHearing === dateKey
  const closed = isClosedCase(c)
  const remindersOn = caseRemindersOn(c)
  const vc = info?.vcLink || c.vcLink
  const room = roomLabel(c)
  const vcShown = !past && !!vc
  const canRemind = scheduled && !past && !closed
  const reminders = (
    <View style={s.side}>
      <IconButton bordered icon={remindersOn ? 'bell' : 'bell-off'} size={16} color={remindersOn ? colors.active : colors.muted} style={[s.bell, remindersOn && s.bellOn]}
        label={remindersOn ? 'Automatic reminder on, turn off' : 'Automatic reminder off, turn on'} disabled={!!whatsappBusy[`case-${c.id}`]} onPress={() => toggleCaseReminders(c)} />
      <Button small icon={TABLET ? 'chat' : undefined} title="Remind" busy={!!whatsappBusy[`hearing-${c.id}`]} onPress={() => sendHearingReminder(c)} />
    </View>
  )
  return (
    <Card accent={readable(caseAccentColor(c), colors)} style={s.hearing}>
      <CardHead title={c.title} open={open} onToggle={onToggle}
        right={(
          <View style={s.side}>
            {TABLET && !open && canRemind && reminders}
            <ShareButton title={c.title} getFields={() => caseShareFields(c)} />
          </View>
        )}
        badges={<>{caseNatureOf(c) ? <Badge label={caseNatureOf(c)} nature /> : null}{!!c.caseType && <Badge label={c.caseType} color="#8a6b1c" />}{!scheduled && <Badge label="Heard" color={colors.active} />}</>}>
        {!!info?.onLeave && (
          <Notice tone="error">{`Judge is on leave${info.leaveFrom && info.leaveTo ? ` (${formatDisplayDate(info.leaveFrom)} – ${formatDisplayDate(info.leaveTo)})` : ''}${info.reason ? ` · ${info.reason}` : ''}`}</Notice>
        )}
        {!open && (
          <>
            {showCourt && !!c.court && <Text>Court: <Text variant="strong">{c.court}</Text></Text>}
            <View style={s.facts}>
              {!!c.courtNo && <Fact>{`Court No. ${c.courtNo}`}</Fact>}
              {!!room && <Fact>{room}</Fact>}
              {!!c.fileNo && <Fact>{`File No. ${c.fileNo}`}</Fact>}
              {hasNumber && <Tag tone="plain">{`Cause List No. ${number}`}</Tag>}
              {!past && !closed && <CauseListButton caseId={c.id} dateKey={dateKey} onDone={reload} hasNumber={hasNumber} />}
            </View>
            {!!info?.judgeName && <Text variant="small" color={colors.textMid}>Judge: <Text variant="smallStrong" color={colors.text}>{info.judgeName}</Text></Text>}
            {(vcShown || (canRemind && !TABLET)) && (
              <Row style={{ justifyContent: 'space-between' }} gap={6}>
                {vcShown ? <Row gap={6}>{TABLET && <Text variant="small">VC Link:</Text>}<HearingLink href={vc} /></Row> : <View />}
                {canRemind && !TABLET && reminders}
              </Row>
            )}
          </>
        )}
      </CardHead>
      {canRemind && !caseHasReminderNumber(c) && <Text variant="caption" style={{ paddingLeft: 17 }}>No phone number saved</Text>}
      {open && canRemind && reminders}
      {open && (
        <>
          <Divider />
          <CaseFields caseItem={c} clients={clients} hearing={{ causeListNo: number, judgeName: info?.judgeName, vcLink: info?.vcLink }} withLastHearing hearingDate={dateKey}
            causeListAction={!past && !closed ? <CauseListButton caseId={c.id} dateKey={dateKey} onDone={reload} /> : null} />
          <Divider />
          <CaseHearings caseItem={c} dashboard />
          <ButtonRow>
            {(!closed || c.feeType === 'STAGEWISE') && <Button fill small icon={c.feeType === 'STAGEWISE' ? 'eye' : 'money'} title={c.feeType === 'STAGEWISE' ? 'View Fee' : 'Update Fee'} onPress={() => openEditFee(c, c.feeType === 'STAGEWISE' ? { readOnly: true } : { focusDate: dateKey })} />}
            <Button fill small title="Open in Cases" iconRight="arrow-right" onPress={() => openCase(c)} />
          </ButtonRow>
        </>
      )}
    </Card>
  )
})

function MiscCard({ app, dateKey, caseItem }) {
  const s = useStyles()
  const colors = useColors()
  const { bumpHearings } = useApp()
  const [open, setOpen] = useState(false)
  const disposed = isDisposed(app)
  const heard = disposed || app.hearingDate !== dateKey
  const lookUp = !!app.portalSynced && !heard && !isPastDate(dateKey)
  const number = (app.hearings || []).find(h => h.date === dateKey)?.causeListNo ?? (app.listingDate === dateKey ? app.causeListNo : null)
  const { district, court } = caseCourtParts({ court: app.court, district: app.district })
  const room = caseItem && roomLabel(caseItem)
  const done = () => bumpHearings(app.caseId)
  return (
    <Card accent={readable(LISTED_TINT, colors)} style={s.hearing}>
      <CardHead title={app.applicationType} open={open} onToggle={() => setOpen(v => !v)} right={<ShareButton title={app.caseTitle} getFields={() => miscShareFields(app)} />}
        badges={<><Badge label={app.status} color={disposed ? TINTS.disposed : TINTS.pending} />{disposed && !!app.disposalOutcome && <Badge label={app.disposalOutcome} color={TINTS[app.disposalOutcome]} />}<Badge label="Misc. Application" nature />{!!heard && <Badge label="Heard" color={colors.active} />}</>}>
        {!open && (
          <View style={s.facts}>
            {!!(caseItem?.courtNo || app.courtNo) && <Fact>{`Court No. ${caseItem?.courtNo || app.courtNo}`}</Fact>}
            {!!app.portalSynced && number != null && <Tag tone="plain">{`Cause List No. ${number}`}</Tag>}
            {lookUp && <CauseListButton caseId={app.caseId} dateKey={dateKey} hasNumber={number != null} onDone={done} />}
            {!!room && <Fact>{room}</Fact>}
            {!!app.fileNo && <Fact>{`File No. ${app.fileNo}`}</Fact>}
          </View>
        )}
        {!!(app.caseTitle || app.caseNo) && <Text>Filed in: <Text variant="strong">{[app.caseTitle, app.caseNo].filter(Boolean).join(' • ')}</Text></Text>}
      </CardHead>
      {open && (
        <>
          <Divider />
          <InfoGrid rows={[
            { label: 'Application', value: app.applicationType || '—' },
            { label: 'Status', value: disposed && app.disposalOutcome ? `${app.status} - ${app.disposalOutcome}` : app.status },
            { label: 'Case No', value: app.caseNo || '—' },
            app.portalSynced && { label: 'CNR No', value: app.cnrNo || '—', mono: true },
            app.portalSynced && { label: 'Cause List No', value: number ?? '—' },
            { label: 'Client', value: app.clientName || '—' },
            { label: 'Court', value: court || '—' },
            { label: 'District', value: district || '—' },
            { label: 'Filing Date', value: app.filingDate ? formatDisplayDate(app.filingDate) : '—' },
            disposed && { label: 'Disposed Off On', value: app.disposedOn ? formatDisplayDate(app.disposedOn) : '—' },
          ]} />
          <MiscHearingPanel app={app} />
          <ButtonRow>
            {lookUp && <CauseListButton caseId={app.caseId} dateKey={dateKey} full onDone={done} />}
            <Button small title="Open Application" iconRight="arrow-right" onPress={() => router.navigate({ pathname: '/misc-applications', params: { openId: app.id } })} />
          </ButtonRow>
        </>
      )}
    </Card>
  )
}

function MediationHearing({ m, dateKey }) {
  const s = useStyles()
  const colors = useColors()
  const [open, setOpen] = useState(false)
  const hearing = (m.hearings || []).find(h => h.date === dateKey)
  const time = formatTime(hearing?.time)
  const mediator = hearing?.mediatorName || m.mediatorName
  const heard = isMediationDisposed(m) || m.hearingDate !== dateKey
  return (
    <Card accent={readable(LISTED_TINT, colors)} style={s.hearing}>
      <CardHead title={m.title} open={open} onToggle={() => setOpen(v => !v)} badges={<><Badge label={m.status} color={isMediationDisposed(m) ? TINTS.disposed : TINTS.pending} /><Badge label="Mediation" nature />{!!time && <Badge label={time} />}{!!heard && <Badge label="Heard" color={colors.active} />}</>}>
        {!open && !!mediator && <Text>Mediator: <Text variant="strong">{mediator}</Text></Text>}
        {!!(m.caseTitle || m.caseNo) && <Text>Filed in: <Text variant="strong">{[m.caseTitle, m.caseNo].filter(Boolean).join(' • ')}</Text></Text>}
      </CardHead>
      {open && (
        <>
          <Divider />
          <InfoGrid rows={[['Status', mediationStatusText(m)], ['Date', formatDisplayDate(dateKey)], ['Time', time], ['Mediator', mediator], ['Client', m.clientName], ['Case No', m.caseNo], ['Court', m.court], ['District', m.district]].map(([label, value]) => ({ label, value: value || '—' }))} />
          {!!hearing?.note && <Text>{hearing.note}</Text>}
          <Button small title="Open Mediation" iconRight="arrow-right" onPress={() => router.navigate({ pathname: '/misc-applications', params: { mediationId: m.id } })} />
        </>
      )}
    </Card>
  )
}

function Hearings() {
  const s = useStyles()
  const colors = useColors()
  const { cases, calendarDate, calendarDateKey, todayCases, expandedHearingCaseId, setExpandedHearingCaseId, dataLoaded } = useApp()
  const places = useMyCourts()
  const misc = useMiscHearingsOn(calendarDateKey)
  const mediations = useMediationsOn(calendarDateKey)
  const [info, reload] = useHearingLeave(calendarDate, todayCases)
  const rows = useMemo(() => {
    const rank = new Map()
    places.forEach(p => { if (!rank.has(p.court)) rank.set(p.court, rank.size) })
    const rankOf = r => rank.get(r.court) ?? rank.size
    return [
      ...todayCases.map(item => ({ key: `c${item.id}`, court: item.court || '', item })),
      ...misc.map(app => ({ key: `a${app.id}`, court: app.court || '', app })),
      ...mediations.map(m => ({ key: `m${m.id}`, court: m.court || '', m })),
    ].sort((a, b) => rankOf(a) - rankOf(b) || a.court.localeCompare(b.court) || (a.item ? 0 : 1) - (b.item ? 0 : 1))
  }, [todayCases, misc, mediations, places])
  const headings = new Set(rows.map(r => r.court)).size > 1
  const word = dayWord(calendarDate)
  return (
    <Card style={s.hearings}>
      <View style={s.head}>
        <Text variant={TABLET ? 'title' : 'heading'} style={{ flex: 1 }}>Hearings <Text variant="value" color={colors.muted} style={s.headDate}>— {word || calendarDate.toLocaleDateString('en-IN', { weekday: 'long' })}, {calendarDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</Text></Text>
        <Badge label={plural(rows.length, 'hearing')} nature />
      </View>
      {rows.length === 0 && (dataLoaded
        ? <Empty icon="scale" title={`No hearings scheduled for ${word.toLowerCase() || 'this date'}`} />
        : <Skeleton kind="hearing" count={3} />)}
      {rows.map((row, i) => (
        <Fragment key={row.key}>
          {headings && (i === 0 || rows[i - 1].court !== row.court) && (
            <View style={s.court}>
              <View style={s.courtIcon}><Icon name="scale" size={13} color="#C9A84C" /></View>
              <Text variant="subheading">{row.court || 'No court'}</Text>
              <View style={s.courtLine} />
              <View style={s.courtCount}><Text variant="caption">{plural(rows.filter(r => r.court === row.court).length, 'hearing')}</Text></View>
            </View>
          )}
          {row.m ? <MediationHearing m={row.m} dateKey={calendarDateKey} />
            : row.app ? <MiscCard app={row.app} dateKey={calendarDateKey} caseItem={cases.find(x => String(x.id) === String(row.app.caseId))} />
              : <HearingCard c={row.item} info={info[row.item.id]} dateKey={calendarDateKey} open={expandedHearingCaseId === row.item.id} showCourt={!headings} reload={reload} onToggle={() => setExpandedHearingCaseId(expandedHearingCaseId === row.item.id ? null : row.item.id)} />}
        </Fragment>
      ))}
    </Card>
  )
}

function RecentNotifications() {
  const s = useStyles()
  const c = useColors()
  const { source, setSource, items, loading, error, refetch } = useNotifications()
  const [selected, setSelected] = useState(null)
  return (
    <Card>
      <Row><Text variant="heading" style={s.newsTitle}>Notifications & Circulations</Text><Badge label={`${items.length} update${items.length !== 1 ? 's' : ''}`} /></Row>
      <Row gap={8} style={s.newsBar}>
        <View style={{ flex: 1 }}><Select title="Source" compact value={source} onChange={setSource} options={NOTIFICATION_SOURCES} /></View>
        <Press style={s.more} label="See more" onPress={() => router.navigate('/notifications')}>
          <Text variant="value">See more</Text>
          <Icon name="arrow-right" size={15} color={c.text} />
        </Press>
      </Row>
      {loading ? <Skeleton kind="line" count={3} /> : error ? <Notice tone="error" action="Retry" onAction={refetch}>{error}</Notice>
        : items.length === 0 ? <Empty icon="bell" title="No notifications for this filter" />
          : <View>{items.slice(0, 5).map(n => <NotificationRow key={n.id} item={n} onPress={() => setSelected(n)} />)}</View>}
      {selected && <NotificationSheet item={selected} onClose={() => setSelected(null)} />}
    </Card>
  )
}

export default function Dashboard() {
  const s = useStyles()
  const c = useColors()
  const { width } = useLayout()
  const { currentUser } = useApp()
  const hello = (
    <View style={s.hello}>
      <Text variant="display" adjustsFontSizeToFit numberOfLines={1} minimumFontScale={0.7}>{greeting()}, {greetingName(currentUser?.name) || 'Counsel'}</Text>
      <Text variant={TABLET ? 'small' : 'body'} color={c.muted}>{new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</Text>
      <LinearGradient colors={[c.gold, c.goldLight, alpha(c.gold, 0)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 2, marginTop: 9, marginBottom: 4 }} />
    </View>
  )
  if (width <= SIDE_BY_SIDE) return <Screen>{hello}<HearingCalendar /><Hearings /><RecentNotifications /></Screen>
  return (
    <Screen>
      {hello}
      <View style={s.split}>
        <View style={{ flex: 1.35 }}><Hearings /></View>
        <View style={{ flex: 1, gap: 12 }}><HearingCalendar /><RecentNotifications /></View>
      </View>
    </Screen>
  )
}

