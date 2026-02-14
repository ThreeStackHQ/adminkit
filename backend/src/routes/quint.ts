import { Router } from 'express'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import { eq, desc, and, ilike, sql } from 'drizzle-orm'
import {
  db,
  projects,
  tasks,
  epics,
  ideas, // CV-T45
  comments,
  activityLog,
  quintApiKeys,
  quintTeamStatus,
  projectVariables,
  users,
  businessUnits,
  notifications,
  bugReports,
  taskAssignments,
} from '../db/index.js'
import { decrypt } from '../utils/encryption.js'
import { quintAuth } from '../middleware/quint-auth.js'
import { verifyToken } from '../middleware/auth.js'
import * as githubSync from '../services/githubSync.js'
import * as discordNotifier from '../services/discordNotifier.js'
import { generateDisplayId, getBusinessUnitIdFromProject } from '../utils/displayId.js'
import { eventBus } from '../services/eventBus.js'
import { getQuintStatus, onQuintStatusChange, setQuintStatusWithReset } from '../services/quintStatus.js'
import { checkAndTriggerCoding, checkAndTriggerCodingForNewTask, triggerQuintCoding, getQuintUserId, isQuintUser, getQueue } from '../services/quintCodingTrigger.js'
import { handlePRForReview } from '../services/prReviewAgent.js'
import { prReviews } from '../db/index.js'
import * as settings from '../services/platformSettingsService.js'
import { autoIconForTask, autoIconForEpic, autoIconForProject } from '../utils/autoIcon.js'
import { auditMiddleware, setAuditOldValue } from '../middleware/audit.js'

export const quintRouter = Router()

// ============================================
// Quint Live Status (no auth — public)
// ============================================

// GET /api/quint/status — Current Quint state
quintRouter.get('/status', (_req, res) => {
  res.json(getQuintStatus())
})

// GET /api/quint/queue — Coding task queue state (public)
quintRouter.get('/queue', (_req, res) => {
  res.json(getQueue())
})

