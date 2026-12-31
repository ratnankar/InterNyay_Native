import { useMemo } from 'react'
import { View } from 'react-native'
import { useApp } from '../../context/AppContext'
import usePersistedState from '../../hooks/usePersistedState'
import usePlanFeatures from '../../hooks/usePlanFeatures'
import useSeeMore from '../../hooks/useSeeMore'
import useSessionState from '../../hooks/useSessionState'
import { formatDisplayDate } from '../../utils/dateUtils'
import { formatCurrency } from '../../utils/formatUtils'
import { availableYears, DEFAULT_PERIOD, filterByRange } from '../../utils/txnPeriods'
import { Button, Card, Chips, Columns, Empty, FONT, LinkText, PageHeader, Row, Screen, SearchBar, SeeMore, Stat, Stats, Text, Toolbar, useColors } from '../../ui'
import { ExpensesBody, PaidButton } from './Expenses'
import PeriodFilter, { usePeriod } from './PeriodFilter'

const STATUSES = ['All', 'Paid', 'Due']

function FeeRow({ t }) {
  const c = useColors()
  const { toggleFeePaid, setInvoiceCaseId, sendPaymentReminder, whatsappBusy } = useApp()
  const paid = t.status === 'Paid'
  const day = t.date || t.recordedOn ? formatDisplayDate(t.date || t.recordedOn) : ''
  return (
    <Card>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="subheading">{t.clientName}</Text>
          <Text variant="small">{t.caseTitle}</Text>
          {!!t.caseNo && <Text variant="caption">{t.caseNo}</Text>}
        </View>
        <Text variant="title" style={{ fontFamily: FONT.headingBold }} color={paid ? c.active : c.critical}>{formatCurrency(t.amount)}</Text>
      </Row>
      <View>
        <LinkText variant="small" text={t.description} />
        {!!day && !String(t.description || '').includes(day) && <Text variant="caption">{t.date ? day : `Case added ${day}`}</Text>}
      </View>
      <Row gap={8} style={{ flexGrow: 1, alignItems: 'flex-end' }}>
        <PaidButton paid={paid} title={paid ? 'Paid' : 'Due'} label={paid ? `Paid. Mark as due for ${t.clientName}` : `Due. Mark as paid for ${t.clientName}`} onPress={() => toggleFeePaid(t.caseId, t.id.replace(`${t.caseId}-`, ''))} />
        <Button fill icon="receipt" title="View" label="View invoice" onPress={() => setInvoiceCaseId(t.caseId)} />
        {!paid && <Button fill icon="chat" title="Remind" busy={!!whatsappBusy[`payment-${t.caseId}`]} onPress={() => sendPaymentReminder(t.caseId)} />}
      </Row>
    </Card>
  )
}

function Fees() {
  const c = useColors()
  const { transactions } = useApp()
  const [status, setStatus] = usePersistedState('txn_status', 'All', STATUSES)
  const [search, setSearch] = useSessionState('txn_client_search', '')
  const period = usePeriod('txn', DEFAULT_PERIOD)
  const years = useMemo(() => availableYears(transactions), [transactions])
  const q = search.trim().toLowerCase()
  const rows = useMemo(() => filterByRange(transactions, period.range)
    .filter(t => status === 'All' || t.status === status)
    .filter(t => !q || (t.clientNames?.length ? t.clientNames : [t.clientName]).some(n => String(n || '').toLowerCase().includes(q))), [transactions, period.key, status, q])
  const billed = rows.reduce((n, t) => n + t.amount, 0)
  const received = rows.filter(t => t.status === 'Paid').reduce((n, t) => n + t.amount, 0)
  const due = billed - received
  const { visible, remaining, showMore } = useSeeMore(rows, `${status}|${period.key}|${search}`, 25)
  return (
    <>
      <Stats><Stat label="Total Billed" value={formatCurrency(billed)} /><Stat label="Total Received" value={formatCurrency(received)} tone={c.active} /><Stat label="Total Due" value={formatCurrency(due)} tone={due > 0 ? c.critical : undefined} /></Stats>
      <Toolbar><SearchBar value={search} onChange={setSearch} placeholder="Search transactions by client name…" /></Toolbar>
      <PeriodFilter filter={period} years={years}><Chips options={STATUSES} value={status} onChange={setStatus} /></PeriodFilter>
      {due > 0 && <Text variant="small"><Text variant="smallStrong" color={c.muted}>Remind</Text> sends the client one WhatsApp message with the total still due on that case.</Text>}
      {rows.length === 0 && (
        <Empty icon="receipt" title="No transactions found" note={transactions.length === 0 ? 'Fee entries added to cases will show up here.' : q ? `No transactions found for "${search.trim()}" in this period or status — try another period, or All Time.` : 'Nothing falls in this period or status — try another period, or All Time.'}
          action={transactions.length === 0 ? '' : q ? 'Clear search' : period.period !== 'all' ? 'Show all time' : status !== 'All' ? 'Show all statuses' : ''} onAction={() => (q ? setSearch('') : period.period !== 'all' ? period.choose('all') : setStatus('All'))} />
      )}
      <Columns>{visible.map(t => <FeeRow key={t.id} t={t} />)}</Columns>
      <SeeMore remaining={remaining} onPress={showMore} />
    </>
  )
}

export default function Transactions() {
  const { can } = usePlanFeatures()
  const [tab, setTab] = usePersistedState('transactions_tab', 'transactions', ['transactions', 'expenses'])
  const both = can('office_expenses')
  const expenses = both && tab === 'expenses'
  return (
    <Screen form>
      <PageHeader title="Transaction History" subtitle={expenses ? 'Office expenses and what is still to be paid' : 'Fees received and pending across your cases'}>
        {both && <Chips options={[{ value: 'transactions', label: 'Fees' }, { value: 'expenses', label: 'Expenses' }]} value={tab} onChange={setTab} />}
      </PageHeader>
      {expenses ? <ExpensesBody /> : <Fees />}
    </Screen>
  )
}
