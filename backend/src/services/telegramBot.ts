import { db } from '../db/index.js'
import { users } from '../db/schema.js'
import { eq } from 'drizzle-orm'
import { sendToQuint, processResponseActions, getUserDirectory } from '../routes/chat.js'

const BOT_TOKEN = process.env.QUINT_TELEGRAM_BOT_TOKEN || ''
const TELEGRAM_API = `https://api.telegram.org/bot${BOT_TOKEN}`

let pollingActive = false
let lastUpdateId = 0

/**
 * Send a message via Telegram Bot API.
 */
export async function sendTelegramMessage(chatId: string | number, text: string): Promise<boolean> {
  if (!BOT_TOKEN) {
    console.error('[TelegramBot] No QUINT_TELEGRAM_BOT_TOKEN configured')
    return false
  }

  try {
    const res = await fetch(`${TELEGRAM_API}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'Markdown',
      }),
      signal: AbortSignal.timeout(10000),
    })
    const data = await res.json() as any
    if (!data.ok) {
      console.error(`[TelegramBot] sendMessage failed:`, data.description)
      return false
    }
    return true
  } catch (err: any) {
    console.error(`[TelegramBot] sendMessage error:`, err.message)
    return false
  }
}

/**
 * Send typing indicator.
 */
async function sendTypingAction(chatId: number): Promise<void> {
  try {
    await fetch(`${TELEGRAM_API}/sendChatAction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, action: 'typing' }),
      signal: AbortSignal.timeout(5000),
    })
  } catch {
    // Best effort
  }
}

/**
 * Handle incoming Telegram message — route to Quint.
 */
async function handleMessage(msg: any): Promise<void> {
  const chatId = msg.chat?.id
  const text = msg.text?.trim()
  const fromId = msg.from?.id
  const firstName = msg.from?.first_name || ''
  const username = msg.from?.username || ''

  if (!chatId || !text) return
  // Ignore bot commands like /start for now
  if (text === '/start') {
    await sendTelegramMessage(chatId, '👋 Hoi! Ik ben Quint, de AI assistent van CodeVier. Stuur me een bericht en ik help je verder.')
    return
  }

  console.log(`[TelegramBot] Message from ${firstName} (@${username}, ${fromId}): "${text.substring(0, 80)}"`)

  try {
    // Look up user by telegram ID or name
    // For now, build context from Telegram info
    const contextParts: string[] = []
    contextParts.push(`User: ${firstName}${username ? ` (@${username})` : ''} (Telegram DM)`)
    const contextPrefix = `[${contextParts.join(' | ')}]\n`

    // Per-user session key
    const sessionKey = `agent:main:telegram-dm-${fromId}`

    // Cross-platform capability with user directory
    const userDir = await getUserDirectory()
    const messagingHint = `\n[Cross-platform messaging: To send a message to someone on Discord or Telegram, include [[SEND:platform:userId:message]] in your response. The command will be executed and stripped. Current user Telegram ID: ${fromId}\n\nUser directory:\n${userDir}\n]\n`

    // Show typing
    await sendTypingAction(chatId)

    // Send to Quint
    const rawResponse = await sendToQuint(contextPrefix + text + messagingHint, sessionKey)
    const response = await processResponseActions(rawResponse)

    if (response && response !== 'NO_REPLY') {
      // Telegram max message length is 4096
      const chunks = splitMessage(response, 4096)
      for (const chunk of chunks) {
        await sendTelegramMessage(chatId, chunk)
      }
    }

    console.log(`[TelegramBot] Response sent to ${fromId}`)
  } catch (error: any) {
    console.error(`[TelegramBot] Error handling message:`, error.message)
    await sendTelegramMessage(chatId, '⚠️ Er ging iets mis. Probeer het later opnieuw.')
  }
}

function splitMessage(text: string, maxLen: number): string[] {
  if (text.length <= maxLen) return [text]
  const chunks: string[] = []
  let remaining = text
  while (remaining.length > 0) {
    if (remaining.length <= maxLen) {
      chunks.push(remaining)
      break
    }
    let splitIdx = remaining.lastIndexOf('\n', maxLen)
    if (splitIdx < maxLen * 0.5) splitIdx = maxLen
    chunks.push(remaining.substring(0, splitIdx))
    remaining = remaining.substring(splitIdx).replace(/^\n/, '')
  }
  return chunks
}

/**
 * Long-polling loop to receive updates from Telegram.
 */
async function pollUpdates(): Promise<void> {
  while (pollingActive) {
    try {
      const res = await fetch(`${TELEGRAM_API}/getUpdates`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          offset: lastUpdateId + 1,
          timeout: 30, // Long-poll 30 seconds
          allowed_updates: ['message'],
        }),
        signal: AbortSignal.timeout(40000), // 40s to account for long-poll
      })

      const data = await res.json() as any
      if (data.ok && data.result?.length) {
        for (const update of data.result) {
          lastUpdateId = update.update_id
          if (update.message) {
            // Handle async — don't block polling
            handleMessage(update.message).catch(console.error)
          }
        }
      }
    } catch (error: any) {
      if (pollingActive) {
        console.error(`[TelegramBot] Polling error:`, error.message)
        // Wait before retrying
        await new Promise(r => setTimeout(r, 5000))
      }
    }
  }
}

/**
 * Start the Telegram bot with long-polling.
 */
export function startTelegramBot(): void {
  if (!BOT_TOKEN) {
    console.warn('[TelegramBot] QUINT_TELEGRAM_BOT_TOKEN not set, skipping')
    return
  }
  if (pollingActive) return

  console.log('[TelegramBot] Starting Telegram bot (long-polling)...')
  pollingActive = true

  // Delete any existing webhook so long-polling works
  fetch(`${TELEGRAM_API}/deleteWebhook`, { method: 'POST', signal: AbortSignal.timeout(5000) })
    .then(() => {
      console.log('[TelegramBot] Webhook cleared, starting long-poll')
      pollUpdates()
    })
    .catch((err) => {
      console.error('[TelegramBot] Failed to clear webhook:', err.message)
      pollUpdates() // Try anyway
    })
}

export function stopTelegramBot(): void {
  pollingActive = false
  console.log('[TelegramBot] Stopped')
}
