import { Router } from 'express'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import { eq, desc, and } from 'drizzle-orm'
import {
  db,
  projects,
  tasks,
  epics,
  comments,
  activityLog,
  quintApiKeys,
  quintTeamStatus,
  projectVariables,
  users,
} from '../db/index.js'
import { decrypt } from '../utils/encryption.js'
import { quintAuth } from '../middleware/quint-auth.js'
import { verifyToken } from '../middleware/auth.js'

export const quintRouter = Router()

// ============================================
// Helper: JWT auth guard (for key management endpoints)
// ============================================
function requireJwtAuth(req: any, res: any, next: any) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ') || header.slice(7).startsWith('qk_')) {
    return res.status(401).json({ error: 'JWT authentication required' })
  }

  try {
    const payload = verifyToken(header.slice(7))
    req.user = payload
    next()
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' })
  }
}

// ============================================
// API Key Management (JWT auth required)
// ============================================

const createKeySchema = z.object({
  name: z.string().min(1).max(255),
  expiresInDays: z.number().int().positive().optional(),
})

// POST /api/quint/keys — Generate a new API key (JWT auth)
quintRouter.post('/keys', requireJwtAuth, async (req, res) => {
  try {
    const validation = createKeySchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { name, expiresInDays } = validation.data

    // Generate random key: qk_ + 32 random hex chars
    const randomPart = crypto.randomBytes(16).toString('hex')
    const plainKey = `qk_${randomPart}`

    // Hash the full key
    const keyHash = await bcrypt.hash(plainKey, 10)

    // Store prefix (first 11 chars: "qk_" + 8 hex chars)
    const keyPrefix = plainKey.slice(0, 11)

    // Calculate expiry
    const expiresAt = expiresInDays
      ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000)
      : null

    const [newKey] = await db
      .insert(quintApiKeys)
      .values({
        userId: req.user!.id,
        name,
        keyHash,
        keyPrefix,
        expiresAt,
      } as any)
      .returning()

    res.status(201).json({
      id: newKey.id,
      name: newKey.name,
      keyPrefix: newKey.keyPrefix,
      expiresAt: newKey.expiresAt,
      createdAt: newKey.createdAt,
      // Return plaintext key ONCE
      key: plainKey,
    })
  } catch (error) {
    console.error('Error creating API key:', error)
    res.status(500).json({ error: 'Failed to create API key' })
  }
})

// GET /api/quint/keys — List own API keys (JWT auth)
quintRouter.get('/keys', requireJwtAuth, async (req, res) => {
  try {
    const keys = await db.query.quintApiKeys.findMany({
      where: eq(quintApiKeys.userId, req.user!.id),
      orderBy: [desc(quintApiKeys.createdAt)],
    })

    // Never return the hash
    res.json(
      keys.map((k) => ({
        id: k.id,
        name: k.name,
        keyPrefix: k.keyPrefix,
        lastUsedAt: k.lastUsedAt,
        expiresAt: k.expiresAt,
        createdAt: k.createdAt,
      }))
    )
  } catch (error) {
    console.error('Error listing API keys:', error)
    res.status(500).json({ error: 'Failed to list API keys' })
  }
})

// DELETE /api/quint/keys/:id — Revoke an API key (JWT auth)
quintRouter.delete('/keys/:id', requireJwtAuth, async (req, res) => {
  try {
    const { id } = req.params

    // Only allow deleting own keys
    const [deleted] = await db
      .delete(quintApiKeys)
      .where(and(eq(quintApiKeys.id, id), eq(quintApiKeys.userId, req.user!.id)))
      .returning()

    if (!deleted) {
      return res.status(404).json({ error: 'API key not found' })
    }

    res.json({ success: true })
  } catch (error) {
    console.error('Error revoking API key:', error)
    res.status(500).json({ error: 'Failed to revoke API key' })
  }
})

// ============================================
// All routes below use Quint API key auth
// ============================================
quintRouter.use(
  '/projects',
  quintAuth,
)
quintRouter.use(
  '/tasks',
  quintAuth,
)
quintRouter.use(
  '/activity',
  quintAuth,
)
quintRouter.use(
  '/team',
  quintAuth,
)

