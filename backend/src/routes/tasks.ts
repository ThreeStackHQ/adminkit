import { checkAndTriggerCodingForNewTask, checkAndTriggerCoding } from '../services/quintCodingTrigger.js';
import { Router } from 'express'
import { db, tasks, projects, epics, bugReports, taskDependencies } from '../db/index.js'
import { eq, and, sql } from 'drizzle-orm'
import { z } from 'zod'
import * as githubSync from '../services/githubSync.js'
import * as discordNotifier from '../services/discordNotifier.js'
import { dmReporter, formatReportNumber, DM_MESSAGES, updateReportEmbed } from '../utils/discordDm.js'
import { generateDisplayId, getBusinessUnitIdFromProject } from '../utils/displayId.js'
import { eventBus } from '../services/eventBus.js'
import { auditMiddleware, setAuditOldValue } from '../middleware/audit.js'

export const tasksRouter = Router()

// Validation schemas
const createTaskSchema = z.object({
  projectId: z.string().uuid(),
  epicId: z.string().uuid().optional(),
  title: z.string().min(1).max(500),
  description: z.string().optional(),
  icon: z.string().max(100).optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  isCodeTask: z.boolean().optional(),
})

const updateTaskSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  description: z.string().optional(),
  icon: z.string().max(100).nullable().optional(),
  status: z
    .enum(['backlog', 'todo', 'in_progress', 'review', 'done', 'cancelled', 'archived'])
    .optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  epicId: z.string().uuid().nullable().optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  isCodeTask: z.boolean().optional(),
})

// GET /api/tasks - List all tasks (optionally filtered)
tasksRouter.get('/', async (req, res) => {
  try {
    const { projectId, epicId, status } = req.query

    let whereClause = undefined

    if (projectId) {
      whereClause = eq(tasks.projectId, projectId as string)
    } else if (epicId) {
      whereClause = eq(tasks.epicId, epicId as string)
    }

    const result = await db.query.tasks.findMany({
      where: whereClause,
      with: {
        project: true,
        epic: true,
        assignee: true,
      },
      orderBy: (tasks, { desc }) => [desc(tasks.createdAt)],
    })

    // Filter by status if provided; exclude archived by default
    const filtered = status
      ? result.filter((t) => t.status === status)
      : result.filter((t) => t.status !== 'archived')

    res.json(filtered)
  } catch (error) {
    console.error('Error fetching tasks:', error)
    res.status(500).json({ error: 'Failed to fetch tasks' })
  }
})

// GET /api/tasks/:id - Get single task
tasksRouter.get('/:id', async (req, res) => {
  try {
    const { id } = req.params

    const task = await db.query.tasks.findFirst({
      where: eq(tasks.id, id),
      with: {
        project: true,
        epic: true,
        assignee: true,
        comments: {
          with: { user: true },
          orderBy: (comments, { asc }) => [asc(comments.createdAt)],
        },
        blockedBy: {
          with: {
            blockerTask: {
              columns: {
                id: true,
                displayId: true,
                title: true,
                status: true,
                priority: true,
              },
            },
          },
        },
        blocking: {
          with: {
            task: {
              columns: {
                id: true,
                displayId: true,
                title: true,
                status: true,
                priority: true,
              },
            },
          },
        },
      },
    })

    if (!task) {
      return res.status(404).json({ error: 'Task not found' })
    }

    res.json(task)
  } catch (error) {
    console.error('Error fetching task:', error)
    res.status(500).json({ error: 'Failed to fetch task' })
  }
})

