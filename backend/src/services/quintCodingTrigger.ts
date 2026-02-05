/**
 * Quint Auto-Coding Trigger v3
 * 
 * v3: Sequential task queue — one task at a time to avoid git conflicts
 * and LLM rate limits. Dashboard can read queue state via getQueue().
 * 
 * Flow:
 *   triggerQuintCoding(taskId) → adds to queue → processNext()
 *   processNext() picks first item, runs it, then calls processNext() again
 */

import { exec } from 'child_process'
import { promisify } from 'util'
import { eq } from 'drizzle-orm'
import {
  db,
  tasks,
  projects,
  epics,
  comments,
  activityLog,
  notifications,
  users,
  quintTeamStatus,
} from '../db/index.js'
import { sendToQuint } from '../routes/chat.js'
import { setQuintStatus, setQuintStatusWithReset } from '../services/quintStatus.js'
import * as discordNotifier from '../services/discordNotifier.js'
import { eventBus } from '../services/eventBus.js'

const execAsync = promisify(exec)

// Quint's user ID — configurable via env var
const QUINT_USER_ID = process.env.QUINT_USER_ID || 'a831cd23-d448-4989-afed-f9b7688a2056'

// ─── Task Queue ─────────────────────────────────────────────────
interface QueueItem {
  taskId: string
  displayId?: string
  title?: string
  projectName?: string
  addedAt: Date
  status: 'queued' | 'processing' | 'done' | 'failed'
  error?: string
  startedAt?: Date
  finishedAt?: Date
}

const queue: QueueItem[] = []
let isProcessing = false

/** Get current queue state (for dashboard API) */
export function getQueue(): { items: QueueItem[]; isProcessing: boolean; currentTaskId: string | null } {
  const current = queue.find(q => q.status === 'processing')
  return {
    items: queue.map(q => ({ ...q })),
    isProcessing,
    currentTaskId: current?.taskId || null,
  }
}

/** Remove completed/failed items older than 1 hour */
function cleanupQueue() {
  const cutoff = Date.now() - 60 * 60 * 1000
  for (let i = queue.length - 1; i >= 0; i--) {
    const item = queue[i]
    if ((item.status === 'done' || item.status === 'failed') && item.finishedAt && item.finishedAt.getTime() < cutoff) {
      queue.splice(i, 1)
    }
  }
}

/** Add task to queue and kick off processing */
function enqueue(taskId: string): void {
  // Don't add duplicates
  if (queue.some(q => q.taskId === taskId && (q.status === 'queued' || q.status === 'processing'))) {
    console.log(`[QuintQueue] Task ${taskId} already in queue, skipping`)
    return
  }
  cleanupQueue()

  // Fetch task info for display (async, non-blocking)
  const item: QueueItem = { taskId, addedAt: new Date(), status: 'queued' }
  queue.push(item)

  db.query.tasks.findFirst({ where: eq(tasks.id, taskId), with: { project: true } })
    .then(task => {
      if (task) {
        item.displayId = task.displayId || undefined
        item.title = task.title
        item.projectName = (task as any).project?.name || undefined
      }
    })
    .catch(() => {})

  console.log(`[QuintQueue] Enqueued ${taskId} (queue length: ${queue.filter(q => q.status === 'queued').length})`)
  eventBus.emit('quint-queue', { action: 'enqueued', taskId, queueLength: queue.filter(q => q.status === 'queued').length })
  processNext()
}

/** Process next item in queue (sequential) */
async function processNext(): Promise<void> {
  if (isProcessing) return
  const next = queue.find(q => q.status === 'queued')
  if (!next) return

  isProcessing = true
  next.status = 'processing'
  next.startedAt = new Date()
  eventBus.emit('quint-queue', { action: 'started', taskId: next.taskId })

  try {
    await executeTask(next.taskId)
    next.status = 'done'
    next.finishedAt = new Date()
    console.log(`[QuintQueue] ✅ Task ${next.taskId} completed`)
  } catch (err: any) {
    next.status = 'failed'
    next.error = err.message
    next.finishedAt = new Date()
    console.error(`[QuintQueue] ❌ Task ${next.taskId} failed: ${err.message}`)
  }

  isProcessing = false
  eventBus.emit('quint-queue', { action: next.status, taskId: next.taskId })

  // Process next in queue
  processNext()
}

/**
 * Check if a user ID is Quint's.
 */
export function isQuintUser(userId: string | null | undefined): boolean {
  return !!userId && userId === QUINT_USER_ID
}

/**
 * Get Quint's user ID.
 */
export function getQuintUserId(): string {
  return QUINT_USER_ID
}

/**
 * Auto-create a PR from any changes in the container's source code.
 * Compares container /app/src against the repo master branch.
 */