// ============================================
// Projects
// ============================================

// GET /api/quint/projects — List projects
quintRouter.get('/projects', async (req, res) => {
  try {
    const result = await db.query.projects.findMany({
      with: {
        businessUnit: true,
      },
      orderBy: (projects, { desc }) => [desc(projects.updatedAt)],
    })

    res.json(
      result.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        description: p.description,
        status: p.status,
        businessUnit: p.businessUnit
          ? { id: p.businessUnit.id, name: p.businessUnit.name }
          : null,
        githubRepo: p.githubRepo,
        frontendUrl: p.frontendUrl,
        backendUrl: p.backendUrl,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      }))
    )
  } catch (error) {
    console.error('Error fetching projects:', error)
    res.status(500).json({ error: 'Failed to fetch projects' })
  }
})

// ============================================
// Tasks
// ============================================

const createTaskSchema = z.object({
  projectId: z.string().uuid(),
  epicId: z.string().uuid().optional(),
  title: z.string().min(1).max(500),
  description: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  assigneeId: z.string().uuid().optional(),
  isCodeTask: z.boolean().optional(),
})

const updateTaskSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  description: z.string().optional(),
  status: z
    .enum(['backlog', 'todo', 'in_progress', 'review', 'done', 'cancelled'])
    .optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  epicId: z.string().uuid().nullable().optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  isCodeTask: z.boolean().optional(),
})

const createCommentSchema = z.object({
  content: z.string().min(1),
})

// GET /api/quint/tasks — List tasks with filters
quintRouter.get('/tasks', async (req, res) => {
  try {
    const { projectId, assigneeId, status, epicId } = req.query

    let whereClause = undefined

    if (projectId) {
      whereClause = eq(tasks.projectId, projectId as string)
    } else if (assigneeId) {
      whereClause = eq(tasks.assigneeId, assigneeId as string)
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
      orderBy: (tasks, { desc }) => [desc(tasks.updatedAt)],
    })

    // Filter by status in-memory if provided
    const filtered = status
      ? result.filter((t) => t.status === status)
      : result

    res.json(filtered)
  } catch (error) {
    console.error('Error fetching tasks:', error)
    res.status(500).json({ error: 'Failed to fetch tasks' })
  }
})

// GET /api/quint/tasks/:id — Get single task with details
quintRouter.get('/tasks/:id', async (req, res) => {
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

// POST /api/quint/tasks — Create task
quintRouter.post('/tasks', async (req, res) => {
  try {
    const validation = createTaskSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { projectId, epicId, title, description, priority, assigneeId, isCodeTask } =
      validation.data

    // Verify project exists
    const project = await db.query.projects.findFirst({
      where: eq(projects.id, projectId),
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

    const [newTask] = await db
      .insert(tasks)
      .values({
        projectId,
        epicId: epicId ?? null,
        assigneeId: assigneeId ?? null,
        title,
        description: description ?? null,
        priority: priority ?? 'medium',
        isCodeTask: isCodeTask ?? true,
      } as any)
      .returning()

    // Log activity
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId,
        action: 'quint.task.created',
        details: { taskId: newTask.id, title },
      } as any)
      .then(() => {})
      .catch(() => {})

    res.status(201).json(newTask)
  } catch (error) {
    console.error('Error creating task:', error)
    res.status(500).json({ error: 'Failed to create task' })
  }
})

// PATCH /api/quint/tasks/:id — Update task
quintRouter.patch('/tasks/:id', async (req, res) => {
  try {
    const { id } = req.params
    const validation = updateTaskSchema.safeParse(req.body)

    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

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

    // Log activity
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId: updated.projectId,
        action: 'quint.task.updated',
        details: { taskId: id, changes: validation.data },
      } as any)
      .then(() => {})
      .catch(() => {})

    res.json(updated)
  } catch (error) {
    console.error('Error updating task:', error)
    res.status(500).json({ error: 'Failed to update task' })
  }
})

