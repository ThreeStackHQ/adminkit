/**
 * WebSocket server for real-time dashboard updates.
 * Path: /ws/live?token=JWT
 *
 * Clients send JSON messages to subscribe/unsubscribe:
 *   { "type": "subscribe",   "channels": ["tasks","activity"] }
 *   { "type": "unsubscribe", "channels": ["tasks"] }
 *
 * Server pushes:
 *   { "channel": "tasks", "data": { action: "updated", task: {...} } }
 */

import { WebSocketServer, WebSocket } from 'ws'
import type { Server } from 'http'
import { URL } from 'url'
import { verifyToken, AuthUser } from '../middleware/auth.js'
import { eventBus } from './eventBus.js'
import { onQuintStatusChange, getQuintStatus } from './quintStatus.js'

const VALID_CHANNELS = new Set([
  'tasks',
  'activity',
  'deploys',
  'notifications',
  'sessions',
  'quint-status',
  'monitoring',
  'office',
])

interface LiveClient {
  ws: WebSocket
  user: AuthUser | null
  channels: Set<string>
  alive: boolean
}

let clients: Set<LiveClient> = new Set()

export function setupWebSocket(server: Server) {
  const wss = new WebSocketServer({ server, path: '/ws/live' })

  // ---- heartbeat (30 s) ----
  const heartbeat = setInterval(() => {
    for (const client of clients) {
      if (!client.alive) {
        client.ws.terminate()
        clients.delete(client)
        continue
      }
      client.alive = false
      client.ws.ping()
    }
  }, 30_000)

  wss.on('close', () => clearInterval(heartbeat))

  wss.on('connection', (ws, req) => {
    // ---- authenticate via ?token= query param ----
    let user: AuthUser | null = null
    try {
      const url = new URL(req.url || '', `http://${req.headers.host}`)
      const token = url.searchParams.get('token')
      if (token) {
        user = verifyToken(token)
      }
    } catch {
      // anonymous connection — limited channels
    }

    const client: LiveClient = { ws, user, channels: new Set(), alive: true }
    clients.add(client)

    ws.on('pong', () => {
      client.alive = true
    })

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString())

        if (msg.type === 'subscribe' && Array.isArray(msg.channels)) {
          for (const ch of msg.channels) {
            if (VALID_CHANNELS.has(ch)) {
              // notifications channel requires auth
              if (ch === 'notifications' && !client.user) continue
              client.channels.add(ch)
            }
          }
          send(ws, { type: 'subscribed', channels: [...client.channels] })
        }

        if (msg.type === 'unsubscribe' && Array.isArray(msg.channels)) {
          for (const ch of msg.channels) {
            client.channels.delete(ch)
          }
          send(ws, { type: 'subscribed', channels: [...client.channels] })
        }

        if (msg.type === 'ping') {
          send(ws, { type: 'pong' })
        }
      } catch {
        // ignore malformed messages
      }
    })

    ws.on('close', () => {
      clients.delete(client)
    })

    // welcome
    send(ws, {
      type: 'connected',
      availableChannels: [...VALID_CHANNELS],
      authenticated: !!user,
    })
  })

  // ---- bridge eventBus → WebSocket clients ----
  for (const channel of VALID_CHANNELS) {
    eventBus.on(channel, (data) => {
      broadcast(channel, data)
    })
  }

  // ---- bridge quintStatus → WebSocket clients ----
  onQuintStatusChange((state) => {
    broadcast('quint-status', state)
  })

  console.log('🔌 WebSocket server attached at /ws/live')
}

function send(ws: WebSocket, data: any) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data))
  }
}

function broadcast(channel: string, data: any) {
  const payload = JSON.stringify({ channel, data })
  for (const client of clients) {
    if (!client.channels.has(channel)) continue
    // notifications are user-scoped
    if (
      channel === 'notifications' &&
      data?.notification?.userId &&
      client.user?.id !== data.notification.userId
    ) {
      continue
    }
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload)
    }
  }
}
