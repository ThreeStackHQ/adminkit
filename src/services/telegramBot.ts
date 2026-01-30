/**
 * Telegram messaging utilities for Quint.
 * Only outbound — receiving is handled by the existing Quint Telegram bot.
 */

const BOT_TOKEN = process.env.QUINT_TELEGRAM_BOT_TOKEN || ''
const TELEGRAM_API = `https://api.telegram.org/bot${BOT_TOKEN}`

/**
 * Send a message via Telegram Bot API.
 */
export async function sendTelegramMessage(chatId: string | number, text: string): Promise<boolean> {
  if (!BOT_TOKEN) {
    console.error('[Telegram] No QUINT_TELEGRAM_BOT_TOKEN configured')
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
      console.error(`[Telegram] sendMessage failed:`, data.description)
      return false
    }
    return true
  } catch (err: any) {
    console.error(`[Telegram] sendMessage error:`, err.message)
    return false
  }
}

// No-op stubs — Telegram bot already runs on the Quint gateway
export function startTelegramBot(): void {
  console.log('[Telegram] Send-only mode (receiving handled by Quint gateway)')
}
export function stopTelegramBot(): void {}
