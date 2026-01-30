/**
 * GitHub Sync - Outbound sync from Ops Hub → GitHub
 *
 * Handles pushing task/epic changes to GitHub as issues/milestones.
 * Inbound sync (GitHub → Ops Hub) is handled by the webhook in routes/github.ts.
 *
 * Loop prevention: webhook handler sets x-github-sync header,
 * and we skip outbound sync when githubIssueNumber was just set by the webhook.
 */

import { db, projects, tasks, epics } from '../db/index.js'
import { eq } from 'drizzle-orm'
import * as github from './githubService.js'

// Flag to skip outbound sync when processing inbound webhook
let _syncingFromWebhook = false
export function setSyncingFromWebhook(v: boolean) { _syncingFromWebhook = v }
export function isSyncingFromWebhook() { return _syncingFromWebhook }

async function getProjectGitHub(projectId: string) {
  const project = await db.query.projects.findFirst({
    where: eq(projects.id, projectId),
  })
  if (!project?.githubRepo || !project?.githubOwner) return null
  return { owner: project.githubOwner, repo: project.githubRepo }
}

/**
 * Sync task creation → GitHub issue
 */
export async function syncTaskCreated(taskId: string) {
  if (_syncingFromWebhook) return

  const task = await db.query.tasks.findFirst({
    where: eq(tasks.id, taskId),
    with: { epic: true },
  })
  if (!task) return

  const gh = await getProjectGitHub(task.projectId)
  if (!gh) return // no GitHub repo linked

  try {
    const milestoneNumber = task.epic?.githubMilestoneNumber || undefined
    const issue = await github.createIssue(
      gh.owner,
      gh.repo,
      task.title,
      task.description || undefined,
      milestoneNumber
    )

    // Store the GitHub issue reference
    await db
      .update(tasks)
      .set({
        githubIssueId: issue.id,
        githubIssueNumber: issue.number,
      } as any)
      .where(eq(tasks.id, taskId))

    console.log(`[GitSync] Created issue #${issue.number} for task "${task.title}"`)
  } catch (err) {
    console.error(`[GitSync] Failed to create issue for task ${taskId}:`, err)
  }
}

/**
 * Sync task update → GitHub issue update
 */
export async function syncTaskUpdated(taskId: string, changes: Record<string, any>) {
  if (_syncingFromWebhook) return

  const task = await db.query.tasks.findFirst({
    where: eq(tasks.id, taskId),
  })
  if (!task?.githubIssueNumber) return

  const gh = await getProjectGitHub(task.projectId)
  if (!gh) return

  try {
    // Status change → open/close issue
    if (changes.status === 'done' || changes.status === 'cancelled') {
      await github.closeIssue(gh.owner, gh.repo, task.githubIssueNumber)
      console.log(`[GitSync] Closed issue #${task.githubIssueNumber}`)
    } else if (changes.status && task.status === 'done') {
      // Reopening from done
      await github.reopenIssue(gh.owner, gh.repo, task.githubIssueNumber)
      console.log(`[GitSync] Reopened issue #${task.githubIssueNumber}`)
    }

    // Title/description change → update issue
    if (changes.title || changes.description !== undefined) {
      await github.updateIssue(
        gh.owner,
        gh.repo,
        task.githubIssueNumber,
        changes.title || task.title,
        changes.description !== undefined ? changes.description : undefined
      )
      console.log(`[GitSync] Updated issue #${task.githubIssueNumber}`)
    }
  } catch (err) {
    console.error(`[GitSync] Failed to sync task ${taskId}:`, err)
  }
}

/**
 * Sync epic creation → GitHub milestone
 */
export async function syncEpicCreated(epicId: string) {
  if (_syncingFromWebhook) return

  const epic = await db.query.epics.findFirst({
    where: eq(epics.id, epicId),
  })
  if (!epic) return

  const gh = await getProjectGitHub(epic.projectId)
  if (!gh) return

  try {
    const milestone = await github.createMilestone(
      gh.owner,
      gh.repo,
      epic.title,
      epic.description || undefined
    )

    await db
      .update(epics)
      .set({
        githubMilestoneId: milestone.id,
        githubMilestoneNumber: milestone.number,
      } as any)
      .where(eq(epics.id, epicId))

    console.log(`[GitSync] Created milestone #${milestone.number} for epic "${epic.title}"`)
  } catch (err) {
    console.error(`[GitSync] Failed to create milestone for epic ${epicId}:`, err)
  }
}

/**
 * Sync epic update → GitHub milestone update
 */
export async function syncEpicUpdated(epicId: string, changes: Record<string, any>) {
  if (_syncingFromWebhook) return

  const epic = await db.query.epics.findFirst({
    where: eq(epics.id, epicId),
  })
  if (!epic?.githubMilestoneNumber) return

  const gh = await getProjectGitHub(epic.projectId)
  if (!gh) return

  try {
    const state =
      changes.status === 'completed' || changes.status === 'cancelled'
        ? 'closed'
        : changes.status
          ? 'open'
          : undefined

    await github.updateMilestone(
      gh.owner,
      gh.repo,
      epic.githubMilestoneNumber,
      changes.title || epic.title,
      changes.description !== undefined ? changes.description : undefined,
      state as 'open' | 'closed' | undefined
    )
    console.log(`[GitSync] Updated milestone #${epic.githubMilestoneNumber}`)
  } catch (err) {
    console.error(`[GitSync] Failed to sync epic ${epicId}:`, err)
  }
}