// POST /api/quint/tasks/:id/comment — Add comment to task
quintRouter.post('/tasks/:id/comment', async (req, res) => {
  try {
    const { id } = req.params
    const validation = createCommentSchema.safeParse(req.body)

    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    // Verify task exists
    const task = await db.query.tasks.findFirst({
      where: eq(tasks.id, id),
    })

    if (!task) {
      return res.status(404).json({ error: 'Task not found' })
    }

    const [newComment] = await db
      .insert(comments)
      .values({
        taskId: id,
        userId: req.user?.id ?? null,
        content: validation.data.content,
      } as any)
      .returning()

    // Fetch with user relation
    const full = await db.query.comments.findFirst({
      where: eq(comments.id, newComment.id),
      with: { user: true },
    })

    res.status(201).json(full)
  } catch (error) {
    console.error('Error creating comment:', error)
    res.status(500).json({ error: 'Failed to create comment' })
  }
})

// ============================================
// Activity
// ============================================

const logActivitySchema = z.object({
  action: z.string().min(1).max(100),
  projectId: z.string().uuid().optional(),
  details: z.record(z.unknown()).optional(),
})

// GET /api/quint/activity — Recent activity feed
quintRouter.get('/activity', async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 20, 100)
    const projectId = req.query.projectId as string | undefined

    const where = projectId ? eq(activityLog.projectId, projectId) : undefined

    const entries = await db.query.activityLog.findMany({
      where,
      orderBy: [desc(activityLog.createdAt)],
      limit,
      with: {
        user: true,
        project: true,
      },
    })

    res.json(
      entries.map((e) => ({
        id: e.id,
        action: e.action,
        details: e.details,
        createdAt: e.createdAt,
        user: e.user
          ? { id: e.user.id, name: e.user.name, email: e.user.email }
          : null,
        project: e.project
          ? { id: e.project.id, name: e.project.name, slug: e.project.slug }
          : null,
      }))
    )
  } catch (error) {
    console.error('Error fetching activity:', error)
    res.status(500).json({ error: 'Failed to fetch activity' })
  }
})

// POST /api/quint/activity — Log activity from Quint/QuintCoder
quintRouter.post('/activity', async (req, res) => {
  try {
    const validation = logActivitySchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { action, projectId, details } = validation.data

    const [entry] = await db
      .insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId: projectId ?? null,
        action,
        details: details ?? null,
      } as any)
      .returning()

    res.status(201).json(entry)
  } catch (error) {
    console.error('Error logging activity:', error)
    res.status(500).json({ error: 'Failed to log activity' })
  }
})

// ============================================
// Team Status
// ============================================

const updateStatusSchema = z.object({
  status: z.enum(['online', 'coding', 'reviewing', 'meeting', 'offline']),
  currentTaskId: z.string().uuid().nullable().optional(),
  currentProjectId: z.string().uuid().nullable().optional(),
  statusMessage: z.string().max(500).nullable().optional(),
})

// GET /api/quint/team/status — Get all team members' status
quintRouter.get('/team/status', async (req, res) => {
  try {
    const statuses = await db.query.quintTeamStatus.findMany({
      with: {
        user: true,
        currentTask: true,
        currentProject: true,
      },
    })

    res.json(
      statuses.map((s) => ({
        id: s.id,
        user: s.user
          ? { id: s.user.id, name: s.user.name, email: s.user.email }
          : null,
        status: s.status,
        statusMessage: s.statusMessage,
        currentTask: s.currentTask
          ? { id: s.currentTask.id, title: s.currentTask.title, status: s.currentTask.status }
          : null,
        currentProject: s.currentProject
          ? { id: s.currentProject.id, name: s.currentProject.name }
          : null,
        lastHeartbeat: s.lastHeartbeat,
        updatedAt: s.updatedAt,
      }))
    )
  } catch (error) {
    console.error('Error fetching team status:', error)
    res.status(500).json({ error: 'Failed to fetch team status' })
  }
})

// ============================================
// User Identity Resolution
// ============================================

