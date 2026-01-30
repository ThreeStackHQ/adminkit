/**
 * Quint Notifier — sends ACTIONABLE webhook events to Quint via Telegram.
 * 
 * Most events are just logged to the DB (activity_log). Quint only gets
 * notified for events that need human/AI attention:
 * - Review requests (someone needs to act)
 * - Deploy failures (something is broken)
 * - New repo created (needs provisioning)
 * - Repo deleted (needs cleanup)
 * 
 * Everything else: silent. People can check GitHub/OpsHub dashboard.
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

/** Events that warrant a Telegram notification */
const ACTIONABLE_EVENTS = new Set([
  'pr_review_requested',    // Someone needs to review
  'pr_review_submitted',    // Review outcome (approved / changes requested)
  'repo_created',           // Needs provisioning
  'repo_deleted',           // Needs cleanup
])

const QUINT_TELEGRAM_BOT_TOKEN = process.env.QUINT_TELEGRAM_BOT_TOKEN || ''
const QUINT_TELEGRAM_CHAT_ID = process.env.QUINT_TELEGRAM_CHAT_ID || ''

/**
 * Notify Quint about a GitHub event via Telegram.
 * Only sends for actionable events — the rest is silently logged to DB.
 * Non-blocking — errors are logged but don't affect webhook processing.
 */
export async function notifyQuint(event: GitHubEvent): Promise<void> {
  // Always log to console for debugging
  console.log(`[QuintNotifier] Event: ${event.type} for ${event.repo}`)

  // Only send Telegram message for actionable events
  if (!ACTIONABLE_EVENTS.has(event.type)) {
    console.log(`[QuintNotifier] Skipping notification — ${event.type} is not actionable`)
    return
  }

  if (!QUINT_TELEGRAM_BOT_TOKEN || !QUINT_TELEGRAM_CHAT_ID) {
    console.log('[QuintNotifier] Skipping — Telegram bot token or chat ID not configured')
    return
  }

  try {
    const message = formatEventMessage(event)
    if (!message) return

    const response = await fetch(`https://api.telegram.org/bot${QUINT_TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: QUINT_TELEGRAM_CHAT_ID,
        text: message,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(5000),
    })

    if (!response.ok) {
      console.error(`[QuintNotifier] Telegram returned ${response.status}: ${await response.text()}`)
    } else {
      console.log(`[QuintNotifier] Notified: ${event.type} for ${event.repo}`)
    }
  } catch (error: any) {
    console.error(`[QuintNotifier] Failed to notify:`, error.message)
  }
}

function formatEventMessage(event: GitHubEvent): string | null {
  switch (event.type) {
    case 'pr_review_requested':
      return `👀 <b>Review nodig</b>\nPR #${event.number} in ${event.repo}: "${event.title}"\n${event.url}`

    case 'pr_review_submitted': {
      if (event.state === 'approved') {
        return `✅ <b>PR goedgekeurd</b>\n${event.author} approved PR #${event.number} in ${event.repo}: "${event.title}"\n${event.url}`
      }
      if (event.state === 'changes_requested') {
        return `🔄 <b>Changes requested</b>\n${event.author} wil wijzigingen op PR #${event.number} in ${event.repo}: "${event.title}"\n${event.url}`
      }
      // Regular comments on PR reviews — not actionable enough
      return null
    }

    case 'repo_created':
      return `🆕 <b>Nieuwe repo: ${event.repo}</b>\nAangemaakt door ${event.author}.\n${event.details?.description || 'Geen beschrijving.'}\n\n⚡ Provisioning nodig?`

    case 'repo_deleted':
      return `🗑️ <b>Repo verwijderd: ${event.repo}</b>\nDoor ${event.author}. Check of er cleanup nodig is.`

    default:
      return null
  }
}
