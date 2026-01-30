import { Router } from 'express'
import { randomUUID } from 'crypto'
import WebSocket from 'ws'
import pool from '../db/pool.js'
import { sendTelegramMessage } from '../services/telegramBot.js'
import { setQuintStatus, setQuintStatusWithReset } from '../services/quintStatus.js'
import { checkAndTriggerCoding } from '../services/quintCodingTrigger.js';

export const chatRouter = Router()

const DISCORD_BOT_TOKEN = process.env.DISCORD_BOT_TOKEN || ''

/**
 * Process Quint's response for cross-platform send commands.
 * Format: [[SEND:platform:userId:message]]
 * Example: [[SEND:discord:123456789:Je taak is goedgekeurd!]]
 * Example: [[SEND:telegram:345735817:Hier is je update]]
 * 
 * Returns the cleaned response (commands stripped) and executes the sends.
 */
/**
 * Get a compact user directory with platform IDs for cross-platform messaging.
 * Cached for 60 seconds to avoid hitting DB on every message.
 */
let userDirCache: { data: string; ts: number } | null = null
async function getUserDirectory(): Promise<string> {
  if (userDirCache && Date.now() - userDirCache.ts < 60000) return userDirCache.data
  try {
    const { rows } = await pool.query(`
      SELECT name, email, discord_id, telegram_id FROM users 
      WHERE discord_id IS NOT NULL OR telegram_id IS NOT NULL
      ORDER BY name
    `)
    const lines = rows.map(u => {
      const ids: string[] = []
      if (u.discord_id) ids.push(`discord:${u.discord_id}`)
      if (u.telegram_id) ids.push(`telegram:${u.telegram_id}`)
      return `- ${u.name || u.email}: ${ids.join(', ')}`
    })
    const data = lines.length > 0 ? lines.join('\n') : 'No users with platform IDs found'
    userDirCache = { data, ts: Date.now() }
    return data
  } catch {
    return 'User directory unavailable'
  }
}

export async function processResponseActions(response: string): Promise<string> {
  const sendPattern = /\[\[SEND:(discord|telegram):(\d+):([\s\S]*?)\]\]/g
  let match
  const actions: Array<{ platform: string; userId: string; message: string }> = []

  while ((match = sendPattern.exec(response)) !== null) {
    actions.push({
      platform: match[1],
      userId: match[2],
      message: match[3].trim(),
    })
  }

  // Execute sends in background
  for (const action of actions) {
    try {
      if (action.platform === 'telegram') {
        await sendTelegramMessage(action.userId, action.message)
        console.log(`[Chat] Sent Telegram message to ${action.userId}`)
      } else if (action.platform === 'discord') {
        await sendDiscordDM(action.userId, action.message)
        console.log(`[Chat] Sent Discord DM to ${action.userId}`)
      }
    } catch (err: any) {
      console.error(`[Chat] Failed to send ${action.platform} message:`, err.message)
    }
  }

  // Strip send commands from response shown to user
  return response.replace(sendPattern, '').trim()
}

async function sendDiscordDM(userId: string, content: string): Promise<boolean> {
  if (!DISCORD_BOT_TOKEN) return false
  try {
    const dmRes = await fetch('https://discord.com/api/v10/users/@me/channels', {
      method: 'POST',
      headers: {
        'Authorization': `Bot ${DISCORD_BOT_TOKEN}`,
        'Content-Type': 'application/json',
        'User-Agent': 'DiscordBot (CodeVierOpsHub, 1.0.0)',
      },
      body: JSON.stringify({ recipient_id: userId }),
    })
    if (!dmRes.ok) return false
    const dmChannel = await dmRes.json() as { id: string }

    const msgRes = await fetch(`https://discord.com/api/v10/channels/${dmChannel.id}/messages`, {
      method: 'POST',
      headers: {
        'Authorization': `Bot ${DISCORD_BOT_TOKEN}`,
        'Content-Type': 'application/json',
        'User-Agent': 'DiscordBot (CodeVierOpsHub, 1.0.0)',
      },
      body: JSON.stringify({ content }),
    })
    return msgRes.ok
  } catch {
    return false
  }
}

/**
 * Fetch live data for the current page to give Quint full context.
 * Returns a concise text summary of what's visible on the page.
 */