// POST /api/quint/status — Update Quint state (from external platforms like Telegram)
// Requires X-Quint-Key auth
quintRouter.post('/status', quintAuth, (req, res) => {
  const { status, platform, activity, user } = req.body
  const validStatuses = ['idle', 'thinking', 'chatting', 'reviewing', 'coding', 'assigning']
  const validPlatforms = ['discord', 'telegram', 'opshub', 'vscode', null]

  if (status && !validStatuses.includes(status)) {
    return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` })
  }
  if (platform && !validPlatforms.includes(platform)) {
    return res.status(400).json({ error: `Invalid platform. Must be one of: ${validPlatforms.join(', ')}` })
  }

  setQuintStatusWithReset(
    { status: status || 'chatting', platform: platform || null, activity: activity || '', user: user || undefined },
    15_000 // Auto-reset to idle after 15 seconds
  )

  res.json({ ok: true, state: getQuintStatus() })
})

// GET /api/quint/status/stream — SSE stream of state changes
quintRouter.get('/status/stream', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'Access-Control-Allow-Origin': '*',
  })

  // Send current state immediately
  res.write(`data: ${JSON.stringify(getQuintStatus())}\n\n`)

  // Push updates
  const unsubscribe = onQuintStatusChange((state) => {
    res.write(`data: ${JSON.stringify(state)}\n\n`)
  })

  // Keep-alive every 30s
  const keepAlive = setInterval(() => {
    res.write(': keep-alive\n\n')
  }, 30_000)

  req.on('close', () => {
    unsubscribe()
    clearInterval(keepAlive)
  })
})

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
// Secrets — Decrypted platform settings
// ============================================

// GET /api/quint/secrets/:key — Get a decrypted platform setting
quintRouter.get('/secrets/:key', quintAuth, async (req, res) => {
  try {
    const key = req.params.key as string
    // Validate key exists in PLATFORM_KEYS to prevent arbitrary DB reads
    if (!(key in settings.PLATFORM_KEYS)) {
      return res.status(400).json({ error: `Unknown setting key: ${key}` })
    }
    const value = await settings.get(key as any)
    if (!value) return res.status(404).json({ error: `Setting ${key} not configured` })
    res.json({ key, value })
  } catch (error: any) {
    console.error('[Quint API] Secrets error:', error)
    res.status(500).json({ error: error.message || 'Failed to fetch secret' })
  }
})

// GET /api/quint/secrets — List all available setting keys (no values)
quintRouter.get('/secrets', quintAuth, async (_req, res) => {
  const keys = Object.entries(settings.PLATFORM_KEYS).map(([key, meta]) => ({
    key,
    category: meta.category,
    label: meta.label,
    sensitive: meta.sensitive,
  }))
  res.json({ keys })
})

// ============================================
// OAuth Token Sync (cross-machine agent sync)
// ============================================

const oauthSyncSchema = z.object({
  access: z.string().min(1),
  refresh: z.string().min(1),
  expires: z.number().int().positive(),
})

// PUT /api/quint/oauth-sync — Store refreshed OAuth credentials (agents push after refresh)
quintRouter.put('/oauth-sync', quintAuth, async (req, res) => {
  try {
    const validation = oauthSyncSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { access, refresh, expires } = validation.data

    // Reject stale tokens
    if (expires <= Date.now()) {
      return res.status(400).json({ error: 'Token already expired' })
    }

    await settings.set('CLAUDE_OAUTH_CREDENTIALS', JSON.stringify({ access, refresh, expires }))

    res.json({ ok: true })
  } catch (error: any) {
    console.error('[Quint API] OAuth sync PUT error:', error)
    res.status(500).json({ error: error.message || 'Failed to store OAuth credentials' })
  }
})

// GET /api/quint/oauth-sync — Get latest OAuth credentials (agents pull on load)
quintRouter.get('/oauth-sync', quintAuth, async (req, res) => {
  try {
    const raw = await settings.get('CLAUDE_OAUTH_CREDENTIALS')
    if (!raw) {
      return res.status(404).json({ error: 'No OAuth credentials stored' })
    }

    const data = JSON.parse(raw)
    if (!data.access || !data.refresh || typeof data.expires !== 'number') {
      return res.status(500).json({ error: 'Stored credentials are malformed' })
    }

    res.json({ access: data.access, refresh: data.refresh, expires: data.expires })
  } catch (error: any) {
    console.error('[Quint API] OAuth sync GET error:', error)
    res.status(500).json({ error: error.message || 'Failed to fetch OAuth credentials' })
  }
})

// ============================================
// Projects
// ============================================

// GET /api/quint/projects — List projects
quintRouter.get('/projects', async (req, res) => {
  try {
    const { businessUnit } = req.query

    const result = await db.query.projects.findMany({
      where: businessUnit
        ? eq(projects.businessUnit, businessUnit as string)
        : undefined,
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
        businessUnitCode: p.businessUnit, // Add the new direct field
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

// GET /api/quint/projects/:id — Get single project
quintRouter.get('/projects/:id', async (req, res) => {
  try {
    const { id } = req.params
    const project = await db.query.projects.findFirst({
      where: eq(projects.id, id),
      with: {
        businessUnit: true,
        epics: true,
        tasks: { with: { assignee: true, epic: true } },
      },
    })

    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    res.json({
      ...project,
      businessUnit: project.businessUnit
        ? { id: project.businessUnit.id, name: project.businessUnit.name }
        : null,
    })
  } catch (error) {
    console.error('Error fetching project:', error)
    res.status(500).json({ error: 'Failed to fetch project' })
  }
})

// POST /api/quint/projects — Create project
// icon: Optional Material Symbols icon name (e.g. "dashboard", "code", "rocket_launch").
// See backend/src/utils/materialIcons.ts for suggested icons.
const createProjectSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z.string().min(1).max(100).optional(),
  description: z.string().optional(),
  icon: z.string().max(100).optional(),
  businessUnit: z.enum(['codevier', 'solvematiq', 'servematiq']).optional(),
  businessUnitId: z.string().uuid().optional(),
  status: z.enum(['draft', 'provisioning', 'active', 'archived', 'failed']).optional(),
  githubRepo: z.string().optional(),
  githubOwner: z.string().optional(),
  frontendUrl: z.string().optional(),
  backendUrl: z.string().optional(),
  coolifyProjectUuid: z.string().optional(),
  coolifyFrontendUuid: z.string().optional(),
  coolifyBackendUuid: z.string().optional(),
  coolifyDbUuid: z.string().optional(),
})

quintRouter.post('/projects', async (req, res) => {
  try {
    const validation = createProjectSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const data = validation.data
    // Generate slug from name if not provided
    const slug = data.slug || data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

    // Generate display ID
    let projectDisplayId: string | null = null
    if (data.businessUnitId) {
      try {
        projectDisplayId = await generateDisplayId(data.businessUnitId, 'P')
      } catch (e) {
        console.error('Failed to generate display ID for project:', e)
      }
    }

    // CV-T6: Auto-assign icon if not provided
    const projectIcon = data.icon ?? autoIconForProject(data.name) ?? null

    const [created] = await db
      .insert(projects)
      .values({
        name: data.name,
        slug,
        description: data.description ?? null,
        icon: projectIcon,
        businessUnit: data.businessUnit ?? 'codevier',
        businessUnitId: data.businessUnitId ?? null,
        status: data.status ?? 'draft',
        githubRepo: data.githubRepo ?? null,
        githubOwner: data.githubOwner ?? null,
        frontendUrl: data.frontendUrl ?? null,
        backendUrl: data.backendUrl ?? null,
        coolifyProjectUuid: data.coolifyProjectUuid ?? null,
        coolifyFrontendUuid: data.coolifyFrontendUuid ?? null,
        coolifyBackendUuid: data.coolifyBackendUuid ?? null,
        coolifyDbUuid: data.coolifyDbUuid ?? null,
        displayId: projectDisplayId,
      } as any)
      .returning()

    // Emit event for realtime dashboard updates
    eventBus.emit('projects', { action: 'created', project: created })

    // CV-T64: Auto-create linked idea for the project
    try {
      let ideaDisplayId: string | null = null
      if (data.businessUnitId) {
        try {
          ideaDisplayId = await generateDisplayId(data.businessUnitId, 'I')
        } catch (e) {
          console.error('Failed to generate idea display ID:', e)
        }
      }
      await db.insert(ideas).values({
        projectId: created.id,
        title: `Project: ${data.name}`,
        description: data.description ?? null,
        status: 'approved', // Project already exists, so idea is approved
        displayId: ideaDisplayId,
        prdStatus: 'pending',
      } as any)
    } catch (e) {
      console.error('Failed to auto-create idea for project:', e)
      // Don't fail project creation if idea creation fails
    }

    // Log activity
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId: created.id,
        action: 'quint.project.created',
        details: { name: data.name, slug, businessUnit: data.businessUnit },
      } as any)
      .catch(() => {})

    res.status(201).json(created)
  } catch (error) {
    console.error('Error creating project:', error)
    res.status(500).json({ error: 'Failed to create project' })
  }
})

// PATCH /api/quint/projects/:id — Update project
const updateProjectSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  slug: z.string().min(1).max(100).optional(),
  description: z.string().nullable().optional(),
  icon: z.string().max(100).nullable().optional(),
  businessUnit: z.enum(['codevier', 'solvematiq', 'servematiq']).optional(),
  businessUnitId: z.string().uuid().nullable().optional(),
  status: z.enum(['draft', 'provisioning', 'active', 'archived', 'failed']).optional(),
  githubRepo: z.string().nullable().optional(),
  githubOwner: z.string().nullable().optional(),
  frontendUrl: z.string().nullable().optional(),
  backendUrl: z.string().nullable().optional(),
  coolifyProjectUuid: z.string().nullable().optional(),
  coolifyFrontendUuid: z.string().nullable().optional(),
  coolifyBackendUuid: z.string().nullable().optional(),
  coolifyDbUuid: z.string().nullable().optional(),
})

quintRouter.patch('/projects/:id', async (req, res) => {
  try {
    const { id } = req.params
    const validation = updateProjectSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const updateData: any = { ...validation.data, updatedAt: new Date() }

    const [updated] = await db
      .update(projects)
      .set(updateData)
      .where(eq(projects.id, id))
      .returning()

    if (!updated) {
      return res.status(404).json({ error: 'Project not found' })
    }

    // Emit event for realtime dashboard updates
    eventBus.emit('projects', { action: 'updated', project: updated })

    // Log activity
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId: id,
        action: 'quint.project.updated',
        details: { changes: validation.data },
      } as any)
      .catch(() => {})

    res.json(updated)
  } catch (error) {
    console.error('Error updating project:', error)
    res.status(500).json({ error: 'Failed to update project' })
  }
})

// DELETE /api/quint/projects/:id — Delete project
quintRouter.delete('/projects/:id', async (req, res) => {
  try {
    const { id } = req.params

    const [deleted] = await db
      .delete(projects)
      .where(eq(projects.id, id))
      .returning()

    if (!deleted) {
      return res.status(404).json({ error: 'Project not found' })
    }

    // Emit event for realtime dashboard updates
    eventBus.emit('projects', { action: 'deleted', project: deleted })

    // Log activity
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        action: 'quint.project.deleted',
        details: { projectId: id, name: deleted.name },
      } as any)
      .catch(() => {})

    res.json({ success: true, deleted: { id: deleted.id, name: deleted.name } })
  } catch (error) {
    console.error('Error deleting project:', error)
    res.status(500).json({ error: 'Failed to delete project' })
  }
})

// ============================================
// Epics
// ============================================

const createEpicSchema = z.object({
  projectId: z.string().uuid(),
  title: z.string().min(1).max(500),
  description: z.string().optional(),
  icon: z.string().max(100).optional(),
  status: z.enum(['planned', 'in_progress', 'completed', 'cancelled']).optional(),
})

const updateEpicSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  description: z.string().nullable().optional(),
  icon: z.string().max(100).nullable().optional(),
  status: z.enum(['planned', 'in_progress', 'completed', 'cancelled']).optional(),
})

// Apply quintAuth to /epics
quintRouter.use('/epics', quintAuth)

// GET /api/quint/epics — List epics with optional filters
quintRouter.get('/epics', async (req, res) => {
  try {
    const { projectId } = req.query
    const where = projectId ? eq(epics.projectId, projectId as string) : undefined

    const result = await db.query.epics.findMany({
      where,
      with: {
        project: true,
        tasks: true,
      },
      orderBy: (epics, { desc }) => [desc(epics.updatedAt)],
    })

    res.json(result)
  } catch (error) {
    console.error('Error fetching epics:', error)
    res.status(500).json({ error: 'Failed to fetch epics' })
  }
})

// GET /api/quint/epics/:id — Get single epic
quintRouter.get('/epics/:id', async (req, res) => {
  try {
    const { id } = req.params
    const epic = await db.query.epics.findFirst({
      where: eq(epics.id, id),
      with: {
        project: true,
        tasks: { with: { assignee: true } },
      },
    })

    if (!epic) {
      return res.status(404).json({ error: 'Epic not found' })
    }

    res.json(epic)
  } catch (error) {
    console.error('Error fetching epic:', error)
    res.status(500).json({ error: 'Failed to fetch epic' })
  }
})

// POST /api/quint/epics — Create epic
quintRouter.post('/epics', async (req, res) => {
  try {
    const validation = createEpicSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { projectId, title, description, icon, status } = validation.data

    // Verify project exists
    const project = await db.query.projects.findFirst({
      where: eq(projects.id, projectId),
    })
    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    // Generate display ID
    let epicDisplayId: string | null = null
    try {
      const buId = await getBusinessUnitIdFromProject(projectId)
      epicDisplayId = await generateDisplayId(buId, 'E')
    } catch (e) {
      console.error('Failed to generate display ID for epic:', e)
    }

    // CV-T6: Auto-assign icon if not provided
    const epicIcon = icon ?? autoIconForEpic(title) ?? null

    const [created] = await db
      .insert(epics)
      .values({
        projectId,
        title,
        description: description ?? null,
        icon: epicIcon,
        status: status ?? 'planned',
        displayId: epicDisplayId,
      } as any)
      .returning()

    // Log activity
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId,
        action: 'quint.epic.created',
        details: { epicId: created.id, title },
      } as any)
      .catch(() => {})

    // Emit event for realtime dashboard updates
    eventBus.emit('epics', { action: 'created', epic: created })

    // Sync to GitHub milestone
    githubSync.syncEpicCreated(created.id).catch(() => {})

    // Send Discord notification
    const discordMsgId = await discordNotifier.notifyEpicCreated(created, project)
    if (discordMsgId) {
      await db.update(epics).set({ discordMessageId: discordMsgId } as any).where(eq(epics.id, created.id))
    }

    res.status(201).json(created)
  } catch (error) {
    console.error('Error creating epic:', error)
    res.status(500).json({ error: 'Failed to create epic' })
  }
})

// PATCH /api/quint/epics/:id — Update epic
quintRouter.patch('/epics/:id', async (req, res) => {
  try {
    const { id } = req.params
    const validation = updateEpicSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const updateData: any = { ...validation.data, updatedAt: new Date() }

    const [updated] = await db
      .update(epics)
      .set(updateData)
      .where(eq(epics.id, id))
      .returning()

    if (!updated) {
      return res.status(404).json({ error: 'Epic not found' })
    }

    // Emit event for realtime dashboard updates
    eventBus.emit('epics', { action: 'updated', epic: updated })

    // Log activity
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId: updated.projectId,
        action: 'quint.epic.updated',
        details: { epicId: id, changes: validation.data },
      } as any)
      .catch(() => {})

    // Sync to GitHub milestone
    githubSync.syncEpicUpdated(id, validation.data).catch(() => {})

    // Send Discord notification
    const project = await db.query.projects.findFirst({ where: eq(projects.id, updated.projectId) })
    const discordMsgId = await discordNotifier.notifyEpicUpdated(updated, project, validation.data)
    // If this is the first Discord message for this epic, save it
    if (discordMsgId && !updated.discordMessageId) {
      await db.update(epics).set({ discordMessageId: discordMsgId } as any).where(eq(epics.id, id))
    }

    res.json(updated)
  } catch (error) {
    console.error('Error updating epic:', error)
    res.status(500).json({ error: 'Failed to update epic' })
  }
})

// DELETE /api/quint/epics/:id — Delete epic
quintRouter.delete('/epics/:id', async (req, res) => {
  try {
    const { id } = req.params

    const [deleted] = await db
      .delete(epics)
      .where(eq(epics.id, id))
      .returning()

    if (!deleted) {
      return res.status(404).json({ error: 'Epic not found' })
    }

    // Emit event for realtime dashboard updates
    eventBus.emit('epics', { action: 'deleted', epic: deleted })

    // Log activity
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId: deleted.projectId,
        action: 'quint.epic.deleted',
        details: { epicId: id, title: deleted.title },
      } as any)
      .catch(() => {})

    res.json({ success: true, deleted: { id: deleted.id, title: deleted.title } })
  } catch (error) {
    console.error('Error deleting epic:', error)
    res.status(500).json({ error: 'Failed to delete epic' })
  }
})

// DELETE /api/quint/tasks/:id — Delete task
quintRouter.delete('/tasks/:id', async (req, res) => {
  try {
    const { id } = req.params

    const [deleted] = await db
      .delete(tasks)
      .where(eq(tasks.id, id))
      .returning()

    if (!deleted) {
      return res.status(404).json({ error: 'Task not found' })
    }

    // Emit event for realtime dashboard updates
    eventBus.emit('tasks', { action: 'deleted', task: deleted })

    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId: deleted.projectId,
        action: 'quint.task.deleted',
        details: { taskId: id, title: deleted.title },
      } as any)
      .catch(() => {})

    res.json({ success: true, deleted: { id: deleted.id, title: deleted.title } })
  } catch (error) {
    console.error('Error deleting task:', error)
    res.status(500).json({ error: 'Failed to delete task' })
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
  icon: z.string().max(100).optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  assigneeId: z.string().uuid().optional(),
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

const createCommentSchema = z.object({
  content: z.string().min(1),
})

// ============================================
// Ideas API (CV-T45)
// ============================================

const createIdeaSchema = z.object({
  projectId: z.string().uuid(),
  title: z.string().min(1).max(500),
  description: z.string().optional(),
  icon: z.string().max(100).optional(),
  source: z.string().max(50).optional(),
  prd: z.string().optional(),
  prdStatus: z.string().max(50).optional(),
})

const updateIdeaSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  description: z.string().nullable().optional(),
  status: z.enum(['draft', 'discussed', 'approved', 'rejected', 'converted']).optional(),
  icon: z.string().max(100).nullable().optional(),
  prd: z.string().nullable().optional(),
  prdStatus: z.string().max(50).nullable().optional(),
})

// GET /api/quint/ideas — List ideas with filters
quintRouter.get('/ideas', async (req, res) => {
  try {
    const { projectId, status } = req.query

    let whereClause = undefined
    if (projectId) {
      whereClause = eq(ideas.projectId, projectId as string)
    }

    const results = await db.query.ideas.findMany({
      where: whereClause,
      with: { project: true, author: true },
      orderBy: [desc(ideas.createdAt)],
    })

    // Filter by status if provided
    const filtered = status
      ? results.filter((i: any) => i.status === status)
      : results

    res.json(filtered)
  } catch (error) {
    console.error('Error fetching ideas:', error)
    res.status(500).json({ error: 'Failed to fetch ideas' })
  }
})

// GET /api/quint/ideas/:id — Get single idea
quintRouter.get('/ideas/:id', async (req, res) => {
  try {
    const { id } = req.params
    const idea = await db.query.ideas.findFirst({
      where: eq(ideas.id, id),
      with: { project: true, author: true, convertedTask: true, convertedEpic: true },
    })

    if (!idea) {
      return res.status(404).json({ error: 'Idea not found' })
    }

    res.json(idea)
  } catch (error) {
    console.error('Error fetching idea:', error)
    res.status(500).json({ error: 'Failed to fetch idea' })
  }
})

// POST /api/quint/ideas — Create idea
quintRouter.post('/ideas', auditMiddleware('ideas', 'create'), async (req, res) => {
  try {
    const validation = createIdeaSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { projectId, title, description, icon, source, prd, prdStatus } = validation.data

    // Verify project exists
    const project = await db.query.projects.findFirst({
      where: eq(projects.id, projectId),
    })
    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    // Generate display ID (e.g., CV-I1, SM-I2)
    let ideaDisplayId: string | null = null
    try {
      const buId = await getBusinessUnitIdFromProject(projectId)
      ideaDisplayId = await generateDisplayId(buId, 'I')
    } catch (e) {
      console.error('Failed to generate display ID for idea:', e)
    }

    const [newIdea] = await db
      .insert(ideas)
      .values({
        projectId,
        title,
        description: description ?? null,
        icon: icon ?? null,
        source: source ?? null,
        displayId: ideaDisplayId,
        prd: prd ?? null,
        prdStatus: prdStatus ?? null,
      } as any)
      .returning()

    // Log activity
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId,
        action: 'quint.idea.created',
        details: { ideaId: newIdea.id, title },
      } as any)
      .catch(() => {})

    // Emit event for realtime dashboard updates
    eventBus.emit('ideas', { action: 'created', idea: newIdea })

    res.status(201).json(newIdea)
  } catch (error) {
    console.error('Error creating idea:', error)
    res.status(500).json({ error: 'Failed to create idea' })
  }
})

// PATCH /api/quint/ideas/:id — Update idea
quintRouter.patch('/ideas/:id', auditMiddleware('ideas', 'update'), async (req, res) => {
  try {
    const idParam = req.params.id
    const id = Array.isArray(idParam) ? idParam[0] : idParam
    const validation = updateIdeaSchema.safeParse(req.body)

    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    // Fetch existing idea for audit log
    const existing = await db.query.ideas.findFirst({ where: eq(ideas.id, id) })
    if (!existing) {
      return res.status(404).json({ error: 'Idea not found' })
    }
    setAuditOldValue(res, existing)

    const updateData: any = { ...validation.data }
    updateData.updatedAt = new Date()

    const [updated] = await db
      .update(ideas)
      .set(updateData)
      .where(eq(ideas.id, id))
      .returning()

    if (!updated) {
      return res.status(404).json({ error: 'Idea not found' })
    }

    // Log activity
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId: updated.projectId,
        action: 'quint.idea.updated',
        details: { ideaId: id, changes: validation.data },
      } as any)
      .catch(() => {})

    // Emit event for realtime dashboard updates
    eventBus.emit('ideas', { action: 'updated', idea: updated })

    res.json(updated)
  } catch (error) {
    console.error('Error updating idea:', error)
    res.status(500).json({ error: 'Failed to update idea' })
  }
})

// POST /api/quint/ideas/:id/convert — Convert idea to task or epic
quintRouter.post('/ideas/:id/convert', async (req, res) => {
  try {
    const { id } = req.params
    const { type } = req.body // 'task' or 'epic'

    if (!['task', 'epic'].includes(type)) {
      return res.status(400).json({ error: 'Type must be "task" or "epic"' })
    }

    const idea = await db.query.ideas.findFirst({
      where: eq(ideas.id, id),
    })

    if (!idea) {
      return res.status(404).json({ error: 'Idea not found' })
    }

    if (idea.status === 'converted') {
      return res.status(400).json({ error: 'Idea already converted' })
    }

    let convertedId: string | null = null

    if (type === 'task') {
      // Generate task display ID
      let taskDisplayId: string | null = null
      try {
        const buId = await getBusinessUnitIdFromProject(idea.projectId)
        taskDisplayId = await generateDisplayId(buId, 'T')
      } catch (e) {
        console.error('Failed to generate display ID for task:', e)
      }

      const taskIcon = autoIconForTask(idea.title) ?? idea.icon ?? null

      const [newTask] = await db
        .insert(tasks)
        .values({
          projectId: idea.projectId,
          title: idea.title,
          description: idea.description,
          icon: taskIcon,
          displayId: taskDisplayId,
        } as any)
        .returning()

      convertedId = newTask.id

      // Update idea with reference
      await db
        .update(ideas)
        .set({
          status: 'converted',
          convertedToTaskId: newTask.id,
          updatedAt: new Date(),
        } as any)
        .where(eq(ideas.id, id))

      res.json({ type: 'task', task: newTask })
    } else {
      // Generate epic display ID
      let epicDisplayId: string | null = null
      try {
        const buId = await getBusinessUnitIdFromProject(idea.projectId)
        epicDisplayId = await generateDisplayId(buId, 'E')
      } catch (e) {
        console.error('Failed to generate display ID for epic:', e)
      }

      const epicIcon = autoIconForEpic(idea.title) ?? idea.icon ?? null

      const [newEpic] = await db
        .insert(epics)
        .values({
          projectId: idea.projectId,
          title: idea.title,
          description: idea.description,
          icon: epicIcon,
          displayId: epicDisplayId,
        } as any)
        .returning()

      convertedId = newEpic.id

      // Update idea with reference
      await db
        .update(ideas)
        .set({
          status: 'converted',
          convertedToEpicId: newEpic.id,
          updatedAt: new Date(),
        } as any)
        .where(eq(ideas.id, id))

      res.json({ type: 'epic', epic: newEpic })
    }

    // Log activity
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId: idea.projectId,
        action: `quint.idea.converted_to_${type}`,
        details: { ideaId: id, convertedId },
      } as any)
      .catch(() => {})

  } catch (error) {
    console.error('Error converting idea:', error)
    res.status(500).json({ error: 'Failed to convert idea' })
  }
})

// POST /api/quint/ideas/:id/promote — Promote idea to project (CV-T62)
quintRouter.post('/ideas/:id/promote', async (req, res) => {
  try {
    const { id } = req.params
    const idea = await db.query.ideas.findFirst({
      where: eq(ideas.id, id),
      with: { project: true },
    })
    if (!idea) return res.status(404).json({ error: 'Idea not found' })
    if (idea.status !== 'approved') return res.status(400).json({ error: 'Idea must be approved' })
    
    // Create initial epic
    let epicDisplayId: string | null = null
    try {
      const buId = await getBusinessUnitIdFromProject(idea.projectId)
      epicDisplayId = await generateDisplayId(buId, 'E')
    } catch (e) { console.error('Failed to generate epic ID:', e) }

    const [epic] = await db.insert(epics).values({
      projectId: idea.projectId,
      title: `${idea.title.replace('Project: ', '')} - Initial Development`,
      description: `Created from idea promotion`,
      status: 'planned',
      displayId: epicDisplayId,
    } as any).returning()

    // Create starter tasks
    const taskTemplates = [
      'Setup project structure',
      'Implement core features', 
      'Testing & QA',
      'Documentation'
    ]
    const createdTasks = []
    for (const title of taskTemplates) {
      let taskDisplayId: string | null = null
      try {
        const buId = await getBusinessUnitIdFromProject(idea.projectId)
        taskDisplayId = await generateDisplayId(buId, 'T')
      } catch (e) {}
      const [task] = await db.insert(tasks).values({
        projectId: idea.projectId,
        epicId: epic.id,
        title,
        status: 'backlog',
        displayId: taskDisplayId,
      } as any).returning()
      createdTasks.push(task)
    }

    await db.update(ideas).set({ status: 'converted', updatedAt: new Date() } as any).where(eq(ideas.id, id))
    res.json({ epic, tasks: createdTasks })
  } catch (error) {
    console.error('Error promoting idea:', error)
    res.status(500).json({ error: 'Failed to promote idea' })
  }
})

// POST /api/quint/ideas/:id/summary — Add discussion summary (CV-T61)
quintRouter.post('/ideas/:id/summary', async (req, res) => {
  try {
    const { id } = req.params
    const { summary, source } = req.body
    if (!summary) return res.status(400).json({ error: 'Summary required' })

    const idea = await db.query.ideas.findFirst({ where: eq(ideas.id, id) })
    if (!idea) return res.status(404).json({ error: 'Idea not found' })

    // Append to description as discussion log
    const timestamp = new Date().toISOString()
    const entry = `\n\n---\n**[${timestamp}] ${source || 'manual'}:**\n${summary}`
    const newDesc = (idea.description || '') + entry

    await db.update(ideas).set({ description: newDesc, updatedAt: new Date() } as any).where(eq(ideas.id, id))
    res.json({ success: true, timestamp })
  } catch (error) {
    console.error('Error adding summary:', error)
    res.status(500).json({ error: 'Failed to add summary' })
  }
})

// POST /api/quint/ideas/:id/generate-prd — Generate PRD (CV-T65, CV-T66)
quintRouter.post('/ideas/:id/generate-prd', async (req, res) => {
  try {
    const { id } = req.params
    const { type = 'default' } = req.body

    const idea = await db.query.ideas.findFirst({ where: eq(ideas.id, id) })
    if (!idea) return res.status(404).json({ error: 'Idea not found' })

    const templates: Record<string, string> = {
      saas: '## Users\n_Personas_\n\n## Features\n1. _Feature_\n\n## Pricing\n_Model_',
      landing: '## Audience\n_Target_\n\n## Sections\n- Hero\n- Features\n- CTA\n\n## SEO\n_Keywords_',
      internal: '## Users\n_Internal team_\n\n## Current Process\n_Today_\n\n## Features\n1. _Feature_',
      api: '## Endpoints\n| Method | Path |\n|--------|------|\n\n## Auth\n_Method_\n\n## Rate Limits\n_TBD_',
      default: '## Requirements\n_TBD_\n\n## Success Criteria\n_TBD_',
    }

    const prd = `# PRD: ${idea.title.replace('Project: ', '')}\n\n## Problem\n${idea.description || '_TBD_'}\n\n${templates[type] || templates.default}\n\n---\n_Generated ${new Date().toISOString()}_`

    await db.update(ideas).set({ prd, prdStatus: 'draft', updatedAt: new Date() } as any).where(eq(ideas.id, id))
    res.json({ success: true, prd, type })
  } catch (error) {
    console.error('Error generating PRD:', error)
    res.status(500).json({ error: 'Failed to generate PRD' })
  }
})

