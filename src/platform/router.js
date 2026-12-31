import { useMemo } from 'react'
import { router, usePathname } from 'expo-router'

const parent = path => String(path).split('?')[0].replace(/\/+$/, '')

let current = '/'

export function useLocation() {
  const pathname = usePathname()
  current = pathname
  return useMemo(() => ({ pathname }), [pathname])
}

function go(path, { replace = false } = {}) {
  const target = parent(path)
  if (target === parent(current) && !String(path).includes('?')) return
  if (target && current.startsWith(`${target}/`) && router.canDismiss()) router.dismissTo(path)
  else if (replace) router.replace(path)
  else router.navigate(path)
}

export const useNavigate = () => go