async function fetchPageData(page?: string, context?: Record<string, string>): Promise<string | null> {
  if (!page) return null

  try {
    if (page === '/reports' || page.startsWith('/reports')) {
      const { rows } = await pool.query(`
        SELECT br.report_number, br.type, br.status, br.description, br.reporter_discord_name,
               br.created_at, br.display_id, br.support_code,
               p.name as project_name,
               t.title as task_title, t.status as task_status
        FROM bug_reports br
        LEFT JOIN projects p ON br.project_id = p.id
        LEFT JOIN tasks t ON br.task_id = t.id
        ORDER BY br.created_at DESC LIMIT 20
      `)
      if (!rows.length) return 'Geen reports gevonden.'
      return rows.map(r => 
        `${r.display_id || `#${r.report_number}`} [${r.type}] ${r.status} — "${r.description?.substring(0, 80)}" (${r.project_name || '?'}, by ${r.reporter_discord_name || '?'}${r.task_title ? `, taak: ${r.task_title} [${r.task_status}]` : ''})`
      ).join('\n')
    }

    if (page === '/tasks' || page.startsWith('/tasks')) {
      const selectedTaskId = context?.selectedTaskId || context?.param_task
      if (selectedTaskId) {
        const { rows } = await pool.query(`
          SELECT t.display_id, t.title, t.description, t.status, t.priority, t.is_code_task,
                 p.name as project_name, e.title as epic_title,
                 u.name as assignee_name
          FROM tasks t
          LEFT JOIN projects p ON t.project_id = p.id
          LEFT JOIN epics e ON t.epic_id = e.id
          LEFT JOIN users u ON t.assignee_id = u.id
          WHERE t.id = $1
        `, [selectedTaskId])
        if (rows[0]) {
          const t = rows[0]
          return `Geselecteerde taak: ${t.display_id || ''} ${t.title}\nStatus: ${t.status} | Prioriteit: ${t.priority} | Code: ${t.is_code_task ? 'ja' : 'nee'}\nProject: ${t.project_name || '?'} | Epic: ${t.epic_title || 'geen'} | Assignee: ${t.assignee_name || 'niemand'}\nBeschrijving: ${t.description || 'geen'}`
        }
      }
      // No specific task selected — show summary by status
      const { rows } = await pool.query(`
        SELECT t.status, COUNT(*)::int as count FROM tasks t GROUP BY t.status ORDER BY count DESC
      `)
      const { rows: recent } = await pool.query(`
        SELECT t.display_id, t.title, t.status, t.priority, p.name as project_name
        FROM tasks t LEFT JOIN projects p ON t.project_id = p.id
        WHERE t.status NOT IN ('done', 'cancelled')
        ORDER BY t.created_at DESC LIMIT 10
      `)
      let out = 'Taken overzicht:\n'
      out += rows.map(r => `  ${r.status}: ${r.count}`).join('\n')
      if (recent.length) {
        out += '\n\nRecente open taken:\n'
        out += recent.map(r => `  ${r.display_id || '?'} [${r.status}/${r.priority}] ${r.title} (${r.project_name || '?'})`).join('\n')
      }
      return out
    }

    if (page.startsWith('/projects/') && page.split('/').length >= 3) {
      const projectId = context?.selectedProjectId
      if (projectId) {
        const { rows: tasks } = await pool.query(`
          SELECT t.display_id, t.title, t.status, t.priority, u.name as assignee
          FROM tasks t LEFT JOIN users u ON t.assignee_id = u.id
          WHERE t.project_id = $1 ORDER BY t.created_at DESC LIMIT 15
        `, [projectId])
        const { rows: epics } = await pool.query(`
          SELECT e.display_id, e.title, e.status FROM epics e WHERE e.project_id = $1
        `, [projectId])
        let out = ''
        if (epics.length) {
          out += 'Epics:\n' + epics.map(e => `  ${e.display_id || '?'} [${e.status}] ${e.title}`).join('\n') + '\n\n'
        }
        if (tasks.length) {
          out += 'Taken:\n' + tasks.map(t => `  ${t.display_id || '?'} [${t.status}/${t.priority}] ${t.title}${t.assignee ? ` → ${t.assignee}` : ''}`).join('\n')
        }
        return out || null
      }
    }

    if (page === '/projects') {
      const { rows } = await pool.query(`
        SELECT p.display_id, p.name, p.status, bu.name as bu_name,
               (SELECT COUNT(*)::int FROM tasks t WHERE t.project_id = p.id AND t.status NOT IN ('done','cancelled')) as open_tasks
        FROM projects p LEFT JOIN business_units bu ON p.business_unit_id = bu.id
        WHERE p.status = 'active' ORDER BY p.name
      `)
      return rows.map(p => `${p.display_id || '?'} [${p.bu_name || '?'}] ${p.name} — ${p.open_tasks} open taken`).join('\n')
    }

    if (page === '/epics' || page.startsWith('/epics')) {
      const { rows } = await pool.query(`
        SELECT e.display_id, e.title, e.status, p.name as project_name,
               (SELECT COUNT(*)::int FROM tasks t WHERE t.epic_id = e.id) as total_tasks,
               (SELECT COUNT(*)::int FROM tasks t WHERE t.epic_id = e.id AND t.status = 'done') as done_tasks
        FROM epics e LEFT JOIN projects p ON e.project_id = p.id
        ORDER BY e.created_at DESC LIMIT 15
      `)
      return rows.map(e => `${e.display_id || '?'} [${e.status}] ${e.title} (${e.project_name || '?'}) — ${e.done_tasks}/${e.total_tasks} taken done`).join('\n')
    }


    if (page === '/reviews' || page.startsWith('/reviews')) {
      const { rows: stats } = await pool.query(`
        SELECT 
          COUNT(*)::int as total,
          COUNT(*) FILTER (WHERE rating = 'looks_good')::int as good,
          COUNT(*) FILTER (WHERE rating = 'suggestions')::int as suggestions,
          COUNT(*) FILTER (WHERE rating = 'issues_found')::int as issues
        FROM pr_reviews
      `)
      const s = stats[0]
      const { rows: reviews } = await pool.query(`
        SELECT pr.pr_number, pr.pr_title, pr.pr_author, pr.repo_full_name, pr.rating,
               pr.review_text, pr.created_at, pr.pr_url,
               p.name as project_name
        FROM pr_reviews pr
        LEFT JOIN projects p ON pr.project_id = p.id
        ORDER BY pr.created_at DESC LIMIT 10
      `)
      let out = `Reviews overzicht: ${s.total} totaal (good: ${s.good}, suggestions: ${s.suggestions}, issues: ${s.issues})\n\n`
      if (reviews.length) {
        out += 'Recente reviews:\n'
        out += reviews.map((r: any) => 
          `  PR #${r.pr_number} "${r.pr_title}" (${r.repo_full_name}) - ${r.rating} by ${r.pr_author || '?'} (${r.project_name || '?'})\n  Preview: ${r.review_text?.substring(0, 150)}...`
        ).join('\n\n')
      }
      return out
    }

    if (page === '/') {
      const { rows: stats } = await pool.query(`
        SELECT 
          (SELECT COUNT(*)::int FROM projects WHERE status = 'active') as active_projects,
          (SELECT COUNT(*)::int FROM tasks WHERE status NOT IN ('done','cancelled')) as open_tasks,
          (SELECT COUNT(*)::int FROM tasks WHERE priority = 'critical' AND status NOT IN ('done','cancelled')) as critical_tasks,
          (SELECT COUNT(*)::int FROM bug_reports WHERE status = 'pending_approval') as pending_reports
      `)
      const s = stats[0]
      return `Dashboard: ${s.active_projects} actieve projecten, ${s.open_tasks} open taken (${s.critical_tasks} critical), ${s.pending_reports} pending reports`
    }

    return null
  } catch (error: any) {
    console.error('[Chat] Failed to fetch page data:', error.message)
    return null
  }
}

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
  context?: Record<string, string>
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
export { getUserDirectory }

