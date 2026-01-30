import { Router } from 'express'
import { db, webhookEvents, tasks, epics, projects, activityLog } from '../db/index.js'
import { eq, and } from 'drizzle-orm'
import crypto from 'crypto'
import * as githubService from '../services/githubService.js'
import { setSyncingFromWebhook } from '../services/githubSync.js'
import { notifyQuint } from '../services/quintNotifier.js'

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
  // Prevent outbound sync from firing while processing inbound webhook
  setSyncingFromWebhook(true)
  try {
    await processEvent(event, payload)
  } finally {
    setSyncingFromWebhook(false)
  }
}

async function processEvent(event: string, payload: any) {
  switch (event) {
    case 'issues':
      await handleIssueEvent(payload)
      break
    case 'issue_comment':
      await handleIssueCommentEvent(payload)
      break
    case 'milestone':
      await handleMilestoneEvent(payload)
      break
    case 'pull_request':
      await handlePullRequestEvent(payload)
      break
    case 'pull_request_review':
      await handlePRReviewEvent(payload)
      break
    case 'pull_request_review_comment':
      await handlePRReviewCommentEvent(payload)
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

  // Find project by GitHub repo
  const project = await db.query.projects.findFirst({
    where: and(
      eq(projects.githubRepo, repository.name),
      eq(projects.githubOwner, repository.owner.login)
    ),
  })

  if (!project) {
    console.log(`No project found for repo ${repository.full_name}`)
    return
  }

  // Find existing task by GitHub issue number
  const existingTask = await db.query.tasks.findFirst({
    where: and(
      eq(tasks.projectId, project.id),
      eq(tasks.githubIssueNumber, issue.number)
    ),
  })

  if (action === 'opened' && !existingTask) {
    await db.insert(tasks).values({
      projectId: project.id,
      title: issue.title,
      description: issue.body || undefined,
      status: 'todo',
      priority: 'medium',
      githubIssueId: issue.id,
      githubIssueNumber: issue.number,
    } as any)
    console.log(`Created task from issue #${issue.number}`)
  } else if (action === 'edited' && existingTask) {
    await db
      .update(tasks)
      .set({
        title: issue.title,
        description: issue.body || undefined,
        updatedAt: new Date(),
      } as any)
      .where(eq(tasks.id, existingTask.id))
  } else if (action === 'closed' && existingTask) {
    await db
      .update(tasks)
      .set({ status: 'done', updatedAt: new Date() } as any)
      .where(eq(tasks.id, existingTask.id))
  } else if (action === 'reopened' && existingTask) {
    await db
      .update(tasks)
      .set({ status: 'todo', updatedAt: new Date() } as any)
      .where(eq(tasks.id, existingTask.id))
  }

  // Notify Quint
  if (action === 'opened' || action === 'closed') {
    notifyQuint({
      type: action === 'opened' ? 'issue_opened' : 'issue_closed',
      repo: repository.full_name,
      title: issue.title,
      number: issue.number,
      author: issue.user?.login,
      url: issue.html_url,
    }).catch(() => {})
  }
}

async function handleMilestoneEvent(payload: any) {
  const { action, milestone, repository } = payload
  console.log(`Milestone ${action}: ${milestone.title}`)

  const project = await db.query.projects.findFirst({
    where: and(
      eq(projects.githubRepo, repository.name),
      eq(projects.githubOwner, repository.owner.login)
    ),
  })

  if (!project) return

  const existingEpic = await db.query.epics.findFirst({
    where: and(
      eq(epics.projectId, project.id),
      eq(epics.githubMilestoneNumber, milestone.number)
    ),
  })

  if (action === 'created' && !existingEpic) {
    await db.insert(epics).values({
      projectId: project.id,
      title: milestone.title,
      description: milestone.description || undefined,
      status: 'planned',
      githubMilestoneId: milestone.id,
      githubMilestoneNumber: milestone.number,
    } as any)
    console.log(`Created epic from milestone #${milestone.number}`)
  } else if (action === 'edited' && existingEpic) {
    await db
      .update(epics)
      .set({
        title: milestone.title,
        description: milestone.description || undefined,
        updatedAt: new Date(),
      } as any)
      .where(eq(epics.id, existingEpic.id))
  } else if (action === 'closed' && existingEpic) {
    await db
      .update(epics)
      .set({ status: 'completed', updatedAt: new Date() } as any)
      .where(eq(epics.id, existingEpic.id))
  }

  // Notify Quint
  if (action === 'created' || action === 'closed') {
    notifyQuint({
      type: action === 'created' ? 'milestone_created' : 'milestone_closed',
      repo: repository.full_name,
      title: milestone.title,
      url: milestone.html_url,
    }).catch(() => {})
  }
}

async function handleIssueCommentEvent(payload: any) {
  const { action, comment, issue, repository } = payload
  if (action !== 'created') return

  console.log(`Comment on #${issue.number} by ${comment.user?.login}`)

  const project = await db.query.projects.findFirst({
    where: and(
      eq(projects.githubRepo, repository.name),
      eq(projects.githubOwner, repository.owner.login)
    ),
  })

  if (project) {
    await db.insert(activityLog).values({
      projectId: project.id,
      action: 'issue_comment',
      details: {
        issueNumber: issue.number,
        issueTitle: issue.title,
        author: comment.user?.login,
        body: comment.body?.substring(0, 500),
      },
    } as any)
  }

  notifyQuint({
    type: 'issue_comment',
    repo: repository.full_name,
    number: issue.number,
    title: issue.title,
    author: comment.user?.login,
    body: comment.body,
    url: comment.html_url,
  }).catch(() => {})
}

async function handlePRReviewEvent(payload: any) {
  const { action, review, pull_request, repository } = payload
  if (action !== 'submitted') return

  console.log(`PR review on #${pull_request.number} by ${review.user?.login}: ${review.state}`)

  const project = await db.query.projects.findFirst({
    where: and(
      eq(projects.githubRepo, repository.name),
      eq(projects.githubOwner, repository.owner.login)
    ),
  })

  if (project) {
    await db.insert(activityLog).values({
      projectId: project.id,
      action: `pr_review_${review.state}`,
      details: {
        prNumber: pull_request.number,
        prTitle: pull_request.title,
        reviewer: review.user?.login,
        state: review.state,
        body: review.body?.substring(0, 500),
      },
    } as any)
  }

  notifyQuint({
    type: 'pr_review_submitted',
    repo: repository.full_name,
    number: pull_request.number,
    title: pull_request.title,
    author: review.user?.login,
    state: review.state,
    url: review.html_url,
  }).catch(() => {})
}

async function handlePRReviewCommentEvent(payload: any) {
  const { action, comment, pull_request, repository } = payload
  if (action !== 'created') return

  console.log(`PR review comment on #${pull_request.number} by ${comment.user?.login}`)

  const project = await db.query.projects.findFirst({
    where: and(
      eq(projects.githubRepo, repository.name),
      eq(projects.githubOwner, repository.owner.login)
    ),
  })

  if (project) {
    await db.insert(activityLog).values({
      projectId: project.id,
      action: 'pr_review_comment',
      details: {
        prNumber: pull_request.number,
        prTitle: pull_request.title,
        author: comment.user?.login,
        body: comment.body?.substring(0, 500),
        path: comment.path,
      },
    } as any)
  }

  notifyQuint({
    type: 'pr_review_comment',
    repo: repository.full_name,
    number: pull_request.number,
    title: pull_request.title,
    author: comment.user?.login,
    body: comment.body,
    url: comment.html_url,
  }).catch(() => {})
}

async function handlePullRequestEvent(payload: any) {
  const { action, pull_request, repository } = payload
  console.log(`PR ${action}: #${pull_request.number} - ${pull_request.title}`)

  const project = await db.query.projects.findFirst({
    where: and(
      eq(projects.githubRepo, repository.name),
      eq(projects.githubOwner, repository.owner.login)
    ),
  })

  if (!project) return

  // Log PR activity
  await db.insert(activityLog).values({
    projectId: project.id,
    action: `pr_${action}`,
    details: {
      number: pull_request.number,
      title: pull_request.title,
      author: pull_request.user?.login,
      merged: pull_request.merged,
    },
  } as any)

  // Notify Quint about relevant PR events
  if (['opened', 'closed', 'review_requested'].includes(action)) {
    let type: 'pr_opened' | 'pr_merged' | 'pr_closed' | 'pr_review_requested'
    if (action === 'opened') type = 'pr_opened'
    else if (action === 'closed' && pull_request.merged) type = 'pr_merged'
    else if (action === 'closed') type = 'pr_closed'
    else type = 'pr_review_requested'

    notifyQuint({
      type,
      repo: repository.full_name,
      title: pull_request.title,
      number: pull_request.number,
      author: pull_request.user?.login,
      url: pull_request.html_url,
    }).catch(() => {})
  }
}

async function handlePushEvent(payload: any) {
  const { ref, commits, repository } = payload
  console.log(`Push to ${ref}: ${commits?.length || 0} commits`)

  const project = await db.query.projects.findFirst({
    where: and(
      eq(projects.githubRepo, repository.name),
      eq(projects.githubOwner, repository.owner.login)
    ),
  })

  if (!project) return

  const commitSummaries = (commits || []).slice(0, 5).map((c: any) => ({
    sha: c.id?.substring(0, 7),
    message: c.message?.substring(0, 100),
    author: c.author?.name,
  }))

  await db.insert(activityLog).values({
    projectId: project.id,
    action: 'push',
    details: {
      ref,
      commitCount: commits?.length || 0,
      commits: commitSummaries,
    },
  } as any)

  // Notify Quint about pushes to main/master
  const branch = ref?.replace('refs/heads/', '')
  if (['main', 'master'].includes(branch)) {
    notifyQuint({
      type: 'push',
      repo: repository.full_name,
      branch,
      commitCount: commits?.length || 0,
      commits: commitSummaries,
    }).catch(() => {})
  }
}

// POST /api/github/create-repo - Create a new repo
githubRouter.post('/create-repo', async (req, res) => {
  try {
    const { name, description, private: isPrivate, org } = req.body

    if (!name) {
      return res.status(400).json({ error: 'Repository name is required' })
    }

    const repo = await githubService.createRepository({
      name,
      description,
      private: isPrivate !== false,
      org,
    })

    res.json({
      success: true,
      repo: {
        name: repo.name,
        fullName: repo.full_name,
        url: repo.html_url,
        cloneUrl: repo.clone_url,
        private: repo.private,
      },
    })
  } catch (error: any) {
    console.error('Error creating repo:', error)
    res.status(500).json({ error: error.message || 'Failed to create repository' })
  }
})
