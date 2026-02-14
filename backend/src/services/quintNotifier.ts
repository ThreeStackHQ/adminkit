/**
 * Quint Notifier — two-tier notification system:
 * 
 * 1. Discord #github-events: ALL events (full feed for the team)
 * 2. Telegram (actionable only): Quint decides who to notify
 *    - Review requests, deploy failures, new repos, etc.
 */

interface GitHubEvent {
  type: 'pr_opened' | 'pr_merged' | 'pr_closed' | 'pr_review_requested' | 'pr_review_submitted'
    | 'pr_review_comment' | 'push' | 'issue_opened' | 'issue_closed' | 'issue_comment'
    | 'milestone_created' | 'milestone_closed'
    | 'repo_created' | 'repo_deleted' | 'repo_updated'
  repo: string
  title?: string
  number?: number
  author?: string
  branch?: string
  commitCount?: number
  commits?: Array<{ sha: string; message: string; author: string }>
  url?: string
  body?: string
  state?: string
  details?: Record<string, any>
}

/** Events that warrant a targeted Telegram notification */
const ACTIONABLE_EVENTS = new Set([
  'pr_review_requested',
  'pr_review_submitted',
  'repo_created',
  'repo_deleted',
])

import { getTelegramToken } from './telegramBot.js'
import * as settings from './platformSettingsService.js'

let _cachedChatId: string | null = null
let _chatIdFetchedAt = 0
async function getTelegramChatId(): Promise<string> {
  if (_cachedChatId && Date.now() - _chatIdFetchedAt < 5 * 60 * 1000) return _cachedChatId
  try {
    const id = await settings.get('QUINT_TELEGRAM_CHAT_ID')
    if (id) { _cachedChatId = id; _chatIdFetchedAt = Date.now(); return id }
  } catch {}
  return process.env.QUINT_TELEGRAM_CHAT_ID || ''
}

let _cachedWebhookUrl: string | null = null
let _webhookUrlFetchedAt = 0
async function getDiscordWebhookUrl(): Promise<string> {
  if (_cachedWebhookUrl && Date.now() - _webhookUrlFetchedAt < 5 * 60 * 1000) return _cachedWebhookUrl
  try {
    const url = await settings.get('DISCORD_GITHUB_EVENTS_WEBHOOK')
    if (url) { _cachedWebhookUrl = url; _webhookUrlFetchedAt = Date.now(); return url }
  } catch {}
  return process.env.DISCORD_GITHUB_EVENTS_WEBHOOK || ''
}

/**
 * Notify about a GitHub event.
 * - Always posts to Discord #github-events (full feed)
 * - Actionable events also go to Telegram
 */
export async function notifyQuint(event: GitHubEvent): Promise<void> {
  console.log(`[QuintNotifier] Event: ${event.type} for ${event.repo}`)

  // Fire both in parallel, don't block webhook processing
  await Promise.allSettled([
    postToDiscord(event),
    postToTelegram(event),
  ])
}

// ============================================
// Discord: ALL events → #github-events
// ============================================

async function postToDiscord(event: GitHubEvent): Promise<void> {
  const webhookUrl = await getDiscordWebhookUrl()
  if (!webhookUrl) {
    console.log('[QuintNotifier] Discord webhook not configured')
    return
  }

  try {
    const embed = formatDiscordEmbed(event)
    if (!embed) return

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'GitHub',
        avatar_url: 'https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png',
        embeds: [embed],
      }),
      signal: AbortSignal.timeout(5000),
    })

    if (!response.ok) {
      console.error(`[QuintNotifier] Discord returned ${response.status}: ${await response.text()}`)
    } else {
      console.log(`[QuintNotifier] Discord: ${event.type} for ${event.repo}`)
    }
  } catch (error: any) {
    console.error(`[QuintNotifier] Discord failed:`, error.message)
  }
}