export async function sendToQuint(message: string, sessionKey: string, _timeout?: number): Promise<string> {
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

    // Build context-aware prompt with user identity + page context + live data
    const contextParts: string[] = []
    if (req.user) {
      contextParts.push(`User: ${req.user.name || req.user.email} (${req.user.email})`)
    }
    if (context && typeof context === 'object') {
      for (const [key, value] of Object.entries(context)) {
        if (value && typeof value === 'string') {
          contextParts.push(`${key}: ${value}`)
        }
      }
    }

    const contextHeader = contextParts.length > 0
      ? `[${contextParts.join(' | ')}]\n`
      : ''

    // Fetch live page data based on current page
    const pageData = await fetchPageData(context?.page, context)
    const dataBlock = pageData ? `\n---\nHuidige pagina data:\n${pageData}\n---\n` : ''

    const fullMessage = contextHeader + message + dataBlock

    // Use custom session key or default
    const sessionKey = customSessionKey || 'agent:main:opshub-chat'

    console.log(`[Chat] Sending to Quint: "${fullMessage.substring(0, 100)}..."`)

    // Track Quint status: thinking
    setQuintStatus({
      status: 'thinking',
      platform: 'opshub',
      activity: 'Denkt na...',
      user: req.user?.name || req.user?.email || undefined,
    })

    const rawResponse = await sendToQuint(fullMessage, sessionKey)

    // Process cross-platform send commands
    const response = await processResponseActions(rawResponse)

    console.log(`[Chat] Quint responded: "${response.substring(0, 100)}..."`)

    // Check if Quint wants to trigger coding
    checkAndTriggerCoding(response, sessionKey).catch(err => console.error('[CodingTrigger]', err.message));

    // Track Quint status: chatting, then auto-reset to idle
    setQuintStatusWithReset({
      status: 'chatting',
      platform: 'opshub',
      activity: 'Chat met ' + (req.user?.name || req.user?.email || 'iemand'),
      user: req.user?.name || req.user?.email || undefined,
    }, 10_000)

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
