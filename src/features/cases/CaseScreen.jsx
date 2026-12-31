import { View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { isClosedCase, STATUS_COLORS } from '../../constants/data'
import { useApp } from '../../context/AppContext'
import { disposalOutcomeOf } from '../../utils/caseStatus'
import { caseShareFields } from '../../utils/shareText'
import { DetailBar } from '../../shell/TopBar'
import { Badge, Empty, Screen, Skeleton, Text } from '../../ui'
import CaseDetail from './CaseDetail'
import { NextHearingBox } from './HearingBits'
import ShareButton from './ShareSheet'
import useRefreshHearing from './useRefreshHearing'

export default function CaseScreen() {
  const { caseId } = useLocalSearchParams()
  const { cases, dataLoaded } = useApp()
  const refresh = useRefreshHearing()
  const c = cases.find(x => String(x.id) === String(caseId))
  return (
    <View style={{ flex: 1 }}>
      <DetailBar title={c?.title || 'Case'} subtitle={c?.caseNo} right={c && <ShareButton title={c.title} getFields={() => caseShareFields(c)} />} />
      <Screen clearance={28}>
        {!c && (dataLoaded ? <Empty icon="folder" title="Case not found" note="It may have been deleted or moved." action="All cases" onAction={() => router.replace('/cases')} /> : <Skeleton count={4} height={130} />)}
        {c && (
          <>
            <View style={{ gap: 7 }}>
              <Badge dot label={[c.status, disposalOutcomeOf(c)].filter(Boolean).join(' · ')} color={STATUS_COLORS[c.status]} />
              <Text variant="display" style={{ fontSize: 18, lineHeight: 24, letterSpacing: -0.2 }} selectable>{c.title}</Text>
            </View>
            {!!c.nextHearing && !isClosedCase(c) && <NextHearingBox date={c.nextHearing} onRefresh={() => refresh(c)} busyPath={`/cases/${c.id}/refresh-hearing`} />}
            <CaseDetail key={c.id} caseItem={c} />
          </>
        )}
      </Screen>
    </View>
  )
}
