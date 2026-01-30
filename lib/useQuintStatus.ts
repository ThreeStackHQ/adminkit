'use client'

import { useState, useEffect, useRef, useCallback } from 'react'

export interface QuintState {
  status: 'idle' | 'thinking' | 'chatting' | 'reviewing' | 'coding' | 'assigning' | 'sleeping'
  platform: 'discord' | 'telegram' | 'opshub' | 'vscode' | null
  activity: string
  startedAt: string
  user?: string
}

const DEFAULT_STATE: QuintState = {
  status: 'idle',
  platform: null,
  activity: '',
  startedAt: new Date().toISOString(),
}

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL || 'http://localhost:3001'

export function useQuintStatus(): { state: QuintState; connected: boolean } {
  const [state, setState] = useState<QuintState>(DEFAULT_STATE)
  const [connected, setConnected] = useState(false)
  const eventSourceRef = useRef<EventSource | null>(null)
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/quint/status`)
      if (res.ok) {
        const data = await res.json()
        setState(data)
      }
    } catch {
      // Ignore fetch errors during polling
    }
  }, [])

  const startPolling = useCallback(() => {
    if (pollIntervalRef.current) return
    fetchStatus()
    pollIntervalRef.current = setInterval(fetchStatus, 5000)
  }, [fetchStatus])

  const stopPolling = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current)
      pollIntervalRef.current = null
    }
  }, [])

  const connectSSE = useCallback(() => {
    // Clean up existing connection
    if (eventSourceRef.current) {
      eventSourceRef.current.close()
    }

    try {
      const es = new EventSource(`${API_BASE}/api/quint/status/stream`)
      eventSourceRef.current = es

      es.onopen = () => {
        setConnected(true)
        stopPolling()
      }

      es.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data)
          setState(data)
        } catch {
          // Ignore parse errors
        }
      }

      es.onerror = () => {
        es.close()
        eventSourceRef.current = null
        setConnected(false)

        // Fall back to polling
        startPolling()

        // Try to reconnect SSE after 10s
        if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current)
        reconnectTimerRef.current = setTimeout(connectSSE, 10_000)
      }
    } catch {
      // SSE not available, use polling
      startPolling()
    }
  }, [startPolling, stopPolling])

  useEffect(() => {
    connectSSE()

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close()
        eventSourceRef.current = null
      }
      stopPolling()
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current)
        reconnectTimerRef.current = null
      }
    }
  }, [connectSSE, stopPolling])

  return { state, connected }
}
