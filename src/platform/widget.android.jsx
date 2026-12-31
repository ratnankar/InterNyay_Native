import { FlexWidget, ListWidget, registerWidgetTaskHandler, requestWidgetUpdate, TextWidget } from 'react-native-android-widget'
import { formatDate, formatDisplayDate } from '../utils/dateUtils'
import { readAgenda } from './agenda'

const NAME = 'Hearings'
const THEMES = {
  light: { back: '#ffffff', text: '#0a1628', muted: '#5b6478', gold: '#8a6b1c', line: '#e4e8f0' },
  dark: { back: '#101b30', text: '#ffffff', muted: '#a8b4cb', gold: '#e6cf83', line: '#24324e' },
}
const OPEN = { clickAction: 'OPEN_URI', clickActionData: { uri: 'internyay://dashboard' } }

function Hearings({ agenda, theme }) {
  const today = formatDate(new Date())
  const next = agenda.filter(h => h.date >= today)
  const date = next[0]?.date
  const shown = next.filter(h => h.date === date)
  const heading = !date ? 'Hearings' : date === today ? 'Hearings today' : `Hearings on ${formatDisplayDate(date)}`
  return (
    <FlexWidget {...OPEN} style={{ width: 'match_parent', height: 'match_parent', backgroundColor: theme.back, borderRadius: 22, padding: 16, flexDirection: 'column', flexGap: 8 }}>
      <FlexWidget {...OPEN} style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <TextWidget text={heading} style={{ fontSize: 16, fontWeight: '700', color: theme.text }} />
        <TextWidget text={shown.length ? String(shown.length) : ''} style={{ fontSize: 16, fontWeight: '700', color: theme.gold }} />
      </FlexWidget>
      {shown.length === 0 ? <TextWidget text="No hearings in the next 14 days" style={{ fontSize: 14, color: theme.muted }} /> : (
        <ListWidget style={{ width: 'match_parent', height: 'match_parent' }}>
          {shown.map(h => (
            <FlexWidget key={String(h.id)} clickAction="OPEN_URI" clickActionData={{ uri: `internyay://cases/${h.id}` }} style={{ width: 'match_parent', flexDirection: 'column', paddingVertical: 7, borderTopWidth: 1, borderTopColor: theme.line }}>
              <TextWidget text={h.title} maxLines={1} truncate="END" style={{ fontSize: 14, fontWeight: '600', color: theme.text }} />
              <TextWidget text={h.place} maxLines={1} truncate="END" style={{ fontSize: 12, color: theme.muted }} />
            </FlexWidget>
          ))}
        </ListWidget>
      )}
    </FlexWidget>
  )
}

const render = () => {
  const agenda = readAgenda()
  return { light: <Hearings agenda={agenda} theme={THEMES.light} />, dark: <Hearings agenda={agenda} theme={THEMES.dark} /> }
}

registerWidgetTaskHandler(async ({ widgetAction, renderWidget }) => { if (widgetAction !== 'WIDGET_DELETED') renderWidget(render()) })

export const drawWidget = () => requestWidgetUpdate({ widgetName: NAME, renderWidget: render }).catch(() => {})
