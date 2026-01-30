/**
 * Quint Notifier — sends webhook events to Quint's gateway
 * so Quint becomes instantly aware of GitHub activity.
 * 
 * Uses the Clawdbot gateway REST API to inject a system message
 * into Quint's main session.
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

const QUINT_GATEWAY_URL = process.env.QUINT_GATEWAY_URL || ''  // e.g. http://172.17.0.1:18789
const QUINT_GATEWAY_TOKEN = process.env.QUINT_GATEWAY_TOKEN || ''

/**
 * Notify Quint about a GitHub event.
 * Non-blocking — errors are logged but don't affect webhook processing.
 */
export async function notifyQuint(event: GitHubEvent): Promise<void> {
  if (!QUINT_GATEWAY_URL || !QUINT_GATEWAY_TOKEN) {
    console.log('[QuintNotifier] Skipping — gateway URL or token not configured')
    return
  }

  try {
    const message = formatEventMessage(event)
    if (!message) return

    const response = await fetch(`${QUINT_GATEWAY_URL}/api/sessions/main/message`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${QUINT_GATEWAY_TOKEN}`,
      },
      body: JSON.stringify({
        role: 'system',
        content: `[GitHub Event] ${message}`,
      }),
      signal: AbortSignal.timeout(5000),
    })

    if (!response.ok) {
      console.error(`[QuintNotifier] Gateway returned ${response.status}: ${await response.text()}`)
    } else {
      console.log(`[QuintNotifier] Sent ${event.type} event for ${event.repo}`)
    }
  } catch (error: any) {
    console.error(`[QuintNotifier] Failed to notify:`, error.message)
  }
}

function formatEventMessage(event: GitHubEvent): string | null {
  switch (event.type) {
    case 'pr_opened':
      return `🔀 PR #${event.number} opened in ${event.repo}: "${event.title}" by ${event.author}. URL: ${event.url}`

    case 'pr_merged':
      return `✅ PR #${event.number} merged in ${event.repo}: "${event.title}" by ${event.author}. URL: ${event.url}`

    case 'pr_closed':
      return `❌ PR #${event.number} closed (not merged) in ${event.repo}: "${event.title}". URL: ${event.url}`

    case 'pr_review_requested':
      return `👀 Review requested on PR #${event.number} in ${event.repo}: "${event.title}". URL: ${event.url}`

    case 'push':
      const commitSummary = event.commits
        ?.map(c => `  • ${c.sha} ${c.message}`)
        .join('\n') || ''
      return `📦 ${event.commitCount} commit(s) pushed to ${event.branch} in ${event.repo}${commitSummary ? '\n' + commitSummary : ''}`

    case 'issue_opened':
      return `📋 Issue #${event.number} opened in ${event.repo}: "${event.title}" by ${event.author}. URL: ${event.url}`

    case 'issue_closed':
      return `✔️ Issue #${event.number} closed in ${event.repo}: "${event.title}". URL: ${event.url}`

    case 'issue_comment': {
      const snippet = event.body ? event.body.substring(0, 200) : ''
      return `💬 ${event.author} commented on #${event.number} in ${event.repo}: "${snippet}". URL: ${event.url}`
    }

    case 'pr_review_submitted': {
      const stateEmoji = event.state === 'approved' ? '✅' : event.state === 'changes_requested' ? '🔄' : '💬'
      const stateText = event.state === 'approved' ? 'approved' : event.state === 'changes_requested' ? 'requested changes on' : 'reviewed'
      return `${stateEmoji} ${event.author} ${stateText} PR #${event.number} in ${event.repo}: "${event.title}". URL: ${event.url}`
    }

    case 'pr_review_comment': {
      const snippet = event.body ? event.body.substring(0, 200) : ''
      return `🗨️ ${event.author} commented on PR #${event.number} in ${event.repo}: "${snippet}". URL: ${event.url}`
    }

    case 'milestone_created':
      return `🏁 Milestone created in ${event.repo}: "${event.title}". URL: ${event.url}`

    case 'milestone_closed':
      return `🎉 Milestone closed in ${event.repo}: "${event.title}". URL: ${event.url}`

    case 'repo_created':
      return `🆕 New repository created: ${event.repo} by ${event.author}. ${event.details?.description || 'No description'}. This repo needs provisioning — check if a project setup is needed.`

    case 'repo_deleted':
      return `🗑️ Repository deleted: ${event.repo} by ${event.author}.`

    case 'repo_updated':
      return `📝 Repository updated: ${event.repo} (${event.details?.action}) by ${event.author}.`

    default:
      return null
  }
}
