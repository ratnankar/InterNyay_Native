import { useState } from 'react'
import { View } from 'react-native'
import { discountPercent, hasDiscount, hasPrice, hasYearlyPlans, isFreePlan, MONTH, periodFor, periodSuffix, YEAR } from '../../constants/plans'
import { Badge, Button, Card, Columns, Divider, Icon, Row, Segmented, Text, useColors, useLayout } from '../../ui'

const rupees = n => `₹${Number(n).toLocaleString('en-IN')}`

export default function PricingCards({ plans = [], currentCode, onSelect, cta = 'Choose plan', busy }) {
  const c = useColors()
  const [billing, setBilling] = useState(MONTH)
  const { width, columns } = useLayout()
  if (!plans.length) return null
  const yearly = hasYearlyPlans(plans)
  return (
    <View style={{ gap: 14 }}>
      {yearly && <View style={{ width: 180, alignSelf: 'center' }}><Segmented options={[{ value: MONTH, label: 'Monthly' }, { value: YEAR, label: 'Yearly' }]} value={billing} onChange={setBilling} /></View>}
      <Columns columns={width >= 700 ? Math.min(3, plans.length) : columns}>
        {plans.map(p => {
          const current = currentCode === p.code
          const soon = !!p.comingSoon
          const period = periodFor(p, yearly ? billing : MONTH)
          const year = period === YEAR
          const free = isFreePlan(p, period)
          const price = year ? p.priceYearly : p.priceMonthly
          const offer = year ? p.discountPriceYearly : p.discountPrice
          const percent = year ? p.discountPercentYearly : p.discountPercent
          const shown = hasPrice(p, period)
          const discounted = shown && !free && hasDiscount(p, period)
          const freeOff = free && shown && Number(price) > 0
          const seats = p.associateLimit < 0 ? 'Unlimited associates' : p.associateLimit === 0 ? 'No associates' : `${p.associateLimit} associate${p.associateLimit === 1 ? '' : 's'}`
          return (
            <Card key={p.code} style={[{ borderRadius: 13, paddingVertical: 15 }, (current || p.mostPopular) && { borderColor: current ? c.active : c.gold, borderWidth: 1.5 }]}>
              <Row wrap gap={8} style={{ justifyContent: 'center' }}>
                <Text variant="heading">{p.name}</Text>
                {current && <Badge label="Current plan" color={c.active} />}
                {!current && !!p.mostPopular && !soon && <Badge label="Most popular" color="#8a6b1c" />}
              </Row>
              {!!p.tagline && <Text variant="small" center>{p.tagline}</Text>}
              <Divider />
              <Row wrap gap={7} style={{ alignItems: 'baseline', justifyContent: 'center' }}>
                {!!(discounted || freeOff) && <Text color={c.faint} style={{ textDecorationLine: 'line-through' }}>{rupees(price)}</Text>}
                <Text variant="display">{free ? 'Free' : !shown ? (soon ? 'Pricing soon' : 'Contact us') : rupees(discounted ? offer : price)}</Text>
                {shown && !free && <Text variant="small">{periodSuffix(period)}</Text>}
                {!!(discounted || freeOff) && <Badge label={`${freeOff ? 100 : percent ?? discountPercent(price, offer)}% off`} color={c.active} />}
              </Row>
              <Text variant="smallStrong" center color={c.active}>{seats}</Text>
              {(p.features || []).map((f, i) => <Row key={i} gap={8} style={{ alignItems: 'flex-start' }}><Icon name="check" size={14} color={c.active} /><Text variant="small" color={c.textMid} style={{ flex: 1 }}>{f}</Text></Row>)}
              {soon ? <Button title="Coming soon" disabled /> : onSelect && !current && <Button kind="gold" title={typeof cta === 'function' ? cta(p, period) : cta} disabled={busy} onPress={() => onSelect(p, period)} />}
            </Card>
          )
        })}
      </Columns>
    </View>
  )
}
