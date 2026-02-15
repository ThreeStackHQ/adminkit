/**
 * PR Lifecycle Automation
 * 
 * Handles post-review actions:
 * - On human APPROVE: auto-merge PR, update task → done, notify team
 * - On REQUEST_CHANGES: notify PR author to fix, task stays in review
 * - On new commits (synchronize): re-trigger review if PR was previously reviewed
 */

import pool from '../db/pool.js'
import { db, tasks, activityLog, projects, notifications } from '../db/index.js'
import { eq, and } from 'drizzle-orm'
import { eventBus } from '../services/eventBus.js'
import * as discordNotifier from '../services/discordNotifier.js'
import { notifyQuint } from '../services/quintNotifier.js'
import { sendToQuint } from '../routes/chat.js'
import { setQuintStatus, setQuintStatusWithReset } from './quintStatus.js'


// Helper to get GitHub token (reusable)
async function getGithubToken(): Promise<string> {
  const { rows } = await pool.query(
    "SELECT value FROM platform_settings WHERE key = 'GITHUB_ORG_TOKEN'"
  ) as any
  if (!rows[0]?.value) throw new Error('No GitHub token configured')
  let token = rows[0].value
  if (token.includes(':')) {
    try {
      const crypto = await import('crypto')
      const dbUrl = process.env.DATABASE_URL || ''
      const key = crypto.createHash('sha256').update(dbUrl).digest()
      const parts = token.split(':')
      if (parts.length === 3) {
        const [ivHex, tagHex, cipherHex] = parts
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'))
        decipher.setAuthTag(Buffer.from(tagHex, 'hex'))
        token = decipher.update(cipherHex, 'hex', 'utf8') + decipher.final('utf8')
      }
    } catch {}
  }
  return token
}