// GET /api/quint/team/members — List all team members with platform IDs
quintRouter.get('/team/members', async (req, res) => {
  try {
    const allUsers = await db.query.users.findMany({
      orderBy: (users, { asc }) => [asc(users.name)],
    })

    res.json(
      allUsers.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        telegramId: u.telegramId,
        discordId: u.discordId,
        githubUsername: u.githubUsername,
        role: u.role,
      }))
    )
  } catch (error) {
    console.error('Error fetching team members:', error)
    res.status(500).json({ error: 'Failed to fetch team members' })
  }
})

// GET /api/quint/team/resolve?platform=telegram&platformId=345735817 — Resolve user by platform ID
quintRouter.get('/team/resolve', async (req, res) => {
  try {
    const { platform, platformId } = req.query

    if (!platform || !platformId) {
      return res.status(400).json({ error: 'platform and platformId are required' })
    }

    let where
    switch (platform) {
      case 'telegram':
        where = eq(users.telegramId, platformId as string)
        break
      case 'discord':
        where = eq(users.discordId, platformId as string)
        break
      case 'github':
        where = eq(users.githubUsername, platformId as string)
        break
      default:
        return res.status(400).json({ error: 'Invalid platform. Use: telegram, discord, github' })
    }

    const user = await db.query.users.findFirst({ where })

    if (!user) {
      return res.status(404).json({ error: 'User not found for this platform ID' })
    }

    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      telegramId: user.telegramId,
      discordId: user.discordId,
      githubUsername: user.githubUsername,
      role: user.role,
    })
  } catch (error) {
    console.error('Error resolving user:', error)
    res.status(500).json({ error: 'Failed to resolve user' })
  }
})

// GET /api/quint/projects/:id/variables/bundle — Get all project vars (decrypted)
quintRouter.get('/projects/:id/variables/bundle', async (req, res) => {
  try {
    const projectId = req.params.id

    const project = await db.query.projects.findFirst({
      where: eq(projects.id, projectId),
    })
    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    const vars = await db.query.projectVariables.findMany({
      where: eq(projectVariables.projectId, projectId),
      orderBy: (v, { asc }) => [asc(v.key)],
    })

    const bundle: Record<string, string> = {}
    for (const v of vars) {
      bundle[v.key] = decrypt(v.encryptedValue)
    }

    // Audit log
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId,
        action: 'quint.variables.bundle_accessed',
        details: {
          projectName: project.name,
          variableCount: vars.length,
          accessedBy: req.user?.email ?? 'api_key',
        },
      } as any)
      .catch(() => {})

    res.json({
      projectId: project.id,
      projectSlug: project.slug,
      variables: bundle,
    })
  } catch (error) {
    console.error('Error fetching variable bundle:', error)
    res.status(500).json({ error: 'Failed to fetch variable bundle' })
  }
})

// PUT /api/quint/team/status — Update own status (heartbeat from QuintCoder)
quintRouter.put('/team/status', async (req, res) => {
  try {
    const validation = updateStatusSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const userId = req.user!.id
    const { status, currentTaskId, currentProjectId, statusMessage } = validation.data
    const now = new Date()

    // Upsert: try update first, insert if not found
    const existing = await db.query.quintTeamStatus.findFirst({
      where: eq(quintTeamStatus.userId, userId),
    })

    if (existing) {
      const updateData: any = {
        status,
        lastHeartbeat: now,
        updatedAt: now,
      }
      if (currentTaskId !== undefined) updateData.currentTaskId = currentTaskId
      if (currentProjectId !== undefined) updateData.currentProjectId = currentProjectId
      if (statusMessage !== undefined) updateData.statusMessage = statusMessage

      const [updated] = await db
        .update(quintTeamStatus)
        .set(updateData)
        .where(eq(quintTeamStatus.userId, userId))
        .returning()

      return res.json(updated)
    }

    // Insert new status record
    const [created] = await db
      .insert(quintTeamStatus)
      .values({
        userId,
        status,
        currentTaskId: currentTaskId ?? null,
        currentProjectId: currentProjectId ?? null,
        statusMessage: statusMessage ?? null,
        lastHeartbeat: now,
        updatedAt: now,
      } as any)
      .returning()

    res.status(201).json(created)
  } catch (error) {
    console.error('Error updating team status:', error)
    res.status(500).json({ error: 'Failed to update team status' })
  }
})
