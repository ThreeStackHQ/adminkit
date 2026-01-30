import { Router } from 'express'
import { randomUUID } from 'crypto'
import WebSocket from 'ws'

export const chatRouter = Router()

// Convert HTTP URL to WS URL if needed (Coolify env provides http:// but we need ws://)
function toWsUrl(url: string): string {
  return url.replace(/^http:\/\//, 'ws://').replace(/^https:\/\//, 'wss://')
}

const GATEWAY_URL = toWsUrl(process.env.QUINT_GATEWAY_URL || process.env.GATEWAY_URL || 'ws://localhost:18789')
const GATEWAY_TOKEN = process.env.QUINT_GATEWAY_TOKEN || process.env.GATEWAY_TOKEN || ''
const PROTOCOL_VERSION = 3
const CHAT_TIMEOUT_MS = 120_000 // 2 minutes max wait for response

interface ChatRequest {
  message: string
  context?: {
    page?: string
    projectId?: string
    taskId?: string
    epicId?: string
    projectName?: string
  }
  sessionKey?: string
}

interface GatewayFrame {
  type: 'req' | 'res' | 'event'
  id?: string
  method?: string
  params?: any
  ok?: boolean
  payload?: any
  error?: any
  event?: string
  seq?: number
}

/**
 * Send a message to Quint via the Clawdbot gateway WebSocket and collect the response.
 * 
 * Protocol:
 * 1. Connect to gateway WS
 * 2. May receive connect.challenge event → send connect request with nonce
 * 3. Or directly send connect request
 * 4. Receive hello-ok response
 * 5. Send chat.send request
 * 6. Receive chat events (delta/final/error)
 * 7. Return final response text
 */
async function sendToQuint(message: string, sessionKey: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(GATEWAY_URL, { maxPayload: 25 * 1024 * 1024 })
    const pendingRequests = new Map<string, { resolve: (v: any) => void; reject: (e: Error) => void }>()
    const idempotencyKey = randomUUID()
    let connected = false
    let connectSent = false
    let responseText = ''
    let settled = false

    const cleanup = () => {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close()
      }
    }

    const settle = (error?: Error, result?: string) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      cleanup()
      if (error) reject(error)
      else resolve(result || '')
    }

    const timer = setTimeout(() => {
      settle(new Error('Gateway timeout'))
    }, CHAT_TIMEOUT_MS)

    function sendRequest(method: string, params: any): Promise<any> {
      return new Promise((res, rej) => {
        const id = randomUUID()
        pendingRequests.set(id, { resolve: res, reject: rej })
        const frame: GatewayFrame = { type: 'req', id, method, params }
        ws.send(JSON.stringify(frame))
      })
    }

    function sendConnectRequest(nonce?: string) {
      if (connectSent) return
      connectSent = true

      const params: any = {
        minProtocol: PROTOCOL_VERSION,
        maxProtocol: PROTOCOL_VERSION,
        client: {
          id: 'gateway-client',
          version: '1.0.0',
          platform: 'linux',
          mode: 'backend',
        },
        caps: [],
        auth: {
          token: GATEWAY_TOKEN,
        },
      }

      sendRequest('connect', params)
        .then((helloOk) => {
          connected = true
          // Now send the chat message
          sendChatMessage()
        })
        .catch((err) => {
          settle(new Error(`Gateway connect failed: ${err.message}`))
        })
    }

    function sendChatMessage() {
      const chatParams = {
        sessionKey,
        message,
        idempotencyKey,
      }

      sendRequest('chat.send', chatParams)
        .then((result) => {
          // Initial ack - wait for chat events for the actual response
          // If status is "ok" and no agent run, response may come via chat events
        })
        .catch((err) => {
          settle(new Error(`Chat send failed: ${err.message}`))
        })
    }

    ws.on('open', () => {
      // Wait a bit for potential connect.challenge event, then send connect
      setTimeout(() => {
        if (!connectSent) {
          sendConnectRequest()
        }
      }, 500)
    })

    ws.on('message', (data) => {
      try {
        const frame: GatewayFrame = JSON.parse(data.toString())

        // Handle event frames
        if (frame.type === 'event') {
          if (frame.event === 'connect.challenge') {
            const nonce = frame.payload?.nonce
            sendConnectRequest(nonce)
            return
          }

          if (frame.event === 'chat') {
            const payload = frame.payload
            if (!payload || payload.runId !== idempotencyKey) return

            if (payload.state === 'delta') {
              // Accumulate streaming text
              const text = payload.message?.content?.[0]?.text
              if (text) responseText = text
            } else if (payload.state === 'final') {
              const text = payload.message?.content?.[0]?.text
              if (text) responseText = text
              settle(undefined, responseText)
            } else if (payload.state === 'error') {
              settle(new Error(payload.errorMessage || 'Chat error'))
            }
          }
          return
        }

        // Handle response frames
        if (frame.type === 'res' && frame.id) {
          const pending = pendingRequests.get(frame.id)
          if (!pending) return

          // For chat.send, the initial response is just an ack with status "started"
          // Keep the pending request alive for chat.send until we get a final event
          const status = frame.payload?.status
          if (status === 'started' || status === 'accepted' || status === 'in_flight') {
            // Don't resolve yet - wait for chat events
            return
          }

          pendingRequests.delete(frame.id)
          if (frame.ok) {
            pending.resolve(frame.payload)
          } else {
            pending.reject(new Error(frame.error?.message || 'Gateway request failed'))
          }
        }
      } catch (err) {
        // Ignore parse errors
      }
    })

    ws.on('error', (err) => {
      settle(new Error(`Gateway connection error: ${err.message}`))
    })

    ws.on('close', (code, reason) => {
      settle(new Error(`Gateway closed: ${code} ${reason?.toString() || ''}`))
    })
  })
}

