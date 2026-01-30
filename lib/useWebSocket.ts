'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { getAuthToken } from './auth'

const WS_BASE =
  process.env.NEXT_PUBLIC_BACKEND_WS_URL ||
  (typeof window !== 'undefined'
    ? `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.hostname}:3001`
    : 'ws://localhost:3001')

interface WSMessage {
  channel: string
  data: any
}

interface UseWebSocketReturn {
  lastMessage: WSMessage | null
  connected: boolean
  error: string | null
}

/**
 * Real-time WebSocket hook for the live dashboard.
 * Connects to /ws/live, subscribes to the given channels,
 * and auto-reconnects on disconnect.
 */
export function useWebSocket(channels: string[]): UseWebSocketReturn {
  const [lastMessage, setLastMessage] = useState<WSMessage | null>(null)
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mountedRef = useRef(true)
  const channelsRef = useRef(channels)
  channelsRef.current = channels

  const connect = useCallback(() => {
    if (!mountedRef.current) return

    const token = getAuthToken()
    const url = `${WS_BASE}/ws/live${token ? `?token=${encodeURIComponent(token)}` : ''}`

    try {
      const ws = new WebSocket(url)
      wsRef.current = ws

      ws.onopen = () => {
        if (!mountedRef.current) return
        setConnected(true)
        setError(null)
        // Subscribe to channels
        ws.send(JSON.stringify({ type: 'subscribe', channels: channelsRef.current }))
      }

      ws.onmessage = (event) => {
        if (!mountedRef.current) return
        try {
          const msg = JSON.parse(event.data)
          if (msg.channel && msg.data) {
            setLastMessage(msg)
          }
        } catch {
          // ignore non-JSON
        }
      }

      ws.onclose = () => {
        if (!mountedRef.current) return
        setConnected(false)
        // Auto-reconnect after 3s
        reconnectTimer.current = setTimeout(connect, 3000)
      }

      ws.onerror = () => {
        if (!mountedRef.current) return
        setError('WebSocket connection failed')
        ws.close()
      }
    } catch {
      setError('Failed to create WebSocket')
      reconnectTimer.current = setTimeout(connect, 5000)
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    connect()

    return () => {
      mountedRef.current = false
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current)
      if (wsRef.current) {
        wsRef.current.close()
        wsRef.current = null
      }
    }
  }, [connect])

  return { lastMessage, connected, error }
}