function formatDiscordEmbed(event: GitHubEvent): Record<string, any> | null {
  const repoShort = event.repo.split('/')[1] || event.repo

  switch (event.type) {
    case 'push': {
      const commitList = event.commits
        ?.slice(0, 5)
        .map(c => `[\`${c.sha.slice(0, 7)}\`](${event.url}) ${c.message.split('\n')[0]}`)
        .join('\n') || 'No commits'
      return {
        color: 0x24292e,
        author: { name: `${event.author} pushed to ${event.branch}`, icon_url: `https://github.com/${event.author}.png` },
        title: `${repoShort}: ${event.commitCount} commit(s)`,
        description: commitList,
        url: event.url,
      }
    }

    case 'pr_opened':
      return {
        color: 0x238636,
        author: { name: event.author, icon_url: `https://github.com/${event.author}.png` },
        title: `🔀 PR #${event.number}: ${event.title}`,
        description: event.body?.substring(0, 200) || '',
        url: event.url,
        footer: { text: repoShort },
      }

    case 'pr_merged':
      return {
        color: 0x8957e5,
        author: { name: event.author, icon_url: `https://github.com/${event.author}.png` },
        title: `✅ Merged PR #${event.number}: ${event.title}`,
        url: event.url,
        footer: { text: repoShort },
      }

    case 'pr_closed':
      return {
        color: 0xda3633,
        title: `❌ Closed PR #${event.number}: ${event.title}`,
        url: event.url,
        footer: { text: repoShort },
      }

    case 'pr_review_requested':
      return {
        color: 0xf0883e,
        title: `👀 Review requested: PR #${event.number}`,
        description: event.title,
        url: event.url,
        footer: { text: repoShort },
      }

    case 'pr_review_submitted': {
      const stateEmoji = event.state === 'approved' ? '✅' : event.state === 'changes_requested' ? '🔄' : '💬'
      const stateText = event.state === 'approved' ? 'approved' : event.state === 'changes_requested' ? 'requested changes' : 'reviewed'
      return {
        color: event.state === 'approved' ? 0x238636 : event.state === 'changes_requested' ? 0xf0883e : 0x8b949e,
        author: { name: `${event.author} ${stateText}`, icon_url: `https://github.com/${event.author}.png` },
        title: `${stateEmoji} PR #${event.number}: ${event.title}`,
        url: event.url,
        footer: { text: repoShort },
      }
    }

    case 'pr_review_comment': {
      return {
        color: 0x8b949e,
        author: { name: event.author, icon_url: `https://github.com/${event.author}.png` },
        title: `🗨️ Comment on PR #${event.number}`,
        description: event.body?.substring(0, 200) || '',
        url: event.url,
        footer: { text: repoShort },
      }
    }

    case 'issue_opened':
      return {
        color: 0x238636,
        author: { name: event.author, icon_url: `https://github.com/${event.author}.png` },
        title: `📋 Issue #${event.number}: ${event.title}`,
        description: event.body?.substring(0, 200) || '',
        url: event.url,
        footer: { text: repoShort },
      }

    case 'issue_closed':
      return {
        color: 0x8957e5,
        title: `✔️ Closed issue #${event.number}: ${event.title}`,
        url: event.url,
        footer: { text: repoShort },
      }

    case 'issue_comment':
      return {
        color: 0x8b949e,
        author: { name: event.author, icon_url: `https://github.com/${event.author}.png` },
        title: `💬 Comment on #${event.number}`,
        description: event.body?.substring(0, 200) || '',
        url: event.url,
        footer: { text: repoShort },
      }

    case 'milestone_created':
      return {
        color: 0x238636,
        title: `🏁 Milestone: ${event.title}`,
        url: event.url,
        footer: { text: repoShort },
      }

    case 'milestone_closed':
      return {
        color: 0x8957e5,
        title: `🎉 Milestone completed: ${event.title}`,
        url: event.url,
        footer: { text: repoShort },
      }

    case 'repo_created':
      return {
        color: 0x238636,
        title: `🆕 New repository: ${event.repo}`,
        description: `Created by ${event.author}\n${event.details?.description || 'No description'}`,
        footer: { text: '⚡ Provisioning needed?' },
      }

    case 'repo_deleted':
      return {
        color: 0xda3633,
        title: `🗑️ Repository deleted: ${event.repo}`,
        description: `By ${event.author}`,
      }

    case 'repo_updated':
      return {
        color: 0x8b949e,
        title: `📝 Repository updated: ${event.repo}`,
        description: `Action: ${event.details?.action} by ${event.author}`,
      }

    default:
      return null
  }
}

// ============================================
// Telegram: actionable events only
// ============================================

async function postToTelegram(event: GitHubEvent): Promise<void> {
  if (!ACTIONABLE_EVENTS.has(event.type)) return
  const telegramToken = await getTelegramToken()
  const chatId = await getTelegramChatId()
  if (!telegramToken || !chatId) return

  try {
    const message = formatTelegramMessage(event)
    if (!message) return

    const response = await fetch(`https://api.telegram.org/bot${telegramToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(5000),
    })

    if (!response.ok) {
      console.error(`[QuintNotifier] Telegram returned ${response.status}: ${await response.text()}`)
    } else {
      console.log(`[QuintNotifier] Telegram: ${event.type} for ${event.repo}`)
    }
  } catch (error: any) {
    console.error(`[QuintNotifier] Telegram failed:`, error.message)
  }
}

function formatTelegramMessage(event: GitHubEvent): string | null {
  switch (event.type) {
    case 'pr_review_requested':
      return `👀 <b>Review nodig</b>\nPR #${event.number} in ${event.repo}: "${event.title}"\n${event.url}`

    case 'pr_review_submitted': {
      if (event.state === 'approved')
        return `✅ <b>PR goedgekeurd</b>\n${event.author} approved PR #${event.number} in ${event.repo}\n${event.url}`
      if (event.state === 'changes_requested')
        return `🔄 <b>Changes requested</b>\n${event.author} op PR #${event.number} in ${event.repo}\n${event.url}`
      return null
    }

    case 'repo_created':
      return `🆕 <b>Nieuwe repo: ${event.repo}</b>\nDoor ${event.author}. ⚡ Provisioning nodig?`

    case 'repo_deleted':
      return `🗑️ <b>Repo verwijderd: ${event.repo}</b>\nDoor ${event.author}.`

    default:
      return null
  }
}
