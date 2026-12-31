import { useState } from 'react'
import { View } from 'react-native'
import { discountPercent, hasDiscount, hasPrice, hasYearlyPlans, isFreePlan, MONTH, periodFor, periodSuffix, YEAR } from '../../constants/plans'
import { Badge, Button, Card, Columns, Icon, Row, Segmented, Text, useColors } from '../../ui'

const rupees = n => `₹${Number(n).toLocaleString('en-IN')}`

export default function PricingCards({ plans = [], currentCode, onSelect, cta = 'Choose plan', busy }) {
  const c = useColors()
  const [billing, setBilling] = useState(MONTH)
  if (!plans.length) return null
  const yearly = hasYearlyPlans(plans)
  return (
    <View style={{ gap: 14 }}>
      {yearly && <Segmented options={[{ value: MONTH, label: 'Monthly' }, { value: YEAR, label: 'Yearly' }]} value={billing} onChange={setBilling} />}
      <Columns>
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
            <Card key={p.code} style={(current || p.mostPopular) && { borderColor: c.gold, borderWidth: 1.6 }}>
              <Row wrap gap={8}>
                <Text variant="title">{p.name}</Text>
                {current && <Badge label="Current plan" color={c.active} />}
                {!current && !!p.mostPopular && !soon && <Badge label="Most popular" color="#8a6b1c" />}
              </Row>
              {!!p.tagline && <Text color={c.muted}>{p.tagline}</Text>}
              <Row wrap gap={8} style={{ alignItems: 'baseline' }}>
                {!!(discounted || freeOff) && <Text color={c.faint} style={{ textDecorationLine: 'line-through' }}>{rupees(price)}</Text>}
                <Text variant="display">{free ? 'Free' : !shown ? (soon ? 'Pricing soon' : 'Contact us') : rupees(discounted ? offer : price)}</Text>
                {shown && !free && <Text color={c.muted}>{periodSuffix(period)}</Text>}
                {!!(discounted || freeOff) && <Badge label={`${freeOff ? 100 : percent ?? discountPercent(price, offer)}% off`} color={c.active} />}
              </Row>
              <Text variant="strong">{seats}</Text>
              {(p.features || []).map((f, i) => <Row key={i} gap={8} style={{ alignItems: 'flex-start' }}><Icon name="check" size={17} color={c.active} /><Text style={{ flex: 1 }}>{f}</Text></Row>)}
              {soon ? <Button title="Coming soon" disabled /> : onSelect && !current && <Button kind="gold" title={typeof cta === 'function' ? cta(p, period) : cta} disabled={busy} onPress={() => onSelect(p, period)} />}
            </Card>
          )
        })}
      </Columns>
    </View>
  )
}
