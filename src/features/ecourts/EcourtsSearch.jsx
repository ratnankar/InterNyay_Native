import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import useSessionState from '../../hooks/useSessionState'
import { Chips, PageHeader, Screen, Segmented } from '../../ui'
import CauseList from './CauseList'
import CnrSearch from './CnrSearch'
import StatusSearch from './StatusSearch'

const MODES = [['cnr', 'CNR Number'], ['party', 'Party Name'], ['caseNumber', 'Case Number'], ['filingNumber', 'Filing Number'], ['advocate', 'Advocate'], ['fir', 'FIR Number'], ['act', 'Act'], ['caseType', 'Case Type']]
const Pane = ({ on, children }) => <View style={{ display: on ? 'flex' : 'none' }}>{children}</View>

export default function EcourtsSearch() {
  const [tab, setTab] = useSessionState('ecs.tab', 'case')
  const [mode, setMode] = useSessionState('ecs.mode', 'cnr')
  const [picked, setPicked] = useState(null)
  const seen = useRef({ list: tab === 'list', status: mode !== 'cnr' })
  const scroll = useRef(null)
  if (tab === 'list') seen.current.list = true
  if (mode !== 'cnr') seen.current.status = true
  const top = () => scroll.current?.scrollTo({ y: 0, animated: false })
  useEffect(() => { if (picked) top() }, [picked])
  function view(cnr, back) {
    setPicked({ cnr, at: Date.now(), back })
    setTab('case')
    setMode('cnr')
  }
  function goBack(back) {
    if (back.tab) setTab(back.tab)
    else setMode(back.mode)
    top()
  }
  return (
    <Screen form scrollRef={scroll}>
      <PageHeader title="eCourts Search" subtitle="Search a case by CNR, party, number, advocate, FIR or act, or read the cause list of any district court" />
      <Segmented options={[{ value: 'case', label: 'Case Status', icon: 'search' }, { value: 'list', label: 'Cause List', icon: 'court' }]} value={tab} onChange={setTab} />
      <Pane on={tab === 'case'}>
        <View style={{ gap: 11 }}>
          <Chips filter options={MODES.map(([value, label]) => ({ value, label }))} value={mode} onChange={setMode} />
          <Pane on={mode === 'cnr'}><CnrSearch picked={picked} onBack={goBack} onTop={top} /></Pane>
          {!!seen.current.status && <Pane on={mode !== 'cnr'}><StatusSearch mode={mode} onTop={top} onViewCase={cnr => view(cnr, { mode, label: `Back to ${MODES.find(([id]) => id === mode)?.[1]} results` })} /></Pane>}
        </View>
      </Pane>
      {!!seen.current.list && <Pane on={tab === 'list'}><CauseList onTop={top} onViewCase={cnr => view(cnr, { tab: 'list', label: 'Back to Cause List' })} /></Pane>}
    </Screen>
  )
}
