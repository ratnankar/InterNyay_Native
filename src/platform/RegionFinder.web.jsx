import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { REGION_SCRIPT } from './regionScript'

const { load, region } = new Function(`${REGION_SCRIPT}; return { load: load, region: region }`)()

export default forwardRef(function RegionFinder({ uri }, ref) {
  const page = useRef(null)
  useEffect(() => {
    let live = true
    page.current = null
    if (uri) load(uri).then(p => { if (live) page.current = p }).catch(() => {})
    return () => { live = false }
  }, [uri])
  useImperativeHandle(ref, () => ({ find: async (x, y) => (page.current ? region(page.current, x, y) : null) }), [])
  return null
})