// POST /api/quint/ideas/:id/archive — Archive idea (CV-T68)
quintRouter.post('/ideas/:id/archive', async (req, res) => {
  try {
    const { id } = req.params
    const { reason } = req.body
    const [updated] = await db.update(ideas).set({
      status: 'rejected',
      updatedAt: new Date(),
    } as any).where(eq(ideas.id, id)).returning()
    if (!updated) return res.status(404).json({ error: 'Idea not found' })
    res.json({ success: true, idea: updated })
  } catch (error) {
    console.error('Error archiving:', error)
    res.status(500).json({ error: 'Failed to archive' })
  }
})

// POST /api/quint/ideas/:id/unarchive — Unarchive idea (CV-T68)
quintRouter.post('/ideas/:id/unarchive', async (req, res) => {
  try {
    const { id } = req.params
    const [updated] = await db.update(ideas).set({
      status: 'draft',
      updatedAt: new Date(),
    } as any).where(eq(ideas.id, id)).returning()
    if (!updated) return res.status(404).json({ error: 'Idea not found' })
    res.json({ success: true, idea: updated })
  } catch (error) {
    console.error('Error unarchiving:', error)
    res.status(500).json({ error: 'Failed to unarchive' })
  }
})

// POST /api/quint/ideas/:id/merge — Merge ideas (CV-T69)
quintRouter.post('/ideas/:id/merge', async (req, res) => {
  try {
    const { id } = req.params
    const { mergeIntoId } = req.body
    if (!mergeIntoId) return res.status(400).json({ error: 'mergeIntoId required' })
    if (id === mergeIntoId) return res.status(400).json({ error: 'Cannot merge into itself' })

    const source = await db.query.ideas.findFirst({ where: eq(ideas.id, id) })
    const target = await db.query.ideas.findFirst({ where: eq(ideas.id, mergeIntoId) })
    if (!source || !target) return res.status(404).json({ error: 'Idea not found' })

    // Merge descriptions
    const merged = `${target.description || ''}\n\n---\n**Merged from ${source.displayId || id}:**\n${source.description || ''}`
    await db.update(ideas).set({ description: merged.trim(), updatedAt: new Date() } as any).where(eq(ideas.id, mergeIntoId))
    
    // Archive source
    await db.update(ideas).set({ status: 'rejected', updatedAt: new Date() } as any).where(eq(ideas.id, id))
    
    res.json({ success: true, mergedInto: target.displayId || mergeIntoId })
  } catch (error) {
    console.error('Error merging:', error)
    res.status(500).json({ error: 'Failed to merge' })
  }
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

    // Filter by status in-memory if provided; exclude archived by default
    const filtered = status
      ? result.filter((t) => t.status === status)
      : result.filter((t) => t.status !== 'archived')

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

    const { projectId, epicId, title, description, icon, priority, assigneeId, isCodeTask } =
      validation.data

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
    let taskDisplayId: string | null = null
    try {
      const buId = await getBusinessUnitIdFromProject(projectId)
      taskDisplayId = await generateDisplayId(buId, 'T')
    } catch (e) {
      console.error('Failed to generate display ID for task:', e)
    }

    // CV-T6: Auto-assign icon if not provided
    const taskIcon = icon ?? autoIconForTask(title, priority) ?? null

    const [newTask] = await db
      .insert(tasks)
      .values({
        projectId,
        epicId: epicId ?? null,
        assigneeId: assigneeId ?? null,
        title,
        description: description ?? null,
        icon: taskIcon,
        priority: priority ?? 'medium',
        isCodeTask: isCodeTask ?? true,
        displayId: taskDisplayId,
      } as any)
      .returning()

    // Return 201 immediately — side effects below must not fail the response
    res.status(201).json(newTask)

    // --- Non-blocking side effects (failures logged, not returned to caller) ---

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

    // Emit event for realtime dashboard updates
    eventBus.emit('tasks', { action: 'created', task: newTask })

    // Sync to GitHub issue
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

    // Check if new task is assigned to Quint → trigger auto-coding
    // Pass status to skip trigger if task is created already in_progress
    checkAndTriggerCodingForNewTask(newTask.id, newTask.assigneeId, newTask.isCodeTask ?? true, newTask.status)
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

    // Fetch previous assignee BEFORE update (needed for coding trigger)
    let previousAssigneeId: string | null = null
    if (validation.data.assigneeId !== undefined) {
      const existing = await db.query.tasks.findFirst({ where: eq(tasks.id, id) })
      previousAssigneeId = existing?.assigneeId ?? null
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

    // Emit event for realtime dashboard updates
    eventBus.emit('tasks', { action: 'updated', task: updated })

    // Sync to GitHub issue
    githubSync.syncTaskUpdated(id, validation.data).catch(() => {})

    // Send Discord notification
    const project = await db.query.projects.findFirst({ where: eq(projects.id, updated.projectId) })
    const discordMsgId = await discordNotifier.notifyTaskUpdated(updated, project, validation.data)
    // If this is the first Discord message for this task, save it
    if (discordMsgId && !updated.discordMessageId) {
      await db.update(tasks).set({ discordMessageId: discordMsgId } as any).where(eq(tasks.id, id))
    }

    // Check if task was assigned to Quint → trigger auto-coding
    // Pass current status to skip trigger if task is already in_progress
    checkAndTriggerCoding(id, validation.data, previousAssigneeId, updated.status)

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

    // Emit to live dashboard
    eventBus.emit('activity', { activity: entry })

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

// ============================================
// Notifications (Quint API key auth)
// ============================================
quintRouter.use('/notifications', quintAuth)

// GET /api/quint/notifications — List notifications for the authenticated user
quintRouter.get('/notifications', async (req, res) => {
  try {
    const userId = req.user!.id
    const limit = Math.min(Number(req.query.limit) || 50, 100)
    const unreadOnly = req.query.unread === 'true'

    const where = unreadOnly
      ? and(eq(notifications.userId, userId), eq(notifications.read, false))
      : eq(notifications.userId, userId)

    const result = await db.query.notifications.findMany({
      where,
      orderBy: [desc(notifications.createdAt)],
      limit,
    })

    res.json(result)
  } catch (error) {
    console.error('Error fetching notifications:', error)
    res.status(500).json({ error: 'Failed to fetch notifications' })
  }
})

// GET /api/quint/notifications/unread-count — Get unread notification count
quintRouter.get('/notifications/unread-count', async (req, res) => {
  try {
    const userId = req.user!.id

    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), eq(notifications.read, false)))

    res.json({ count: result[0]?.count ?? 0 })
  } catch (error) {
    console.error('Error fetching unread count:', error)
    res.status(500).json({ error: 'Failed to fetch unread count' })
  }
})

