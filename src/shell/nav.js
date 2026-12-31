import { MISC_APP_NAME } from '../constants/data'

const NAV_FEATURE = {
  transactions: 'transactions', expenses: 'office_expenses', documents: 'documents', miscapps: 'documents',
  forms: 'legal_forms', calculator: 'court_fee_calculator',
}

export const PAGE_FEATURE = { ...NAV_FEATURE, corporate: 'corporate' }

const NAV_ITEMS = [
  { id: 'corporate', icon: 'folders', label: 'Corporate Hub' },
  { id: 'dashboard', icon: 'bank', label: 'Dashboard' },
  { id: 'cases', icon: 'folder', label: 'Cases', group: 'Practice' },
  { id: 'allotted', icon: 'file', label: 'Allotted Cases', group: 'Practice' },
  { id: 'ecourts', icon: 'search', label: 'eCourts Search', group: 'Practice' },
  { id: 'clients', icon: 'user', label: 'Clients', group: 'Practice' },
  { id: 'miscapps', icon: 'folders', label: MISC_APP_NAME.short, group: 'Practice' },
  { id: 'judgeleave', icon: 'beach', label: 'Judges on Leave', group: 'Practice' },
  { id: 'transactions', icon: 'money', label: 'Transactions', group: 'Office' },
  { id: 'expenses', icon: 'receipt', label: 'Expenses', group: 'Office' },
  { id: 'attendance', icon: 'calendar', label: 'Attendance', group: 'Office' },
  { id: 'todos', icon: 'checklist', label: 'To-Do List', group: 'Office' },
  { id: 'documents', icon: 'file', label: 'Documents', group: 'Tools' },
  { id: 'forms', icon: 'clipboard', label: 'Legal Forms', group: 'Tools' },
  { id: 'calculator', icon: 'calculator', label: 'Fee Calculator', group: 'Tools' },
  { id: 'quickaccess', icon: 'bolt', label: 'Quick Access', group: 'Tools' },
]

export function visibleItems({ isAssociate, corporateId, can, keys }) {
  return NAV_ITEMS.filter(item => {
    if (isAssociate && item.id === 'transactions') return false
    if (!isAssociate && item.id === 'expenses') return false
    if (item.id === 'corporate' && (isAssociate || corporateId || !keys?.includes('corporate'))) return false
    if (item.id === 'allotted' && !corporateId) return false
    return !NAV_FEATURE[item.id] || can(NAV_FEATURE[item.id])
  })
}

export const BAR_LEFT = ['dashboard', 'cases', 'todos']
export const BAR_RIGHT = ['ecourts', 'quickaccess']
export const itemOf = id => NAV_ITEMS.find(i => i.id === id)