// POST /api/tasks - Create new task
tasksRouter.post('/', auditMiddleware('tasks', 'create'), async (req, res) => {
  try {
    const validation = createTaskSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { projectId, epicId, title, description, icon, priority, isCodeTask } = validation.data

    // Verify project exists — load with business unit for Discord channel routing
    const project = await db.query.projects.findFirst({
      where: eq(projects.id, projectId),
      with: { businessUnit: true },
    })

    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    // Verify epic exists if provided
    if (epicId) {
      const epic = await db.query.epics.findFirst({
        where: eq(epics.id, epicId),
      })

      if (!epic) {
        return res.status(404).json({ error: 'Epic not found' })
      }
    }

    // Duplicate detection: reject if same title+project created in last 60s
    const recentDupe = await db.query.tasks.findFirst({
      where: and(
        eq(tasks.projectId, projectId),
        eq(tasks.title, title),
        sql`${tasks.createdAt} > NOW() - INTERVAL '60 seconds'`
      ),
    })
    if (recentDupe) {
      return res.status(409).json({
        error: 'Duplicate task — same title was created less than 60s ago',
        existingTask: { id: recentDupe.id, displayId: recentDupe.displayId },
      })
    }

    // Generate display ID
    let displayId: string | null = null
    try {
      const buId = await getBusinessUnitIdFromProject(projectId)
      displayId = await generateDisplayId(buId, 'T')
    } catch (e) {
      console.error('Failed to generate display ID for task:', e)
    }

    const [newTask] = await db
      .insert(tasks)
      .values({
        projectId,
        epicId: epicId ?? null,
        title,
        description: description ?? null,
        icon: icon ?? null,
        priority: priority ?? 'medium',
        isCodeTask: isCodeTask ?? true,
        displayId,
      } as any)
      .returning()

    // Return 201 immediately — side effects below must not fail the response
    res.status(201).json(newTask)

    // --- Non-blocking side effects (failures logged, not returned to caller) ---

    // Emit to live dashboard
    eventBus.emit('tasks', { action: 'created', task: newTask })

    // Check if this new task should trigger coding
    checkAndTriggerCodingForNewTask(newTask.id, newTask.assigneeId, newTask.isCodeTask ?? false);

    // Sync to GitHub (async, non-blocking)
    githubSync.syncTaskCreated(newTask.id).catch(() => {})

    // Send Discord notification + create private thread
    try {
      const discordResult = await discordNotifier.notifyTaskCreated(newTask, project)
      if (discordResult.messageId) {
        await db.update(tasks).set({
          discordMessageId: discordResult.messageId,
          ...(discordResult.threadId ? { discordThreadId: discordResult.threadId } : {})
        } as any).where(eq(tasks.id, newTask.id))
      }
    } catch (e) {
      console.error('Discord notification failed for task', newTask.displayId, e)
    }

    // Log to #quint-log
    discordNotifier.notifyQuintLog(
      `Task created: ${newTask.displayId || ''} ${newTask.title}`,
      `Project: ${project?.name || 'unknown'} • Status: ${newTask.status} • Priority: ${newTask.priority}`
    ).catch(() => {})
  } catch (error) {
    console.error('Error creating task:', error)
    res.status(500).json({ error: 'Failed to create task' })
  }
})

// PATCH /api/tasks/:id - Update task
tasksRouter.patch('/:id', auditMiddleware('tasks', 'update'), async (req, res) => {
  try {
    const idParam = req.params.id
    const id = Array.isArray(idParam) ? idParam[0] : idParam
    const validation = updateTaskSchema.safeParse(req.body)

    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    // Fetch existing task for audit log and coding trigger
    const existing = await db.query.tasks.findFirst({ where: eq(tasks.id, id) })
    if (!existing) {
      return res.status(404).json({ error: 'Task not found' })
    }

    // Store old value for audit log
    setAuditOldValue(res, existing)

    // Get previous assignee for coding trigger
    const previousAssigneeId = existing.assigneeId

    const updateData: any = { ...validation.data }
    updateData.updatedAt = new Date()

    const [updated] = await db
      .update(tasks)
      .set(updateData)
      .where(eq(tasks.id, id))
      .returning()

    if (!updated) {
      return res.status(404).json({ error: 'Task not found' })
    }

    // Check if assignment changed to Quint → trigger auto-coding
    if (validation.data.assigneeId !== undefined) {
      checkAndTriggerCoding(id, validation.data, previousAssigneeId)
    }

    // Emit to live dashboard
    eventBus.emit('tasks', { action: 'updated', task: updated })

    // Sync to GitHub (async, non-blocking)
    githubSync.syncTaskUpdated(id, validation.data).catch(() => {})

    // Send Discord notification
    const project = await db.query.projects.findFirst({ where: eq(projects.id, updated.projectId), with: { businessUnit: true } })
    const discordMsgId = await discordNotifier.notifyTaskUpdated(updated, project, validation.data)
    // If this is the first Discord message for this task, save it
    if (discordMsgId && !updated.discordMessageId) {
      await db.update(tasks).set({ discordMessageId: discordMsgId } as any).where(eq(tasks.id, id))
    }

    // Check if this task is linked to a bug report and notify the reporter
    if (validation.data.status) {
      await notifyReporterOfTaskStatusChange(id, validation.data.status)
    }

    // CV-T133: Auto-notify when blocker task is completed
    if (validation.data.status === 'done') {
      await notifyBlockedTasksOnCompletion(id, updated)
    }

    res.json(updated)
  } catch (error) {
    console.error('Error updating task:', error)
    res.status(500).json({ error: 'Failed to update task' })
  }
})