// PATCH /api/quint/notifications/:id/read — Mark a notification as read
quintRouter.patch('/notifications/:id/read', async (req, res) => {
  try {
    const { id } = req.params
    const userId = req.user!.id

    const [updated] = await db
      .update(notifications)
      .set({ read: true } as any)
      .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
      .returning()

    if (!updated) {
      return res.status(404).json({ error: 'Notification not found' })
    }

    res.json(updated)
  } catch (error) {
    console.error('Error marking notification read:', error)
    res.status(500).json({ error: 'Failed to mark notification as read' })
  }
})

// PATCH /api/quint/notifications/read-all — Mark all notifications as read
quintRouter.patch('/notifications/read-all', async (req, res) => {
  try {
    const userId = req.user!.id

    await db
      .update(notifications)
      .set({ read: true } as any)
      .where(and(eq(notifications.userId, userId), eq(notifications.read, false)))

    res.json({ success: true })
  } catch (error) {
    console.error('Error marking all notifications read:', error)
    res.status(500).json({ error: 'Failed to mark all notifications as read' })
  }
})

// ============================================
// Bug Reports (Quint API key auth)
// ============================================
quintRouter.use('/reports', quintAuth)

// GET /api/quint/reports — List bug reports with optional filters
quintRouter.get('/reports', async (req, res) => {
  try {
    const { projectId, status, type } = req.query

    let whereClause = undefined
    if (projectId) {
      whereClause = eq(bugReports.projectId, projectId as string)
    }

    const result = await db.query.bugReports.findMany({
      where: whereClause,
      with: {
        project: true,
        task: true,
      },
      orderBy: (bugReports, { desc }) => [desc(bugReports.createdAt)],
    })

    // Filter by status/type in-memory if provided
    let filtered = result
    if (status) {
      filtered = filtered.filter((r) => r.status === status)
    }
    if (type) {
      filtered = filtered.filter((r) => r.type === type)
    }

    res.json(
      filtered.map((r) => ({
        id: r.id,
        type: r.type,
        reportNumber: r.reportNumber,
        displayId: r.displayId,
        description: r.description,
        stepsToReproduce: r.stepsToReproduce,
        status: r.status,
        reporterDiscordName: r.reporterDiscordName,
        reporterEmail: r.reporterEmail,
        project: r.project
          ? { id: r.project.id, name: r.project.name, slug: r.project.slug }
          : null,
        task: r.task
          ? { id: r.task.id, title: r.task.title, status: r.task.status }
          : null,
        attachments: r.attachments,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      }))
    )
  } catch (error) {
    console.error('Error fetching reports:', error)
    res.status(500).json({ error: 'Failed to fetch reports' })
  }
})

