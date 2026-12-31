import Assistant from './Assistant'
import CauseLists from './CauseLists'
import Courts from './Courts'
import FeeRules from './FeeRules'
import { CalendarsAdmin, FormsAdmin } from './Files'
import Judges from './Judges'
import Leave from './Leave'
import Links from './Links'
import LoginLog from './LoginLog'
import Messages from './Messages'
import Options from './Options'
import Overview from './Overview'
import Plans from './Plans'
import Police from './Police'
import { BailAdmin, DutyAdmin } from './Rosters'
import Schedulers from './Schedulers'
import Successors from './Successors'
import { ConsumerAdmin, DrtAdmin } from './Tribunals'
import { HolidaysAdmin, NotificationsAdmin } from './Updates'
import Users from './Users'

export const TABS = [
  { id: 'overview', icon: 'chart', label: 'Overview', Body: Overview },
  { id: 'users', icon: 'user', label: 'Accounts', Body: Users },
  { id: 'loginlog', icon: 'shield', label: 'Login Activity', Body: LoginLog },
  { id: 'plans', icon: 'money', label: 'Pricing Plans', Body: Plans },
  { id: 'feecalc', icon: 'calculator', label: 'Fee Calculator', Body: FeeRules },
  { id: 'options', icon: 'clipboard', label: 'Dropdown Options', Body: Options },
  { id: 'courts', icon: 'court', label: 'Courts', Body: Courts },
  { id: 'judges', group: 'Quick Access', icon: 'scale', label: 'Judges List', Body: Judges },
  { id: 'bail', group: 'Quick Access', icon: 'gavel', label: 'Bail Roster', Body: BailAdmin },
  { id: 'duty', group: 'Quick Access', icon: 'bank', label: 'Duty Magistrate', Body: DutyAdmin },
  { id: 'successor', group: 'Quick Access', icon: 'folders', label: 'Successor Courts', Body: Successors },
  { id: 'calendar', group: 'Quick Access', icon: 'calendar', label: 'Court Calendar', Body: CalendarsAdmin },
  { id: 'police', group: 'Quick Access', icon: 'shield', label: 'Police Directory', Body: Police },
  { id: 'consumer', group: 'Quick Access', icon: 'pin-map', label: 'Consumer Court Jurisdiction', Body: ConsumerAdmin },
  { id: 'drt', group: 'Quick Access', icon: 'pin-map', label: 'DRT Jurisdiction', Body: DrtAdmin },
  { id: 'quicklinks', group: 'Quick Access', icon: 'clip', label: 'Important Links', Body: Links },
  { id: 'leave', group: 'Courts & automation', icon: 'beach', label: 'Judges on Leave', Body: Leave },
  { id: 'causelist', group: 'Courts & automation', icon: 'list', label: 'District Cause List', Body: CauseLists },
  { id: 'schedulers', group: 'Courts & automation', icon: 'refresh', label: 'Schedulers', Body: Schedulers },
  { id: 'assistant', group: 'Courts & automation', icon: 'chat', label: 'AI Assistant', Body: Assistant },
  { id: 'notifications', group: 'Updates', icon: 'megaphone', label: 'Notifications', Body: NotificationsAdmin },
  { id: 'holidays', group: 'Updates', icon: 'calendar', label: 'Holidays', Body: HolidaysAdmin },
  { id: 'forms', group: 'Updates', icon: 'file', label: 'Legal Forms', Body: FormsAdmin },
  { id: 'contact', group: 'Updates', icon: 'mail', label: 'Contact Messages', Body: Messages },
]