// DELETE /api/tasks/:id - Delete task
tasksRouter.delete('/:id', auditMiddleware('tasks', 'delete'), async (req, res) => {
  try {
    const idParam = req.params.id
    const id = Array.isArray(idParam) ? idParam[0] : idParam

    // Fetch existing task for audit log
    const existing = await db.query.tasks.findFirst({ where: eq(tasks.id, id) })
    if (existing) {
      setAuditOldValue(res, existing)
    }

    const [deleted] = await db
      .delete(tasks)
      .where(eq(tasks.id, id))
      .returning()

    if (!deleted) {
      return res.status(404).json({ error: 'Task not found' })
    }

    res.json({ success: true, deleted })
  } catch (error) {
    console.error('Error deleting task:', error)
    res.status(500).json({ error: 'Failed to delete task' })
  }
})

// PATCH /api/tasks/:id/status - Quick status update
tasksRouter.patch('/:id/status', async (req, res) => {
  try {
    const { id } = req.params
    const { status } = req.body

    const validStatuses = [
      'backlog',
      'todo',
      'in_progress',
      'review',
      'done',
      'cancelled',
    ]
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' })
    }

    const updateData: any = {
      status,
      updatedAt: new Date(),
    }

    const [updated] = await db
      .update(tasks)
      .set(updateData)
      .where(eq(tasks.id, id))
      .returning()

    if (!updated) {
      return res.status(404).json({ error: 'Task not found' })
    }

    // Emit to live dashboard
    eventBus.emit('tasks', { action: 'updated', task: updated })

    // Sync status change to GitHub (async, non-blocking)
    githubSync.syncTaskUpdated(id, { status }).catch(() => {})

    // Send Discord notification
    const project = await db.query.projects.findFirst({ where: eq(projects.id, updated.projectId), with: { businessUnit: true } })
    const discordMsgId = await discordNotifier.notifyTaskUpdated(updated, project, { status })
    // If this is the first Discord message for this task, save it
    if (discordMsgId && !updated.discordMessageId) {
      await db.update(tasks).set({ discordMessageId: discordMsgId } as any).where(eq(tasks.id, id))
    }

    // Check if this task is linked to a bug report and notify the reporter
    await notifyReporterOfTaskStatusChange(id, status)

    res.json(updated)
  } catch (error) {
    console.error('Error updating task status:', error)
    res.status(500).json({ error: 'Failed to update task status' })
  }
})

// GET /api/tasks/:id/blockers - Get task blockers
tasksRouter.get('/:id/blockers', async (req, res) => {
  try {
    const { id } = req.params

    // Verify task exists
    const task = await db.query.tasks.findFirst({
      where: eq(tasks.id, id),
    })

    if (!task) {
      return res.status(404).json({ error: 'Task not found' })
    }

    const blockers = await db.query.taskDependencies.findMany({
      where: eq(taskDependencies.taskId, id),
      with: {
        blockerTask: {
          columns: {
            id: true,
            displayId: true,
            title: true,
            status: true,
            priority: true,
          },
        },
      },
    })

    res.json(blockers)
  } catch (error) {
    console.error('Error fetching task blockers:', error)
    res.status(500).json({ error: 'Failed to fetch task blockers' })
  }
})

// POST /api/tasks/:id/blockers - Add blocker to task
tasksRouter.post('/:id/blockers', async (req, res) => {
  try {
    const { id } = req.params
    const { blockedByTaskId } = req.body

    if (!blockedByTaskId) {
      return res.status(400).json({ error: 'blockedByTaskId is required' })
    }

    // Verify both tasks exist
    const task = await db.query.tasks.findFirst({
      where: eq(tasks.id, id),
      with: { project: { with: { businessUnit: true } } },
    })

    if (!task) {
      return res.status(404).json({ error: 'Task not found' })
    }

    const blockerTask = await db.query.tasks.findFirst({
      where: eq(tasks.id, blockedByTaskId),
    })

    if (!blockerTask) {
      return res.status(404).json({ error: 'Blocker task not found' })
    }

    // Check if dependency already exists
    const existing = await db.query.taskDependencies.findFirst({
      where: and(
        eq(taskDependencies.taskId, id),
        eq(taskDependencies.blockedByTaskId, blockedByTaskId)
      ),
    })

    if (existing) {
      return res.status(400).json({ error: 'Dependency already exists' })
    }

    // Create dependency
    const [newDependency] = await db
      .insert(taskDependencies)
      .values({
        taskId: id,
        blockedByTaskId,
      } as any)
      .returning()

    // Emit to live dashboard
    eventBus.emit('tasks', { action: 'blocker_added', taskId: id, blockedByTaskId })

    // Send Discord notification
    await discordNotifier.notifyTaskBlocked(task, blockerTask)

    // Log to #quint-log
    discordNotifier.notifyQuintLog(
      `Task blocked: ${task.displayId || ''} ${task.title}`,
      `Blocked by: ${blockerTask.displayId || ''} ${blockerTask.title}`
    ).catch(() => {})

    res.status(201).json(newDependency)
  } catch (error) {
    console.error('Error adding task blocker:', error)
    res.status(500).json({ error: 'Failed to add task blocker' })
  }
})