async function createAutoPR(displayId: string, title: string): Promise<string | null> {
  try {
    console.log(`[QuintCodingTrigger] Running auto-pr.sh for ${displayId}...`)
    const { stdout, stderr } = await execAsync(
      `su - quint -c 'bash /home/quint/clawd/scripts/auto-pr.sh "${displayId.replace(/"/g, '\\"')}" "${title.replace(/"/g, '\\"')}"'`,
      { timeout: 120_000 }
    )
    if (stdout) console.log(`[QuintCodingTrigger] auto-pr: ${stdout.trim().split('\n').slice(-3).join(' | ')}`)
    if (stderr) console.error(`[QuintCodingTrigger] auto-pr stderr: ${stderr.substring(0, 200)}`)

    const prMatch = stdout.match(/https:\/\/github\.com\/[^\s]+\/pull\/\d+/)
    return prMatch ? prMatch[0] : null
  } catch (err: any) {
    console.error(`[QuintCodingTrigger] auto-pr failed:`, err.message)
    return null
  }
}

/**
 * Main trigger: called when a task is assigned to Quint.
 * Adds task to the sequential queue — does NOT block the API response.
 */
export async function triggerQuintCoding(taskId: string): Promise<void> {
  enqueue(taskId)
}

/**
 * Execute a single coding task (called by the queue processor).
 */
