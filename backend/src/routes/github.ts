import { Router } from 'express'
import { db, webhookEvents, tasks, epics, projects, activityLog } from '../db/index.js'
import { eq, and } from 'drizzle-orm'
import crypto from 'crypto'
import * as githubService from '../services/githubService.js'
import { setSyncingFromWebhook } from '../services/githubSync.js'
import { notifyQuint } from '../services/quintNotifier.js'
import { handleReviewAction, findTaskForPR } from '../services/prLifecycle.js'
import { handlePRForReview } from '../services/prReviewAgent.js'
import { eventBus } from '../services/eventBus.js'
import * as settings from '../services/platformSettingsService.js'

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

    const webhookSecret = await settings.get('GITHUB_WEBHOOK_SECRET')

    // Verify signature if secret is configured
    if (webhookSecret) {
      const payload = (req as any).rawBody?.toString() || JSON.stringify(req.body)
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
    case 'check_run':
      await handleCheckRunEvent(payload)
      break
    case 'repository':
      await handleRepositoryEvent(payload)
      break
    case 'member':
    case 'team':
    case 'create':
    case 'delete':
    case 'label':
      await handleOrgEvent(event, payload)
      break
    default:
      console.log(`Unhandled GitHub event: ${event}`)
  }
}

async function handleIssueEvent(payload: any) {
  const { action, issue, repository } = payload
  console.log(`Issue ${action}: #${issue.number} - ${issue.title}`)

  // Skip notifications for issues created by our sync bot (QuintBot)
  // to avoid duplicate Discord notifications (discordNotifier already handles these)
  const isFromSync = issue.user?.login === 'QuintBot' || issue.user?.login === 'codevier-bot'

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

  // Notify Quint — skip if created by our sync (discordNotifier handles it)
  if ((action === 'opened' || action === 'closed') && !isFromSync) {
    notifyQuint({
      type: action === 'opened' ? 'issue_opened' : 'issue_closed',
      repo: repository.full_name,
      title: issue.title,
      number: issue.number,
      author: issue.user?.login,
      url: issue.html_url,
    }).catch(() => {})

  // PR Lifecycle: handle approve/reject actions
  handleReviewAction(payload).catch((err: any) => {
    console.error("[PRLifecycle] Error:", err.message)
  })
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

  // PR Lifecycle: handle approve/reject actions
  handleReviewAction(payload).catch((err: any) => {
    console.error("[PRLifecycle] Error:", err.message)
  })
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

  // PR Lifecycle: handle approve/reject actions
  handleReviewAction(payload).catch((err: any) => {
    console.error("[PRLifecycle] Error:", err.message)
  })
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

  // PR Lifecycle: handle approve/reject actions
  handleReviewAction(payload).catch((err: any) => {
    console.error("[PRLifecycle] Error:", err.message)
  })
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

  // PR Lifecycle: handle approve/reject actions
  handleReviewAction(payload).catch((err: any) => {
    console.error("[PRLifecycle] Error:", err.message)
  })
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

  // Trigger Quint PR review for opened/synchronize events (async, don't block webhook)
  if (action === 'opened' || action === 'synchronize') {
    handlePRForReview(payload).catch((err) => {
      console.error(`[PRReview] Error triggering review for PR #${pull_request.number}:`, err.message)
    })
  }

  // On PR opened: transition linked task to 'review' + warn if no task linked
  if (action === 'opened') {
    const prBranch = pull_request.head?.ref || ''
    findTaskForPR(pull_request.title, prBranch, repository.full_name).then(async (task) => {
      if (task) {
        // Transition task to review when PR is opened
        if (task.status === 'in_progress' || task.status === 'todo') {
          await db.update(tasks).set({ status: 'review', updatedAt: new Date() } as any).where(eq(tasks.id, task.id))
          eventBus.emit('tasks', { action: 'updated', task: { ...task, status: 'review' } })
          console.log(`[GitHub] Task ${task.display_id} → review (PR #${pull_request.number} opened)`)
        }
      } else {
        // CV-T51: Warn on PRs without OpsHub task ID
        console.log(`[GitHub] PR #${pull_request.number} has no linked OpsHub task — posting warning`)
        try {
          await githubService.postPRComment(
            repository.owner.login,
            repository.name,
            pull_request.number,
            `⚠️ **No OpsHub task linked**\n\n` +
            `This PR doesn't have a task ID in the branch name or title.\n\n` +
            `For proper tracking, use the naming convention:\n` +
            `- Branch: \`feat/CV-T123-description\`\n` +
            `- Or PR title: \`CV-T123: Description\`\n\n` +
            `<sub>This is a tracking reminder, not a blocker.</sub>`
          )
        } catch (err: any) {
          console.error(`[GitHub] Failed to post task warning on PR #${pull_request.number}:`, err.message)
        }
      }
    }).catch(() => {})
  }

  // On synchronize (new commits pushed): update linked task to 'review' if it's in_progress
  // This handles the case where Quint pushes a fix after changes_requested
  if (action === 'synchronize') {
    const prBranch = pull_request.head?.ref || ''
    findTaskForPR(pull_request.title, prBranch, repository.full_name).then(async (task) => {
      if (task && task.status === 'in_progress') {
        await db.update(tasks).set({ status: 'review', updatedAt: new Date() } as any).where(eq(tasks.id, task.id))
        eventBus.emit('tasks', { action: 'updated', task: { ...task, status: 'review' } })
        console.log(`[GitHub] Task ${task.display_id} → review (new commits on PR #${pull_request.number})`)
      }
    }).catch(() => {})
  }

  // Auto-close task when PR is merged
  if (action === 'closed' && pull_request.merged) {
    const prBranch = pull_request.head?.ref || ''
    findTaskForPR(pull_request.title, prBranch, repository.full_name).then(async (task) => {
      if (task && task.status !== 'done' && task.status !== 'cancelled') {
        await db.update(tasks).set({ status: 'done', updatedAt: new Date() } as any).where(eq(tasks.id, task.id))
        eventBus.emit('tasks', { action: 'updated', task: { ...task, status: 'done' } })
        console.log(`[GitHub] Task ${task.display_id} → done (PR #${pull_request.number} merged)`)
      }
    }).catch((err) => {
      console.error(`[GitHub] Error auto-closing task for PR #${pull_request.number}:`, err.message)
    })
  }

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

  // PR Lifecycle: handle approve/reject actions
  handleReviewAction(payload).catch((err: any) => {
    console.error("[PRLifecycle] Error:", err.message)
  })
  }
}