// GitHub API helper
async function githubAPI(method: string, path: string, body?: any): Promise<any> {
  const { rows } = await pool.query(
    "SELECT value FROM platform_settings WHERE key = 'GITHUB_ORG_TOKEN'"
  )
  if (!rows[0]?.value) throw new Error('No GitHub token configured')

  // Decrypt if needed (same pattern as prReviewAgent)
  let token = rows[0].value
  if (token.includes(':')) {
    try {
      const crypto = await import('crypto')
      const dbUrl = process.env.DATABASE_URL || ''
      const key = crypto.createHash('sha256').update(dbUrl).digest()
      const parts = token.split(':')
      if (parts.length === 3) {
        const [ivHex, tagHex, cipherHex] = parts
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'))
        decipher.setAuthTag(Buffer.from(tagHex, 'hex'))
        token = decipher.update(cipherHex, 'hex', 'utf8') + decipher.final('utf8')
      }
    } catch {}
  }

  const url = `https://api.github.com${path}`
  const res = await fetch(url, {
    method,
    headers: {
      'Authorization': `token ${token}`,
      'Accept': 'application/vnd.github.v3+json',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`GitHub API ${res.status}: ${err}`)
  }

  return res.status === 204 ? null : res.json()
}

/**
 * Find the OpsHub task linked to a PR (by branch name pattern: feat/CV-T6-...)
 */
export async function findTaskForPR(prTitle: string, prBranch: string, repoFullName: string): Promise<any | null> {
  // Try to extract task display ID from branch name (feat/cv-t6-...) or PR title (CV-T6: ...)
  const patterns = [
    /([A-Z]{2,4}-T\d+)/i,  // CV-T6, SM-T3, etc
  ]
  
  let displayId: string | null = null
  for (const p of patterns) {
    const match = prBranch.match(p) || prTitle.match(p)
    if (match) {
      displayId = match[1].toUpperCase()
      break
    }
  }

  if (!displayId) return null

  const { rows } = await pool.query(
    `SELECT t.*, p.name as project_name, p.github_repo, p.github_owner
     FROM tasks t
     LEFT JOIN projects p ON t.project_id = p.id
     WHERE t.display_id = $1
     LIMIT 1`,
    [displayId]
  )
  return rows[0] || null
}

/**
 * Handle human PR review submission (approve / request changes / comment)
 */
export async function handleReviewAction(payload: any): Promise<void> {
  const { review, pull_request, repository } = payload
  
  // Guard against missing review object
  if (!review || !pull_request || !repository) {
    console.log(`[PRLifecycle] Skipping: missing review, pull_request, or repository in payload`)
    return
  }
  
  const state = review.state // 'approved', 'changes_requested', 'commented'
  const reviewer = review.user?.login
  const prAuthor = pull_request.user?.login
  const repoFullName = repository.full_name
  const prNumber = pull_request.number
  const prTitle = pull_request.title
  const prBranch = pull_request.head?.ref || ''

  console.log(`[PRLifecycle] Review ${state} on ${repoFullName}#${prNumber} by ${reviewer}`)

  // Skip bot reviews (Quint's own review comments)
  if (reviewer === 'QuintBot' || reviewer === 'codevier-bot') {
    console.log(`[PRLifecycle] Skipping bot review`)
    return
  }

  const task = await findTaskForPR(prTitle, prBranch, repoFullName)

  if (state === 'approved') {
    await handleApproval(repository, pull_request, reviewer, task)
  } else if (state === 'changes_requested') {
    await handleChangesRequested(repository, pull_request, reviewer, prAuthor, task)
  }
  // 'commented' state = just a comment, no action needed
}

/**
 * PR approved → auto-merge → update task → notify
 */
async function handleApproval(repo: any, pr: any, reviewer: string, task: any): Promise<void> {
  const repoFullName = repo.full_name
  const [owner, repoName] = repoFullName.split('/')

  console.log(`[PRLifecycle] ✅ Approved: ${repoFullName}#${pr.number} — attempting auto-merge`)

  try {
    // Check CI status before merging
    const headSha = pr.head?.sha
    if (headSha) {
      try {
        const statusRes = await githubAPI('GET', `/repos/${owner}/${repoName}/commits/${headSha}/check-runs`)
        const runs = statusRes?.check_runs || []
        const failed = runs.filter((r: any) => r.conclusion === 'failure')
        if (failed.length > 0) {
          const names = failed.map((r: any) => r.name).join(', ')
          console.log(`[PRLifecycle] CI failing (${names}) — blocking merge of ${repoFullName}#${pr.number}`)
          discordNotifier.notifyQuintLog(
            `⛔ Auto-merge blocked: PR #${pr.number} ${pr.title}`,
            `CI checks failing: ${names}. Quint will fix automatically.`
          ).catch(() => {})
          return
        }
        const pending = runs.filter((r: any) => r.status !== 'completed')
        if (pending.length > 0) {
          console.log(`[PRLifecycle] CI still running — skipping merge for now (will merge when CI passes)`)
          return
        }
      } catch (e: any) {
        console.log(`[PRLifecycle] Could not check CI status: ${e.message} — proceeding with merge`)
      }
    }

    // Auto-merge via GitHub API (merge commit)
    const mergeResult = await githubAPI('PUT', `/repos/${owner}/${repoName}/pulls/${pr.number}/merge`, {
      commit_title: `Merge PR #${pr.number}: ${pr.title}`,
      merge_method: 'squash', // squash merge for clean history
    })
    console.log(`[PRLifecycle] Merged: ${repoFullName}#${pr.number}`)

    // Update task to done
    if (task) {
      await pool.query(
        `UPDATE tasks SET status = 'done', updated_at = NOW() WHERE id = $1`,
        [task.id]
      )
      eventBus.emit('tasks', { action: 'updated', task: { ...task, status: 'done' } })
      console.log(`[PRLifecycle] Task ${task.display_id} → done`)
    }

    // Log activity
    const project = await db.query.projects.findFirst({
      where: and(eq(projects.githubRepo, repo.name), eq(projects.githubOwner, repo.owner.login))
    })
    if (project) {
      await db.insert(activityLog).values({
        projectId: project.id,
        action: 'pr_auto_merged',
        details: {
          prNumber: pr.number, prTitle: pr.title,
          reviewer, taskDisplayId: task?.display_id,
          sha: mergeResult?.sha,
        },
      } as any)
    }

    // Notify team
    discordNotifier.notifyQuintLog(
      `✅ PR #${pr.number} merged: ${pr.title}`,
      `Approved by ${reviewer}${task ? ` | Task ${task.display_id} → done` : ''}`
    ).catch(() => {})

    // OpsHub notifications
    const teamMembers = await db.query.users.findMany()
    for (const member of teamMembers) {
      await db.insert(notifications).values({
        userId: member.id,
        title: `✅ PR merged: ${pr.title}`,
        message: `PR #${pr.number} approved by ${reviewer} and auto-merged${task ? `. Task ${task.display_id} completed.` : ''}`,
        type: 'info',
        source: 'pr-lifecycle',
        sourceUrl: pr.html_url,
      } as any).catch(() => {})
    }

    // Delete merged branch
    try {
      await githubAPI('DELETE', `/repos/${owner}/${repoName}/git/refs/heads/${pr.head.ref}`)
      console.log(`[PRLifecycle] Deleted branch: ${pr.head.ref}`)
    } catch (e: any) {
      console.log(`[PRLifecycle] Branch delete skipped: ${e.message}`)
    }

  } catch (err: any) {
    console.error(`[PRLifecycle] Auto-merge failed: ${err.message}`)
    
    // Notify about failed merge
    discordNotifier.notifyQuintLog(
      `⚠️ Auto-merge failed: PR #${pr.number} ${pr.title}`,
      `Error: ${err.message}. Manual merge needed.`
    ).catch(() => {})
  }
}

/**
 * PR changes requested → notify author → task stays in review
 */
async function handleChangesRequested(repo: any, pr: any, reviewer: string, prAuthor: string, task: any): Promise<void> {
  const repoFullName = repo.full_name
  const [owner, repoName] = repoFullName.split('/')
  console.log(`[PRLifecycle] ❌ Changes requested on ${repoFullName}#${pr.number} by ${reviewer}`)

  // Log activity
  const project = await db.query.projects.findFirst({
    where: and(eq(projects.githubRepo, repo.name), eq(projects.githubOwner, repo.owner.login))
  })
  if (project) {
    await db.insert(activityLog).values({
      projectId: project.id,
      action: 'pr_changes_requested',
      details: {
        prNumber: pr.number, prTitle: pr.title,
        reviewer, author: prAuthor,
        taskDisplayId: task?.display_id,
      },
    } as any)
  }

  // Discord notification
  discordNotifier.notifyQuintLog(
    `🔄 Changes requested: PR #${pr.number} ${pr.title}`,
    `${reviewer} requested changes from ${prAuthor}${task ? ` | Task: ${task.display_id}` : ''}`
  ).catch(() => {})

  // If Quint authored the PR: fetch review comments + send coding fix prompt
  if (prAuthor === 'QuintBot') {
    console.log(`[PRLifecycle] Quint's PR needs fixes — triggering auto-fix coding session`)

    // Update task back to in_progress
    if (task) {
      await pool.query(
        `UPDATE tasks SET status = 'in_progress', updated_at = NOW() WHERE id = $1`,
        [task.id]
      )
      eventBus.emit('tasks', { action: 'updated', task: { ...task, status: 'in_progress' } })
    }

    // Set Quint status to coding (fix mode)
    setQuintStatus({
      status: 'coding',
      platform: 'opshub',
      activity: `Fixing PR #${pr.number}: ${pr.title}`,
    })

    try {
      // Fetch PR review comments for context
      const reviews = await githubAPI('GET', `/repos/${owner}/${repoName}/pulls/${pr.number}/reviews`)
      const comments = await githubAPI('GET', `/repos/${owner}/${repoName}/pulls/${pr.number}/comments`)
      const diff = await fetch(`https://api.github.com/repos/${owner}/${repoName}/pulls/${pr.number}`, {
        headers: { 'Authorization': `token ${await getGithubToken()}`, 'Accept': 'application/vnd.github.v3.diff' }
      }).then(r => r.text()).catch(() => '')

      // Build fix prompt
      let fixPrompt = `# 🔄 Fix Required: PR #${pr.number} — ${pr.title}\n\n`
      fixPrompt += `## Review Feedback\n`
      fixPrompt += `**${reviewer}** requested changes on your PR.\n\n`

      // Include review body
      const latestReview = reviews?.filter((r: any) => r.state === 'changes_requested')?.pop()
      if (latestReview?.body) {
        fixPrompt += `### Review Comment\n${latestReview.body}\n\n`
      }

      // Include inline comments
      if (comments?.length > 0) {
        fixPrompt += `### Inline Comments\n`
        for (const c of comments.slice(-10)) {
          fixPrompt += `- **${c.path}** (line ${c.line || c.original_line || '?'}): ${c.body}\n`
        }
        fixPrompt += `\n`
      }

      // Include diff for context
      if (diff && diff.length < 50000) {
        fixPrompt += `### Current Diff\n\`\`\`diff\n${diff.substring(0, 30000)}\n\`\`\`\n\n`
      }

      fixPrompt += `## Instructions\n`
      fixPrompt += `Fix the issues mentioned in the review. The PR branch is \`${pr.head?.ref || 'unknown'}\`.\n`
      fixPrompt += `1. Clone the repo and checkout the existing branch\n`
      fixPrompt += `2. Make the requested changes\n`
      fixPrompt += `3. Commit and push to the same branch (this will update the PR)\n`
      fixPrompt += `Do NOT create a new PR — push to the existing branch.\n\n`
      fixPrompt += `## IMPORTANT: Load Guardrails First!\n`
      fixPrompt += `Before making fixes, load the CodeVier guardrails:\n`
      fixPrompt += `\`\`\`bash\n`
      fixPrompt += `mcporter call codevier.get_relevant_guardrails task="fix PR issues"\n`
      fixPrompt += `\`\`\`\n`

      // Send to Quint with extended timeout
      const CODING_TIMEOUT = 30 * 60 * 1000
      const sessionKey = `agent:main:coding:fix:${pr.number}`
      console.log(`[PRLifecycle] Sending fix prompt to Quint (${fixPrompt.length} chars)`)
      
      const response = await sendToQuint(fixPrompt, sessionKey, CODING_TIMEOUT)
      console.log(`[PRLifecycle] Quint responded to fix request (${response.length} chars)`)

      // After fix: set task back to review (Quint pushed new commits → PR updated)
      if (task) {
        await pool.query(
          `UPDATE tasks SET status = 'review', updated_at = NOW() WHERE id = $1`,
          [task.id]
        )
        eventBus.emit('tasks', { action: 'updated', task: { ...task, status: 'review' } })
        console.log(`[PRLifecycle] Task ${task.display_id} → review (fix pushed)`)
      }

      // Log the fix
      if (project) {
        await db.insert(activityLog).values({
          projectId: project.id,
          action: 'quint.coding.fix_completed',
          details: { prNumber: pr.number, prTitle: pr.title, taskDisplayId: task?.display_id },
        } as any).catch(() => {})
      }

      discordNotifier.notifyQuintLog(
        `🔧 Fix pushed: PR #${pr.number} ${pr.title}`,
        `Quint addressed review feedback from ${reviewer}${task ? ` | Task ${task.display_id} → review` : ''}`
      ).catch(() => {})

    } catch (err: any) {
      console.error(`[PRLifecycle] Auto-fix coding failed:`, err.message)
      // Still notify Quint as fallback
      notifyQuint({
        type: 'pr_review_submitted' as any,
        repo: repoFullName,
        number: pr.number,
        title: pr.title,
        author: reviewer,
        state: 'changes_requested',
        url: pr.html_url,
      }).catch(() => {})
    }

    // Reset Quint status
    setQuintStatusWithReset({ status: 'idle', platform: null, activity: '' }, 15_000)
  } else {
    // Human author — notify via OpsHub
    if (project) {
      const { rows: authorUsers } = await pool.query(
        `SELECT id FROM users WHERE github_username = $1`,
        [prAuthor]
      )
      if (authorUsers[0]) {
        await db.insert(notifications).values({
          userId: authorUsers[0].id,
          title: `🔄 Changes requested on your PR`,
          message: `${reviewer} requested changes on PR #${pr.number}: ${pr.title}`,
          type: 'warning',
          source: 'pr-lifecycle',
          sourceUrl: pr.html_url,
        } as any).catch(() => {})
      }
    }
  }
}