// GET /api/quint/reports/:id — Get single report
quintRouter.get('/reports/:id', async (req, res) => {
  try {
    const { id } = req.params
    const report = await db.query.bugReports.findFirst({
      where: eq(bugReports.id, id),
      with: {
        project: true,
        task: true,
      },
    })

    if (!report) {
      return res.status(404).json({ error: 'Report not found' })
    }

    res.json({
      id: report.id,
      type: report.type,
      reportNumber: report.reportNumber,
      displayId: report.displayId,
      description: report.description,
      stepsToReproduce: report.stepsToReproduce,
      status: report.status,
      reporterDiscordName: report.reporterDiscordName,
      reporterEmail: report.reporterEmail,
      supportCode: report.supportCode,
      project: report.project
        ? { id: report.project.id, name: report.project.name, slug: report.project.slug }
        : null,
      task: report.task
        ? { id: report.task.id, title: report.task.title, status: report.task.status }
        : null,
      attachments: report.attachments,
      approvedBy: report.approvedBy,
      createdAt: report.createdAt,
      updatedAt: report.updatedAt,
    })
  } catch (error) {
    console.error('Error fetching report:', error)
    res.status(500).json({ error: 'Failed to fetch report' })
  }
})

// ============================================
// Task Assignments (Quint → QuintCoder remote control)
// ============================================
quintRouter.use('/task-assignments', quintAuth)

