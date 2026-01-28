import { Router } from 'express'
import { db, webhookEvents } from '../db/index.js'
import crypto from 'crypto'

export const githubRouter = Router()

// Webhook signature verification
function verifyWebhookSignature(
  payload: string,
  signature: string | undefined,
  secret: string
): boolean {
  if (!signature) return false

  const hmac = crypto.createHmac('sha256', secret)
  const digest = 'sha256=' + hmac.update(payload).digest('hex')

  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(digest))
}

// POST /api/github/webhook - GitHub webhook receiver
githubRouter.post('/webhook', async (req, res) => {
  try {
    const signature = req.headers['x-hub-signature-256'] as string
    const event = req.headers['x-github-event'] as string
    const deliveryId = req.headers['x-github-delivery'] as string

    const webhookSecret = process.env.GITHUB_WEBHOOK_SECRET

    // Verify signature if secret is configured
    if (webhookSecret) {
      const payload = JSON.stringify(req.body)
      if (!verifyWebhookSignature(payload, signature, webhookSecret)) {
        console.error('Invalid webhook signature')
        return res.status(401).json({ error: 'Invalid signature' })
      }
    }

    // Store webhook event for processing
    const [stored] = await db
      .insert(webhookEvents)
      .values({
        eventType: event,
        payload: req.body,
      } as any)
      .returning()

    console.log(`GitHub webhook received: ${event} (${deliveryId})`)

    // Process webhook asynchronously
    processGitHubWebhook(event, req.body).catch((err) => {
      console.error('Error processing webhook:', err)
    })

    res.json({ success: true, eventId: stored.id })
  } catch (error) {
    console.error('Error handling GitHub webhook:', error)
    res.status(500).json({ error: 'Failed to process webhook' })
  }
})

// Process different webhook events
async function processGitHubWebhook(event: string, payload: any) {
  switch (event) {
    case 'issues':
      await handleIssueEvent(payload)
      break
    case 'milestone':
      await handleMilestoneEvent(payload)
      break
    case 'pull_request':
      await handlePullRequestEvent(payload)
      break
    case 'push':
      await handlePushEvent(payload)
      break
    default:
      console.log(`Unhandled GitHub event: ${event}`)
  }
}

async function handleIssueEvent(payload: any) {
  const { action, issue, repository } = payload
  console.log(`Issue ${action}: #${issue.number} - ${issue.title}`)

  // TODO: Sync with tasks table
  // - On 'opened': Create task if not exists
  // - On 'edited': Update task title/description
  // - On 'closed': Update task status to 'done'
  // - On 'reopened': Update task status to 'todo'
}

async function handleMilestoneEvent(payload: any) {
  const { action, milestone, repository } = payload
  console.log(`Milestone ${action}: ${milestone.title}`)

  // TODO: Sync with epics table
  // - On 'created': Create epic if not exists
  // - On 'edited': Update epic title/description
  // - On 'closed': Update epic status to 'completed'
}

async function handlePullRequestEvent(payload: any) {
  const { action, pull_request, repository } = payload
  console.log(`PR ${action}: #${pull_request.number} - ${pull_request.title}`)

  // TODO: Track PRs
  // - On 'opened': Log PR
  // - On 'merged': Update related tasks
}

async function handlePushEvent(payload: any) {
  const { ref, commits, repository } = payload
  console.log(`Push to ${ref}: ${commits?.length || 0} commits`)

  // TODO: Track commits for activity log
}

// GET /api/github/repos - List repos (requires user token)
githubRouter.get('/repos', async (req, res) => {
  // TODO: Implement with user's GitHub token
  res.json({ message: 'Not implemented yet' })
})

// POST /api/github/create-repo - Create a new repo
githubRouter.post('/create-repo', async (req, res) => {
  // TODO: Implement repo creation via GitHub App
  res.json({ message: 'Not implemented yet' })
})
