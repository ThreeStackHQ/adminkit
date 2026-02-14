/**
 * Telegram messaging utilities for Quint.
 * Only outbound — receiving is handled by the existing Quint Telegram bot.
 */
import * as settings from './platformSettingsService.js'

let _cachedToken: string | null = null
let _tokenFetchedAt = 0

export async function getTelegramToken(): Promise<string> {
  if (_cachedToken && Date.now() - _tokenFetchedAt < 5 * 60 * 1000) return _cachedToken
  try {
    const token = await settings.get('QUINT_TELEGRAM_BOT_TOKEN')
    if (token) {
      _cachedToken = token
      _tokenFetchedAt = Date.now()
      return token
    }
  } catch { /* DB not ready yet */ }
  return process.env.QUINT_TELEGRAM_BOT_TOKEN || ''
}

/**
 * Send a message via Telegram Bot API.
 */
export async function sendTelegramMessage(chatId: string | number, text: string): Promise<boolean> {
  const token = await getTelegramToken()
  if (!token) {
    console.error('[Telegram] No QUINT_TELEGRAM_BOT_TOKEN configured')
    return false
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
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
