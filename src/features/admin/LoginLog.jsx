import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { formatContactDate } from '../../constants/contact'
import usePersistedState from '../../hooks/usePersistedState'
import useSessionState from '../../hooks/useSessionState'
import api from '../../services/api'
import { Badge, Button, Row, SearchBar, Select, Sheet, Stat, Stats, Text } from '../../ui'
import { Record, Records, useRecords } from './kit'

const TYPES = [{ value: 'ALL', label: 'All events' }, { value: 'LOGIN', label: 'Sign-ins' }, { value: 'LOGIN_FAILED', label: 'Failed sign-ins' }, { value: 'LOGOUT', label: 'Sign-outs' }]
const APPS = [{ value: 'ALL', label: 'All apps' }, { value: 'WEB', label: 'Web app' }, { value: 'CALENDAR', label: 'Calendar app' }]
const EVENTS = { LOGIN: ['Signed in', '#0F6E56'], LOGIN_FAILED: ['Failed', '#A32D2D'], LOGOUT: ['Signed out', '#6b7385'] }
const ROLES = { ADVOCATE: 'Advocate', ASSOCIATE: 'Associate', ADMIN: 'Admin' }
const METHODS = { PASSWORD: 'Password', GOOGLE: 'Google' }
const BROWSERS = [[/InterNyay App/, 'InterNyay app'], [/SamsungBrowser\//, 'Samsung Internet'], [/Edg(A|iOS)?\//, 'Edge'], [/OPR\/|OPT\/|Opera/, 'Opera'], [/Vivaldi\//, 'Vivaldi'], [/YaBrowser\//, 'Yandex'], [/UCBrowser\//, 'UC Browser'], [/DuckDuckGo\//, 'DuckDuckGo'], [/MiuiBrowser\//, 'Mi Browser'], [/FxiOS\/|Firefox\//, 'Firefox'], [/CriOS\/|Chrome\//, 'Chrome'], [/Safari\//, 'Safari']]
const SYSTEMS = [[/Windows/, 'Windows'], [/Android/, 'Android'], [/iPhone|iPad|iPod/, 'iOS'], [/Mac OS X|Macintosh/, 'macOS'], [/Linux/, 'Linux']]
const find = (list, ua) => list.find(([re]) => re.test(ua))?.[1]

function device(r) {
  const ua = r.userAgent || ''
  if (r.app === 'CALENDAR') {
    if (/okhttp|Dalvik/i.test(ua)) return 'Calendar app · Android'
    if (/CFNetwork|Darwin/i.test(ua)) return 'Calendar app · iOS'
    if (!ua || /Expo|ReactNative/i.test(ua)) return 'Calendar app'
  }
  if (!ua) return '—'
  const platform = /; platform=([A-Za-z0-9 ._-]+?)\s*$/.exec(ua)?.[1]
  const browser = /; browser=([A-Za-z0-9 ._-]+?)(?= ;|\s*$)/.exec(ua)?.[1] || find(BROWSERS, ua) || 'Browser'
  const system = platform && /android/i.test(platform) ? 'Android' : find(SYSTEMS, ua) || platform || ''
  return [browser, system].filter(Boolean).join(' · ')
}

export default function LoginLog({ user, refreshKey }) {
  const scope = user?.id ?? 'all'
  const [type, setType] = usePersistedState('admin_login_type', 'ALL')
  const [app, setApp] = usePersistedState('admin_login_app', 'ALL')
  const [search, setSearch] = useSessionState(`admin_login_search_${scope}`, '')
  const [query, setQuery] = useState(search.trim())
  const [page, setPage] = useSessionState(`admin_login_page_${scope}`, 0)
  const [info, setInfo] = useState(null)
  const last = useRef(query)
  useEffect(() => {
    const t = setTimeout(() => { const q = search.trim(); if (q !== last.current) { last.current = q; setPage(0) } setQuery(q) }, 350)
    return () => clearTimeout(t)
  }, [search])
  const data = useRecords(async () => {
    const res = await api.admin.loginLogs.list({ type: type === 'ALL' ? undefined : type, app: app === 'ALL' ? undefined : app, q: query || undefined, userId: user?.id, email: user?.email, page, size: 25 })
    setInfo(res)
    return res?.items || []
  }, 'Could not load the login activity', [type, app, query, page, user, refreshKey])
  const pages = info?.totalPages || 0
  return (
    <>
      {!user && <Stats><Stat label="Sign-ins in 24 hours" value={info?.logins24h ?? '—'} /><Stat label="Failed attempts in 24 hours" value={info?.failed24h ?? '—'} tone={info?.failed24h > 0 ? '#A32D2D' : undefined} /></Stats>}
      {!user && <SearchBar value={search} onChange={setSearch} placeholder="Search email or IP address" />}
      <Row gap={8}><View style={{ flex: 1 }}><Select compact title="Event" value={type} onChange={v => { setType(v); setPage(0) }} options={TYPES} /></View><View style={{ flex: 1 }}><Select compact title="App" value={app} onChange={v => { setApp(v); setPage(0) }} options={APPS} /></View></Row>
      <Records data={data} total={info?.totalElements} resetKey={String(page)} renderItem={r => {
        const [label, color] = EVENTS[r.eventType] || [r.eventType, '#6b7385']
        return <Record key={r.id} title={r.email || '—'} note={formatContactDate(r.createdAt)} badges={<Badge label={label} color={color} />} rows={[{ label: 'Account', value: ROLES[r.role] || '—' }, { label: 'App', value: r.app === 'CALENDAR' ? 'Calendar app' : 'Web app' }, { label: 'Method', value: METHODS[r.method] || '—' }, { label: 'IP address', value: r.ipAddress || '—' }, { label: 'Browser / device', value: device(r), wide: true }, { label: 'Details', value: r.failureReason, wide: true }]} />
      }} />
      {pages > 1 && <Row><Button fill small title="Previous" disabled={page <= 0 || data.loading} onPress={() => setPage(p => p - 1)} /><Text variant="small">Page {page + 1} of {pages}</Text><Button fill small title="Next" disabled={page + 1 >= pages || data.loading} onPress={() => setPage(p => p + 1)} /></Row>}
      <Text variant="small">A sign-out is only recorded when the person uses the Sign Out button; closing the app or an expired session is not shown, and the Calendar app (view only) records sign-ins and failed sign-ins only.</Text>
    </>
  )
}

export const LoginLogSheet = ({ user, onClose }) => <Sheet title="Login log" subtitle={`${user.name} · ${user.email}`} tall onClose={onClose}><LoginLog user={user} /></Sheet>