const createTaskAssignmentSchema = z.object({
  targetUserId: z.string().uuid(),
  action: z.string().min(1).max(50),
  payload: z.record(z.unknown()).default({}),
  message: z.string().optional(),
  sourcePlatform: z.string().max(50).optional(),
})

const updateTaskAssignmentSchema = z.object({
  status: z.enum(['accepted', 'rejected', 'completed']),
})

// POST /api/quint/task-assignments — Create a task assignment (Quint sends this)
quintRouter.post('/task-assignments', async (req, res) => {
  try {
    const validation = createTaskAssignmentSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { targetUserId, action, payload, message, sourcePlatform } = validation.data

    // Verify target user exists
    const targetUser = await db.query.users.findFirst({
      where: eq(users.id, targetUserId),
    })
    if (!targetUser) {
      return res.status(404).json({ error: 'Target user not found' })
    }

    const [created] = await db
      .insert(taskAssignments)
      .values({
        targetUserId,
        sourceUserId: req.user?.id ?? null,
        sourcePlatform: sourcePlatform ?? null,
        action,
        payload,
        message: message ?? null,
        status: 'pending',
      } as any)
      .returning()

    // Emit to live dashboard
    eventBus.emit('sessions', { assignment: { ...created, targetUserName: targetUser.name } })

    // Log activity
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        action: 'quint.task_assignment.created',
        details: {
          assignmentId: created.id,
          targetUserId,
          targetUserName: targetUser.name,
          assignmentAction: action,
          message,
        },
      } as any)
      .catch(() => {})

    res.status(201).json({
      id: created.id,
      targetUserId: created.targetUserId,
      sourceUserId: created.sourceUserId,
      sourcePlatform: created.sourcePlatform,
      action: created.action,
      payload: created.payload,
      message: created.message,
      status: created.status,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    })
  } catch (error) {
    console.error('Error creating task assignment:', error)
    res.status(500).json({ error: 'Failed to create task assignment' })
  }
})

