import { useState } from 'react'

export default function useGroupedSeeMore(items, { runOf, isClosed, step, resetKey }) {
  const [state, setState] = useState({ key: resetKey, limit: step })
  if (state.key !== resetKey) setState({ key: resetKey, limit: step })
  const limit = state.key === resetKey ? state.limit : step

  let budget = limit
  let remaining = 0
  const shown = []
  for (let i = 0; i < items.length;) {
    const id = runOf(items[i])
    let j = i
    while (j < items.length && runOf(items[j]) === id) j++
    const closed = isClosed(items[i])
    if (closed || budget > 0) {
      shown.push(...items.slice(i, j))
      if (!closed) budget -= j - i
    } else {
      remaining += j - i
    }
    i = j
  }

  return { shown, remaining, showMore: () => setState({ key: resetKey, limit: limit + step }) }
}
