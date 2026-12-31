import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../../context/AppContext'
import { getErrorMessage } from '../../utils/errorMessages'
import { onLiveRefresh } from '../../utils/liveRefresh'

const SIZE = 20
const unique = rows => rows.filter((r, i) => rows.findIndex(x => x.id === r.id) === i)

export default function usePagedList(source, { search, status, outcome }, problem) {
  const { addToast } = useApp()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [counts, setCounts] = useState(null)
  const latest = useRef(0)
  const loaded = useRef(0)
  loaded.current = page
  const query = search.trim()
  const loadCounts = useCallback(() => { source.counts().then(r => { if (r) setCounts(r) }).catch(() => {}) }, [source])
  const load = useCallback(async (no, replace) => {
    const ticket = ++latest.current
    setLoading(true)
    try {
      const res = await source.list({ search: query, status, outcome, page: no, size: SIZE })
      if (ticket !== latest.current) return
      const rows = res?.content || []
      setItems(prev => (replace ? rows : unique([...prev, ...rows])))
      const info = res?.page
      const last = typeof res?.last === 'boolean' ? res.last : info && Number.isFinite(info.totalPages) ? info.number + 1 >= info.totalPages : rows.length < SIZE
      setHasMore(!last && rows.length > 0)
      setPage(no)
    } catch (e) {
      if (ticket !== latest.current) return
      addToast(getErrorMessage(e, problem), 'error')
      if (!replace) setHasMore(false)
    } finally {
      if (ticket === latest.current) setLoading(false)
    }
  }, [source, query, status, outcome])
  const quiet = useCallback(async () => {
    const ticket = latest.current
    try {
      const pages = await Promise.all(Array.from({ length: loaded.current + 1 }, (_, n) => source.list({ search: query, status, outcome, page: n, size: SIZE })))
      if (ticket === latest.current) setItems(unique(pages.flatMap(r => r?.content || [])))
    } catch {}
  }, [source, query, status, outcome])
  useEffect(() => { loadCounts() }, [loadCounts])
  useEffect(() => {
    const timer = setTimeout(() => load(0, true), query ? 300 : 0)
    return () => clearTimeout(timer)
  }, [load])
  useEffect(() => onLiveRefresh(() => { loadCounts(); if (!loading) quiet() }), [quiet, loading, loadCounts])
  return {
    items, counts, loading, hasMore,
    more: () => { if (hasMore && !loading) load(page + 1, false) },
    reload: () => { loadCounts(); return load(0, true) },
    replace: item => { setItems(prev => prev.map(x => (x.id === item.id ? item : x))); loadCounts() },
    prepend: item => { setItems(prev => [item, ...prev.filter(x => x.id !== item.id)]); loadCounts() },
    drop: id => { setItems(prev => prev.filter(x => x.id !== id)); loadCounts() },
  }
}
