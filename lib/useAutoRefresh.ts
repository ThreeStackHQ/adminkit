'use client'

import { useEffect, useRef, useCallback } from 'react'

const POLL_INTERVAL = 15_000 // 15 seconds
const listeners = new Set<() => void>()

/**
 * Global mutation trigger — call this after any create/update/delete action.
 * All pages listening via useAutoRefresh will immediately refetch.
 */
export function triggerRefresh() {
  listeners.forEach((fn) => fn())
}

/**
 * Hook that calls `onRefresh` periodically and on mutation events.
 * 
 * Usage:
 *   useAutoRefresh(loadData)
 */
export function useAutoRefresh(onRefresh: () => void, intervalMs = POLL_INTERVAL) {
  const callbackRef = useRef(onRefresh)
  callbackRef.current = onRefresh

  const stableRefresh = useCallback(() => {
    callbackRef.current()
  }, [])

  // Register for mutation-triggered refreshes
  useEffect(() => {
    listeners.add(stableRefresh)
    return () => { listeners.delete(stableRefresh) }
  }, [stableRefresh])

  // Background polling
  useEffect(() => {
    const id = setInterval(stableRefresh, intervalMs)
    return () => clearInterval(id)
  }, [stableRefresh, intervalMs])
}
