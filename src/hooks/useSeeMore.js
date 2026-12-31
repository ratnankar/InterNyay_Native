import { useState } from 'react'

export default function useSeeMore(items, resetKey = '', step = 20) {
  const [state, setState] = useState({ key: resetKey, count: step })
  if (state.key !== resetKey) setState({ key: resetKey, count: step })
  const count = state.key === resetKey ? state.count : step

  return {
    visible: items.slice(0, count),
    remaining: Math.max(items.length - count, 0),
    showMore: () => setState({ key: resetKey, count: count + step }),
  }
}