// GET /api/quint/task-assignments/pending — Get pending assignments for current user
quintRouter.get('/task-assignments/pending', async (req, res) => {
  try {
    const userId = req.user!.id

    const pending = await db
      .select()
      .from(taskAssignments)
      .where(
        and(
          eq(taskAssignments.targetUserId, userId),
          eq(taskAssignments.status, 'pending')
        )
      )
      .orderBy(desc(taskAssignments.createdAt))

    res.json(
      pending.map((a) => ({
        id: a.id,
        targetUserId: a.targetUserId,
        sourceUserId: a.sourceUserId,
        sourcePlatform: a.sourcePlatform,
        action: a.action,
        payload: a.payload,
        message: a.message,
        status: a.status,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
      }))
    )
  } catch (error) {
    console.error('Error fetching pending assignments:', error)
    res.status(500).json({ error: 'Failed to fetch pending assignments' })
  }
})

// PATCH /api/quint/task-assignments/:id — Update assignment status
quintRouter.patch('/task-assignments/:id', async (req, res) => {
  try {
    const { id } = req.params
    const validation = updateTaskAssignmentSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { status } = validation.data
    const userId = req.user!.id

    // Only the target user can update the assignment
    const [updated] = await db
      .update(taskAssignments)
      .set({ status, updatedAt: new Date() } as any)
      .where(
        and(
          eq(taskAssignments.id, id),
          eq(taskAssignments.targetUserId, userId)
        )
      )
      .returning()

    if (!updated) {
      return res.status(404).json({ error: 'Assignment not found or not yours' })
    }

    // Emit to live dashboard
    eventBus.emit('sessions', { assignment: updated })

    // Log activity
    db.insert(activityLog)
      .values({
        userId,
        action: `quint.task_assignment.${status}`,
        details: {
          assignmentId: id,
          assignmentAction: updated.action,
        },
      } as any)
      .catch(() => {})

    res.json({
      id: updated.id,
      targetUserId: updated.targetUserId,
      sourceUserId: updated.sourceUserId,
      sourcePlatform: updated.sourcePlatform,
      action: updated.action,
      payload: updated.payload,
      message: updated.message,
      status: updated.status,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    })
  } catch (error) {
    console.error('Error updating task assignment:', error)
    res.status(500).json({ error: 'Failed to update task assignment' })
  }
})

