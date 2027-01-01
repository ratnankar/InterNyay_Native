const NAV_IDS = [
  'dashboard', 'cases', 'ecourts', 'clients', 'transactions', 'expenses', 'attendance', 'notifications',
  'documents', 'miscapps', 'forms', 'todos', 'calculator', 'quickaccess', 'judgeleave', 'contact', 'profile', 'myplan', 'corporate', 'allotted',
]

const NAV_SLUGS = { quickaccess: 'quick-access', judgeleave: 'judges-on-leave', myplan: 'my-plan', miscapps: 'misc-applications', allotted: 'allotted-cases' }
const SLUG_TO_NAV = Object.fromEntries(Object.entries(NAV_SLUGS).map(([id, slug]) => [slug, id]))

const HOME_PATH = '/dashboard'

export const AUTH_PATHS = { login: '/login', register: '/register', forgot: '/forgot-password' }
export const CORPORATE_AUTH_PATHS = { login: '/corporate-login', register: '/corporate-register', forgot: '/corporate-forgot-password' }

const clean = pathname => String(pathname || '/').replace(/\/+$/, '').toLowerCase() || '/'

export const isCorporatePath = pathname => Object.values(CORPORATE_AUTH_PATHS).includes(clean(pathname))

export function authTabFromPath(pathname) {
  const p = clean(pathname)
  if (p === AUTH_PATHS.register || p === CORPORATE_AUTH_PATHS.register) return 'register'
  if (p === AUTH_PATHS.forgot || p === CORPORATE_AUTH_PATHS.forgot) return 'forgot'
  return 'login'
}

export function parseNavPath(pathname) {
  const [seg = ''] = clean(pathname).replace(/^\/+/, '').split('/')
  const nav = SLUG_TO_NAV[seg] || (NAV_IDS.includes(seg) && !NAV_SLUGS[seg] ? seg : '')
  let detail = null
  const rawId = String(pathname || '').replace(/^\/+|\/+$/g, '').split('/')[1]
  if (rawId && (nav === 'cases' || nav === 'clients')) {
    try { detail = decodeURIComponent(rawId) } catch { detail = rawId }
  }
  return { nav, detail }
}

export function navToPath(id) {
  return NAV_IDS.includes(id) ? `/${NAV_SLUGS[id] || id}` : HOME_PATH
}