/**
 * CI check_run completed — if failed on a QuintBot PR, trigger fix flow
 */
async function handleCheckRunEvent(payload: any) {
  const { action, check_run, repository } = payload
  if (action !== 'completed') return
  if (check_run.conclusion !== 'failure') return

  // Only care about PRs
  const prRef = check_run.pull_requests?.[0]
  if (!prRef) return

  const repoFullName = repository.full_name
  const [owner, repoName] = repoFullName.split('/')
  console.log(`[GitHub] CI failed on ${repoFullName}#${prRef.number}: ${check_run.name}`)

  // Fetch PR to check if it's QuintBot's
  try {
    const token = await settings.get('GITHUB_ORG_TOKEN')
    const prRes = await fetch(`https://api.github.com/repos/${owner}/${repoName}/pulls/${prRef.number}`, {
      headers: { Authorization: `token ${token}`, Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(10000),
    })
    if (!prRes.ok) return
    const pr = await prRes.json() as any

    if (pr.user?.login !== 'QuintBot' && pr.user?.login !== 'codevier-bot') {
      console.log(`[GitHub] CI failure on non-bot PR — skipping auto-fix`)
      return
    }

    // Get build log output from the check run
    let buildOutput = check_run.output?.summary || check_run.output?.text || ''
    if (!buildOutput && check_run.output?.title) {
      buildOutput = check_run.output.title
    }

    console.log(`[GitHub] CI failure on QuintBot PR #${prRef.number} — triggering fix via changes_requested`)

    // Trigger the existing fix flow via handleReviewAction with synthetic payload
    handleReviewAction({
      review: {
        state: 'changes_requested',
        user: { login: 'CI' },
        body: `CI build failed: ${check_run.name}\n\n${buildOutput}`.substring(0, 5000),
      },
      pull_request: {
        number: prRef.number,
        title: pr.title,
        user: { login: pr.user.login },
        html_url: pr.html_url,
        head: { ref: pr.head?.ref || '' },
      },
      repository: {
        full_name: repoFullName,
        name: repoName,
        owner: { login: owner },
      },
    }).catch((err: any) => {
      console.error(`[GitHub] CI fix flow trigger failed:`, err.message)
    })
  } catch (err: any) {
    console.error(`[GitHub] Error handling CI failure:`, err.message)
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
    const pusher = payload.pusher?.name || payload.sender?.login || 'unknown'
    const compareUrl = payload.compare || `https://github.com/${repository.full_name}`
    notifyQuint({
      type: 'push',
      repo: repository.full_name,
      branch,
      author: pusher,
      url: compareUrl,
      commitCount: commits?.length || 0,
      commits: commitSummaries,
    }).catch(() => {})

  // PR Lifecycle: handle approve/reject actions
  handleReviewAction(payload).catch((err: any) => {
    console.error("[PRLifecycle] Error:", err.message)
  })
  }
}

async function handleRepositoryEvent(payload: any) {
  const { action, repository, sender } = payload
  console.log(`Repository ${action}: ${repository.full_name} by ${sender?.login}`)

  if (action === 'created') {
    // Auto-create project in OpsHub for new repos
    const existingProject = await db.query.projects.findFirst({
      where: and(
        eq(projects.githubRepo, repository.name),
        eq(projects.githubOwner, repository.owner.login)
      ),
    })

    if (!existingProject) {
      const slug = repository.name.toLowerCase().replace(/[^a-z0-9-]/g, '-')
      try {
        const [newProject] = await db
          .insert(projects)
          .values({
            name: repository.name,
            slug,
            description: repository.description || null,
            githubRepo: repository.name,
            githubOwner: repository.owner.login,
            status: 'active',
          } as any)
          .returning()
        console.log(`Auto-created project ${newProject.id} for new repo ${repository.full_name}`)

        await db.insert(activityLog).values({
          projectId: newProject.id,
          action: 'project_auto_created',
          details: { source: 'github_webhook', creator: sender?.login },
        } as any)
      } catch (err: any) {
        console.error(`Failed to auto-create project for ${repository.full_name}:`, err.message)
      }
    }
  }

  // Notify Quint about all repository events
  notifyQuint({
    type: action === 'created' ? 'repo_created' as any :
          action === 'deleted' ? 'repo_deleted' as any : 'repo_updated' as any,
    repo: repository.full_name,
    author: sender?.login,
    details: {
      action,
      private: repository.private,
      description: repository.description,
      defaultBranch: repository.default_branch,
    },
  }).catch(() => {})

  // PR Lifecycle: handle approve/reject actions
  handleReviewAction(payload).catch((err: any) => {
    console.error("[PRLifecycle] Error:", err.message)
  })
}

async function handleOrgEvent(event: string, payload: any) {
  const { action, repository, sender } = payload
  const repoName = repository?.full_name || 'org-level'
  console.log(`Org event ${event}/${action}: ${repoName}`)

  // Log org-level activity
  if (repository) {
    const project = await db.query.projects.findFirst({
      where: and(
        eq(projects.githubRepo, repository.name),
        eq(projects.githubOwner, repository.owner.login)
      ),
    })

    if (project) {
      await db.insert(activityLog).values({
        projectId: project.id,
        action: `${event}_${action}`,
        details: { event, action, actor: sender?.login, payload: JSON.stringify(payload).substring(0, 1000) },
      } as any)
    }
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