// POST /api/chat — Send a message to Quint
chatRouter.post('/', async (req, res) => {
  try {
    const { message, context, sessionKey: customSessionKey } = req.body as ChatRequest

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Message is required' })
    }

    // Build context-aware prompt with user identity
    let contextPrefix = ''
    if (req.user) {
      contextPrefix += `[User: ${req.user.name || req.user.email} (${req.user.email})] `
    }
    if (context?.page) contextPrefix += `[OpsHub pagina: ${context.page}] `
    if (context?.projectName) contextPrefix += `[Project: ${context.projectName}] `
    if (context?.projectId) contextPrefix += `[ProjectID: ${context.projectId}] `
    if (context?.epicId) contextPrefix += `[EpicID: ${context.epicId}] `
    if (context?.taskId) contextPrefix += `[TaskID: ${context.taskId}] `

    const fullMessage = contextPrefix ? `${contextPrefix}\n${message}` : message

    // Use custom session key or default
    const sessionKey = customSessionKey || 'agent:main:opshub-chat'

    console.log(`[Chat] Sending to Quint: "${fullMessage.substring(0, 100)}..."`)

    const response = await sendToQuint(fullMessage, sessionKey)

    console.log(`[Chat] Quint responded: "${response.substring(0, 100)}..."`)

    res.json({
      response,
      sessionKey,
      timestamp: new Date().toISOString(),
    })
  } catch (error: any) {
    console.error('[Chat] Error:', error.message)
    res.status(502).json({
      error: 'Failed to get response from Quint',
      detail: error.message,
    })
  }
})

// GET /api/chat/health — Check if gateway is reachable
chatRouter.get('/health', async (_req, res) => {
  try {
    const ws = new WebSocket(GATEWAY_URL, { maxPayload: 1024 * 1024 })
    
    const result = await new Promise<{ status: string }>((resolve, reject) => {
      const timer = setTimeout(() => {
        ws.close()
        reject(new Error('timeout'))
      }, 5000)

      ws.on('open', () => {
        clearTimeout(timer)
        ws.close()
        resolve({ status: 'reachable' })
      })

      ws.on('error', (err) => {
        clearTimeout(timer)
        reject(err)
      })
    })

    res.json({ gateway: result.status, url: GATEWAY_URL })
  } catch (error: any) {
    res.json({ gateway: 'unreachable', url: GATEWAY_URL, error: error.message })
  }
})