async function executeTask(taskId: string): Promise<void> {
  try {
    console.log(`[QuintCodingTrigger] Executing task ${taskId}`)

    // 1. Fetch full task context
    const task = await db.query.tasks.findFirst({
      where: eq(tasks.id, taskId),
      with: {
        project: true,
        epic: true,
        assignee: true,
        comments: {
          with: { user: true },
          orderBy: (comments, { asc }) => [asc(comments.createdAt)],
        },
      },
    })

    if (!task) {
      console.error(`[QuintCodingTrigger] Task ${taskId} not found`)
      return
    }

    // Guards
    if (!task.isCodeTask) {
      console.log(`[QuintCodingTrigger] Task ${taskId} is not a code task, skipping`)
      return
    }
    if (task.status === 'done' || task.status === 'cancelled') {
      console.log(`[QuintCodingTrigger] Task ${taskId} is ${task.status}, skipping`)
      return
    }
    if (!task.project) {
      console.error(`[QuintCodingTrigger] Task ${taskId} has no project`)
      return
    }

    const project = task.project
    const displayId = task.displayId || `TASK-${taskId.substring(0, 8)}`

    // 2. Update task status to in_progress
    await db.update(tasks).set({ status: 'in_progress', updatedAt: new Date() } as any).where(eq(tasks.id, taskId))
    eventBus.emit('tasks', { action: 'updated', task: { ...task, status: 'in_progress' } })

    // 3. Set Quint status
    setQuintStatus({
      status: 'coding',
      platform: 'opshub',
      activity: `Coding: ${displayId} ${task.title}`.trim(),
    })

    // Update quint_team_status in DB
    const existingStatus = await db.query.quintTeamStatus.findFirst({ where: eq(quintTeamStatus.userId, QUINT_USER_ID) })
    const statusData = {
      status: 'coding',
      currentTaskId: taskId,
      currentProjectId: project.id,
      statusMessage: `Coding: ${displayId} ${task.title}`.trim(),
      lastHeartbeat: new Date(),
      updatedAt: new Date(),
    }
    if (existingStatus) {
      await db.update(quintTeamStatus).set(statusData as any).where(eq(quintTeamStatus.userId, QUINT_USER_ID))
    } else {
      await db.insert(quintTeamStatus).values({ userId: QUINT_USER_ID, ...statusData } as any)
    }

    // 4. Log activity
    await db.insert(activityLog).values({
      userId: QUINT_USER_ID,
      projectId: project.id,
      action: 'quint.coding.started',
      details: { taskId, taskDisplayId: displayId, taskTitle: task.title, projectName: project.name },
    } as any)

    // 5. Notify team
    const teamMembers = await db.query.users.findMany()
    for (const member of teamMembers) {
      if (member.id === QUINT_USER_ID) continue
      await db.insert(notifications).values({
        userId: member.id,
        title: '🤖 Quint started coding',
        message: `Quint is working on ${displayId} ${task.title} (${project.name})`.trim(),
        type: 'info',
        source: 'quint-coding-trigger',
        sourceUrl: `/projects/${project.id}`,
      } as any).catch(() => {})
    }
    eventBus.emit('notifications', { action: 'created' })

    discordNotifier.notifyQuintLog(
      `🤖 Quint started coding: ${displayId} ${task.title}`,
      `Project: ${project.name} | Priority: ${task.priority} | Branch: feat/${slugify(displayId, task.title)}`
    ).catch(() => {})

    // 6. Send coding prompt to Quint
    const prompt = buildCodingPrompt(task, project, task.epic, task.comments || [])
    const sessionKey = `agent:main:coding:${taskId}`
    console.log(`[QuintCodingTrigger] Sending to Quint (${prompt.length} chars, session: ${sessionKey})`)

    let quintResponded = false
    try {
      const CODING_TIMEOUT = 30 * 60 * 1000 // 30 minutes for coding sessions
      const response = await sendToQuint(prompt, sessionKey, CODING_TIMEOUT)
      quintResponded = true
      console.log(`[QuintCodingTrigger] Quint responded (${response.length} chars)`)

      await db.insert(activityLog).values({
        userId: QUINT_USER_ID,
        projectId: project.id,
        action: 'quint.coding.prompt_delivered',
        details: { taskId, responseLength: response.length, responsePreview: response.substring(0, 500) },
      } as any)
    } catch (err: any) {
      console.error(`[QuintCodingTrigger] Gateway send failed:`, err.message)
      await db.insert(activityLog).values({
        userId: QUINT_USER_ID,
        projectId: project.id,
        action: 'quint.coding.prompt_failed',
        details: { taskId, error: err.message },
      } as any)
    }

    // 7. POST-CODING: Auto-create PR from container changes
    // This runs REGARDLESS of whether Quint responded — catches changes from any source
    console.log(`[QuintCodingTrigger] Running post-coding auto-PR check...`)
    const prUrl = await createAutoPR(displayId, task.title)

    if (prUrl) {
      console.log(`[QuintCodingTrigger] ✅ PR created: ${prUrl}`)
      
      // Update task to review
      await db.update(tasks).set({ status: 'review', updatedAt: new Date() } as any).where(eq(tasks.id, taskId))
      eventBus.emit('tasks', { action: 'updated', task: { ...task, status: 'review' } })

      // Log + notify
      await db.insert(activityLog).values({
        userId: QUINT_USER_ID,
        projectId: project.id,
        action: 'quint.coding.pr_created',
        details: { taskId, taskDisplayId: displayId, prUrl },
      } as any)

      discordNotifier.notifyQuintLog(
        `✅ PR created: ${displayId} ${task.title}`,
        `PR: ${prUrl}`
      ).catch(() => {})

      // Notify team about PR
      for (const member of teamMembers) {
        if (member.id === QUINT_USER_ID) continue
        await db.insert(notifications).values({
          userId: member.id,
          title: `✅ Quint PR ready: ${displayId}`,
          message: `PR created for ${displayId} ${task.title}: ${prUrl}`,
          type: 'info',
          source: 'quint-coding-trigger',
          sourceUrl: prUrl,
        } as any).catch(() => {})
      }
    } else {
      console.log(`[QuintCodingTrigger] No container changes detected for auto-PR`)
    }

    // Reset Quint status (in-memory + DB)
    setQuintStatusWithReset({ status: 'idle', platform: null, activity: '' }, 15_000)
    await db.update(quintTeamStatus).set({
      status: 'idle',
      currentTaskId: null,
      statusMessage: '',
      updatedAt: new Date(),
    } as any).where(eq(quintTeamStatus.userId, QUINT_USER_ID)).catch(() => {})
    console.log(`[QuintCodingTrigger] Status reset to idle`)

  } catch (error: any) {
    console.error(`[QuintCodingTrigger] Error:`, error.message)
    setQuintStatusWithReset({ status: 'idle', platform: null, activity: '' }, 5_000)
    await db.update(quintTeamStatus).set({
      status: 'idle',
      currentTaskId: null,
      statusMessage: '',
      updatedAt: new Date(),
    } as any).where(eq(quintTeamStatus.userId, QUINT_USER_ID)).catch(() => {})
  }
}

/**
 * Build coding prompt for Quint.
 */
