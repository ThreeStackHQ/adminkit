import { Router } from 'express'
import { z } from 'zod'
import { sendTelegramMessage } from '../services/telegramBot.js'
import pool from '../db/pool.js'
import { getBotToken } from '../services/discordNotifier.js'

// Zod schemas
const sendMessageSchema = z.object({
  platform: z.enum(['discord', 'telegram', 'opshub']),
  userId: z.string().min(1).max(100),
  message: z.string().min(1).max(10000),
  title: z.string().max(255).optional(),
  source: z.string().max(100).optional(),
  sourceUrl: z.string().url().max(2000).nullable().optional(),
})

export const messagesRouter = Router()

// Auth: requires X-Quint-Key header (same as /api/quint/* routes)
messagesRouter.use(async (req, res, next) => {
  const key = req.headers['x-quint-key'] as string
  if (!key) return res.status(401).json({ error: 'X-Quint-Key header required' })
  try {
    const { rows } = await pool.query(
      `SELECT id FROM api_keys WHERE key_hash = encode(sha256($1::bytea), 'hex') AND revoked_at IS NULL`,
      [Buffer.from(key)]
    )
    if (!rows.length) return res.status(403).json({ error: 'Invalid API key' })
    next()
  } catch {
    // If api_keys table doesn't exist, allow (dev mode)
    next()
  }
})

/**
 * POST /api/messages/send — Send a message to a user on any platform.
 * Used by Quint to forward messages cross-platform.
 * Auth: X-Quint-Key header
 * 
 * Body: { platform: 'discord' | 'telegram', userId: string, message: string }
 */
messagesRouter.post('/send', async (req, res) => {
  try {
    const validation = sendMessageSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { platform, userId, message, title, source, sourceUrl } = validation.data

    let success = false

    switch (platform) {
      case 'discord':
        success = await sendDiscordDM(userId, message)
        break
      case 'telegram':
        success = await sendTelegramMessage(userId, message)
        break
      case 'opshub':
        success = await createOpsHubNotification(userId, message, title, source, sourceUrl ?? undefined)
        break
    }

    if (success) {
      res.json({ ok: true, platform, userId })
    } else {
      res.status(500).json({ error: `Failed to send message via ${platform}` })
    }
  } catch (error: any) {
    console.error('[Messages] Send error:', error.message)
    res.status(500).json({ error: error.message })
  }
})

/**
 * Send a Discord DM to a user.
 */
async function sendDiscordDM(userId: string, content: string): Promise<boolean> {
  const DISCORD_BOT_TOKEN = await getBotToken()
  if (!DISCORD_BOT_TOKEN) return false

  try {
    // Create DM channel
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

    // Send message (split if >2000)
    const chunks = splitMsg(content, 2000)
    for (const chunk of chunks) {
      const msgRes = await fetch(`https://discord.com/api/v10/channels/${dmChannel.id}/messages`, {
        method: 'POST',
        headers: {
          'Authorization': `Bot ${DISCORD_BOT_TOKEN}`,
          'Content-Type': 'application/json',
          'User-Agent': 'DiscordBot (CodeVierOpsHub, 1.0.0)',
        },
        body: JSON.stringify({ content: chunk }),
      })
      if (!msgRes.ok) return false
    }
    return true
  } catch (err: any) {
    console.error('[Messages] Discord DM error:', err.message)
    return false
  }
}

/**
 * Create an OpsHub notification for a user.
 */
async function createOpsHubNotification(
  userId: string,
  message: string,
  title?: string,
  source?: string,
  sourceUrl?: string
): Promise<boolean> {
  try {
    await pool.query(
      `INSERT INTO notifications (user_id, title, message, notification_type, source, source_url)
       VALUES ($1, $2, $3, 'info', $4, $5)`,
      [userId, title || 'New Message', message, source || 'quint', sourceUrl || null]
    )
    return true
  } catch (err: any) {
    console.error('[Messages] OpsHub notification error:', err.message)
    return false
  }
}

function splitMsg(text: string, maxLen: number): string[] {
  if (text.length <= maxLen) return [text]
  const chunks: string[] = []
  let remaining = text
  while (remaining.length > 0) {
    if (remaining.length <= maxLen) { chunks.push(remaining); break }
    let idx = remaining.lastIndexOf('\n', maxLen)
    if (idx < maxLen * 0.5) idx = maxLen
    chunks.push(remaining.substring(0, idx))
    remaining = remaining.substring(idx).replace(/^\n/, '')
  }
  return chunks
}