// DELETE /api/tasks/:id/blockers/:blockerId - Remove blocker from task
tasksRouter.delete('/:id/blockers/:blockerId', async (req, res) => {
  try {
    const { id, blockerId } = req.params

    // Verify task exists
    const task = await db.query.tasks.findFirst({
      where: eq(tasks.id, id),
      with: { project: { with: { businessUnit: true } } },
    })

    if (!task) {
      return res.status(404).json({ error: 'Task not found' })
    }

    // Delete dependency
    const [deleted] = await db
      .delete(taskDependencies)
      .where(
        and(
          eq(taskDependencies.taskId, id),
          eq(taskDependencies.blockedByTaskId, blockerId)
        )
      )
      .returning()

    if (!deleted) {
      return res.status(404).json({ error: 'Dependency not found' })
    }

    // Emit to live dashboard
    eventBus.emit('tasks', { action: 'blocker_removed', taskId: id, blockedByTaskId: blockerId })

    // Send Discord notification
    const blockerTask = await db.query.tasks.findFirst({
      where: eq(tasks.id, blockerId),
    })

    if (blockerTask) {
      await discordNotifier.notifyTaskUnblocked(task, blockerTask)

      // Log to #quint-log
      discordNotifier.notifyQuintLog(
        `Task unblocked: ${task.displayId || ''} ${task.title}`,
        `Unblocked from: ${blockerTask.displayId || ''} ${blockerTask.title}`
      ).catch(() => {})
    }

    res.json({ success: true, deleted })
  } catch (error) {
    console.error('Error removing task blocker:', error)
    res.status(500).json({ error: 'Failed to remove task blocker' })
  }
})

// Helper function to notify bug report reporters when linked task status changes
async function notifyReporterOfTaskStatusChange(taskId: string, newStatus: string): Promise<void> {
  try {
    // Check if this task is linked to any bug reports
    const linkedReports = await db.query.bugReports.findMany({
      where: eq(bugReports.taskId, taskId),
    })

    for (const report of linkedReports) {
      const reportType = (report as any).type || 'bug'
      const reportRef = (report as any).displayId || formatReportNumber(reportType, report.reportNumber!)
      const message = DM_MESSAGES.taskUpdate(reportType, reportRef, newStatus)
      
      // 1. Send DM to reporter
      dmReporter(report.reporterDiscordId, message).catch((error) => {
        console.error(`[tasks] Failed to notify reporter ${report.reporterDiscordId}:`, error)
      })

      // 2. Update the Discord embed in the channel
      if (report.reporterDiscordId && report.reporterDiscordName) {
        updateReportEmbed({
          discordMessageId: (report as any).discordMessageId,
          type: reportType,
          reportNumber: report.reportNumber!,
          displayId: (report as any).displayId || null,
          description: report.description,
          reporterDiscordId: report.reporterDiscordId,
          reporterDiscordName: report.reporterDiscordName,
        }, newStatus).catch((error) => {
          console.error(`[tasks] Failed to update Discord embed for ${reportRef}:`, error)
        })
      }
    }
  } catch (error) {
    console.error('[tasks] Error checking for linked bug reports:', error)
  }
}

// Helper function to notify blocked tasks when blocker is completed (CV-T133)
async function notifyBlockedTasksOnCompletion(taskId: string, completedTask: any): Promise<void> {
  try {
    // Find all tasks that are blocked by this task
    const blockedDependencies = await db.query.taskDependencies.findMany({
      where: eq(taskDependencies.blockedByTaskId, taskId),
      with: {
        task: {
          with: {
            project: {
              with: { businessUnit: true },
            },
          },
        },
      },
    })

    if (blockedDependencies.length === 0) {
      return // No tasks blocked by this one
    }

    console.log(`[tasks] Task ${taskId} completed. Notifying ${blockedDependencies.length} blocked task(s)`)

    // Send notifications for each blocked task
    for (const dep of blockedDependencies) {
      const blockedTask = dep.task

      if (!blockedTask) continue

      // Send Discord notification that the blocker is now done
      await discordNotifier.notifyTaskUnblocked(blockedTask, completedTask)

      // Log to #quint-log
      discordNotifier.notifyQuintLog(
        `Task unblocked: ${blockedTask.displayId || ''} ${blockedTask.title}`,
        `Blocker completed: ${completedTask.displayId || ''} ${completedTask.title}`
      ).catch(() => {})
    }
  } catch (error) {
    console.error('[tasks] Error notifying blocked tasks:', error)
  }
}