// ============================================
// PR Reviews (Quint API)
// ============================================

// GET /api/quint/reviews — List PR reviews
quintRouter.get('/reviews', async (req, res) => {
  try {
    const { projectId, repoFullName, limit } = req.query
    const maxResults = Math.min(Number(limit) || 20, 50)

    let whereClause = undefined
    if (projectId) {
      whereClause = eq(prReviews.projectId, projectId as string)
    } else if (repoFullName) {
      whereClause = eq(prReviews.repoFullName, repoFullName as string)
    }

    const results = await db.query.prReviews.findMany({
      where: whereClause,
      orderBy: (prReviews, { desc }) => [desc(prReviews.createdAt)],
      limit: maxResults,
      with: { project: true },
    })

    res.json(results.map(r => ({
      id: r.id,
      prNumber: r.prNumber,
      prTitle: r.prTitle,
      prAuthor: r.prAuthor,
      prUrl: r.prUrl,
      repoFullName: r.repoFullName,
      rating: r.rating,
      reviewText: r.reviewText,
      createdAt: r.createdAt,
      project: (r as any).project
        ? { id: (r as any).project.id, name: (r as any).project.name }
        : null,
    })))
  } catch (error) {
    console.error('Error fetching reviews:', error)
    res.status(500).json({ error: 'Failed to fetch reviews' })
  }
})

// POST /api/quint/reviews/trigger — Trigger a PR review by repo + PR number
quintRouter.post('/reviews/trigger', async (req, res) => {
  try {
    const schema = z.object({
      owner: z.string(),
      repo: z.string(),
      prNumber: z.number().int().positive(),
    })
    const validation = schema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { owner, repo, prNumber } = validation.data

    // Get GitHub token
    let token = await settings.get('GITHUB_ORG_TOKEN')
    if (!token) token = process.env.GITHUB_TOKEN || process.env.GITHUB_ORG_TOKEN || ''
    if (!token) {
      return res.status(500).json({ error: 'No GitHub token configured' })
    }

    // Fetch PR details from GitHub
    const prRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls/${prNumber}`, {
      headers: {
        Authorization: `token ${token}`,
        Accept: 'application/vnd.github+json',
      },
      signal: AbortSignal.timeout(10000),
    })

    if (!prRes.ok) {
      const errText = await prRes.text()
      return res.status(prRes.status).json({ error: `GitHub API: ${errText}` })
    }

    const prData: any = await prRes.json()

    // Build synthetic webhook payload
    const payload = {
      action: 'opened',
      number: prNumber,
      pull_request: {
        number: prNumber,
        title: prData.title,
        body: prData.body || null,
        draft: prData.draft,
        user: { login: prData.user.login },
        html_url: prData.html_url,
        head: { sha: prData.head.sha },
        labels: prData.labels || [],
      },
      repository: {
        name: repo,
        full_name: `${owner}/${repo}`,
        owner: { login: owner },
      },
    }

    // Fire and forget
    handlePRForReview(payload).catch((err) => {
      console.error(`[QuintAPI] PR review trigger failed for ${owner}/${repo}#${prNumber}:`, err.message)
    })

    res.json({ success: true, message: `PR review triggered for ${owner}/${repo}#${prNumber}` })
  } catch (error) {
    console.error('Error triggering PR review:', error)
    res.status(500).json({ error: 'Failed to trigger PR review' })
  }
})

// ============================================
// Task Retry (re-trigger coding for stuck tasks)
// ============================================

// POST /api/quint/tasks/:id/retry — Retry a Quint task (re-trigger coding)
quintRouter.post('/tasks/:id/retry', quintAuth, async (req, res) => {
  try {
    const id = req.params.id as string

    // Fetch the task
    const task = await db.query.tasks.findFirst({
      where: eq(tasks.id, id),
      with: { project: true },
    })

    if (!task) {
      return res.status(404).json({ error: 'Task not found' })
    }

    // Verify assignee is Quint
    if (!isQuintUser(task.assigneeId)) {
      return res.status(400).json({ error: 'Task is not assigned to Quint' })
    }

    // Reset assigneeId to null, then back to Quint to trigger coding
    const quintId = getQuintUserId()

    await db
      .update(tasks)
      .set({ assigneeId: null, updatedAt: new Date() } as any)
      .where(eq(tasks.id, id))

    await db
      .update(tasks)
      .set({ assigneeId: quintId, updatedAt: new Date() } as any)
      .where(eq(tasks.id, id))

    // Trigger coding directly
    triggerQuintCoding(id).catch((err: any) => {
      console.error(`[QuintRetry] Failed to trigger coding for task ${id}:`, err)
    })

    // Log activity
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId: task.projectId,
        action: 'quint.task.retried',
        details: { taskId: id, title: task.title },
      } as any)
      .catch(() => {})

    // Emit event
    eventBus.emit('tasks', { action: 'retried', taskId: id })

    res.json({ success: true, message: `Coding retry triggered for task ${id}` })
  } catch (error) {
    console.error('Error retrying task:', error)
    res.status(500).json({ error: 'Failed to retry task' })
  }
})

// ============================================
// Ask Quint Proxy
// ============================================

const askQuintSchema = z.object({
  message: z.string().min(1).max(10000),
})

// POST /api/quint/ask — Proxy requests to Quint gateway
quintRouter.post('/ask', quintAuth, async (req, res) => {
  try {
    const validation = askQuintSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { message } = validation.data
    
    const QUINT_GATEWAY_URL = await settings.get('QUINT_GATEWAY_URL') || 'http://localhost:41937'
    const QUINT_GATEWAY_TOKEN = await settings.get('QUINT_GATEWAY_TOKEN')

    if (!QUINT_GATEWAY_TOKEN) {
      return res.status(500).json({ error: 'Quint gateway not configured' })
    }

    const response = await fetch(`${QUINT_GATEWAY_URL}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${QUINT_GATEWAY_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'clawdbot',
        messages: [{ role: 'user', content: message }],
      }),
    })

    if (!response.ok) {
      const text = await response.text()
      return res.status(response.status).json({ error: text })
    }

    const data: any = await response.json()
    const content = data.choices?.[0]?.message?.content || 'No response'
    
    res.json({ response: content })
  } catch (error: any) {
    res.status(500).json({ error: `Gateway error: ${error.message}` })
  }
})