function buildCodingPrompt(task: any, project: any, epic: any, taskComments: any[]): string {
  const displayId = task.displayId || `TASK-${task.id.substring(0, 8)}`
  const branchName = `feat/${slugify(displayId, task.title)}`
  const repoUrl = project.githubRepo && project.githubOwner
    ? `https://github.com/${project.githubOwner}/${project.githubRepo}`
    : null

  let prompt = `# 🤖 Coding Task: ${displayId} — ${task.title}\n\n`

  prompt += `## Task\n`
  prompt += `- **ID:** ${displayId}\n- **Title:** ${task.title}\n- **Priority:** ${task.priority}\n`
  if (task.description) prompt += `\n### Description\n${task.description}\n`

  prompt += `\n## Project: ${project.name}\n`
  if (repoUrl) prompt += `- **Repo:** ${repoUrl}\n`
  if (project.frontendUrl) prompt += `- **Frontend:** ${project.frontendUrl}\n`
  if (project.backendUrl) prompt += `- **Backend:** ${project.backendUrl}\n`

  if (epic) {
    prompt += `\n## Epic: ${epic.displayId || ''} ${epic.title}\n`
    if (epic.description) prompt += `${epic.description}\n`
  }

  if (taskComments.length > 0) {
    prompt += `\n## Context from team\n`
    for (const c of taskComments) {
      prompt += `- **${c.user?.name || 'Unknown'}**: ${c.content}\n`
    }
  }

  prompt += `\n## Instructions\n`
  prompt += `You have a Sonnet worker squad available. **DELEGATE this task** instead of coding yourself.\n\n`
  prompt += `**Workers available:**\n`
  prompt += `- **Corey** 🧠 (Backend/API) — session: \`agent:corey:main\` on gateway port 41960\n`
  prompt += `- **Pixie** 🎨 (Frontend/UI) — session: \`agent:pixie:main\` on gateway port 41960\n`
  prompt += `- **Wally** 🛡️ (DevOps/Infra) — session: \`agent:wally:main\` on gateway port 41960\n\n`
  prompt += `**Your job:**\n`
  prompt += `1. Analyze the task and decide which worker fits best\n`
  prompt += `2. Send the task to that worker via HTTP POST to \`http://localhost:41960/v1/chat/completions\`\n`
  prompt += `   - Header: \`Authorization: Bearer $(cat /home/quint/sonnet-agents/.gateway-token)\`\n`
  prompt += `   - Header: \`x-clawdbot-session-key: agent:<worker>:main\` (e.g., agent:corey:main)\n`
  prompt += `   - Body: \`{"model":"clawdbot:<worker>","messages":[{"role":"user","content":"<task details>"}]}\`\n`
  prompt += `3. Include in the task message:\n`
  prompt += `   - Task ID: ${displayId}\n`
  prompt += `   - Branch: \`${branchName}\`\n`
  prompt += `   - Full description and context\n`
  prompt += `   - Instruction to create PR when done\n`
  prompt += `4. Wait for the worker's response\n`
  prompt += `5. Review their work and update task status accordingly\n`
  prompt += `\n## IMPORTANT: Guardrails First!\n`
  prompt += `Before starting ANY coding work, the worker MUST load the CodeVier guardrails using the MCP tool:\n`
  prompt += `\n`
  prompt += `get_relevant_guardrails task="${task.title}"\n`
  prompt += `\n`
  prompt += `(For Sonnet workers: use mcporter call codevier.get_relevant_guardrails)\n`
  prompt += `This is MANDATORY. Do not skip. The guardrails contain TypeScript, security, and code quality rules.\n\n`
  prompt += `⚠️ Do NOT code this yourself. Delegate to the appropriate Sonnet worker.\n`

  return prompt
}

function slugify(displayId: string, title: string): string {
  const id = displayId.toLowerCase().replace(/[^a-z0-9]/g, '-')
  const t = title.toLowerCase().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').substring(0, 40).replace(/-$/, '')
  return id ? `${id}-${t}` : t
}

/**
 * Hook for task updates (PATCH).
 * Skips triggering if task is already in_progress or review (someone is already working on it).
 */
export function checkAndTriggerCoding(taskId: string, changes: Record<string, any>, previousAssigneeId: string | null | undefined, currentStatus?: string): void {
  if (!changes.assigneeId) return
  if (!isQuintUser(changes.assigneeId)) return
  if (isQuintUser(previousAssigneeId)) return
  if (changes.status === 'done' || changes.status === 'cancelled') return
  
  // Guard: Don't trigger if task is already being worked on
  // This prevents duplicate work when someone gives Quint a direct command
  // and then also assigns the OpsHub task
  if (currentStatus === 'in_progress' || currentStatus === 'review') {
    console.log(`[QuintCodingTrigger] Task ${taskId} already ${currentStatus}, skipping trigger`)
    return
  }

  console.log(`[QuintCodingTrigger] Task ${taskId} assigned to Quint, triggering...`)
  triggerQuintCoding(taskId).catch(err => console.error(`[QuintCodingTrigger] Failed:`, err))
}

/**
 * Hook for new tasks (POST).
 * Skips triggering if task is created with in_progress or review status.
 */
export function checkAndTriggerCodingForNewTask(taskId: string, assigneeId: string | null | undefined, isCodeTask: boolean = true, status?: string): void {
  if (!isQuintUser(assigneeId)) return
  if (!isCodeTask) return
  
  // Guard: Don't trigger if task is created already in progress
  // This handles the case where someone creates a task while already working on it
  if (status === 'in_progress' || status === 'review') {
    console.log(`[QuintCodingTrigger] New task ${taskId} created with status ${status}, skipping trigger`)
    return
  }

  console.log(`[QuintCodingTrigger] New task ${taskId} with Quint assignee, triggering...`)
  triggerQuintCoding(taskId).catch(err => console.error(`[QuintCodingTrigger] Failed:`, err))
}
