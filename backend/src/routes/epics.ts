import { Router } from 'express'
import { db, epics, projects } from '../db/index.js'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import * as githubSync from '../services/githubSync.js'
import * as discordNotifier from '../services/discordNotifier.js'
import { generateDisplayId, getBusinessUnitIdFromProject } from '../utils/displayId.js'
import { auditMiddleware, setAuditOldValue } from '../middleware/audit.js'

export const epicsRouter = Router()

// Validation schemas
const createEpicSchema = z.object({
  projectId: z.string().uuid(),
  title: z.string().min(1).max(500),
  description: z.string().optional(),
})

const updateEpicSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  description: z.string().optional(),
  status: z.enum(['planned', 'in_progress', 'completed', 'cancelled']).optional(),
})

// GET /api/epics - List all epics (optionally filtered by project)
epicsRouter.get('/', async (req, res) => {
  try {
    const { projectId } = req.query

    const result = await db.query.epics.findMany({
      where: projectId ? eq(epics.projectId, projectId as string) : undefined,
      with: {
        project: true,
        tasks: true,
      },
      orderBy: (epics, { desc }) => [desc(epics.createdAt)],
    })

    res.json(result)
  } catch (error) {
    console.error('Error fetching epics:', error)
    res.status(500).json({ error: 'Failed to fetch epics' })
  }
})

// GET /api/epics/:id - Get single epic
epicsRouter.get('/:id', async (req, res) => {
  try {
    const { id } = req.params

    const epic = await db.query.epics.findFirst({
      where: eq(epics.id, id),
      with: {
        project: true,
        tasks: true,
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

// POST /api/epics - Create new epic
epicsRouter.post('/', auditMiddleware('epics', 'create'), async (req, res) => {
  try {
    const validation = createEpicSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { projectId, title, description } = validation.data

    // Verify project exists — load with business unit for Discord routing
    const project = await db.query.projects.findFirst({
      where: eq(projects.id, projectId),
      with: { businessUnit: true },
    })

    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    // Generate display ID
    let displayId: string | null = null
    try {
      const buId = await getBusinessUnitIdFromProject(projectId)
      displayId = await generateDisplayId(buId, 'E')
    } catch (e) {
      console.error('Failed to generate display ID for epic:', e)
    }

    const [newEpic] = await db
      .insert(epics)
      .values({
        projectId,
        title,
        description: description ?? null,
        displayId,
      } as any)
      .returning()

    // Sync to GitHub (async, non-blocking)
    githubSync.syncEpicCreated(newEpic.id).catch(() => {})

    // Send Discord notification
    const discordMsgId = await discordNotifier.notifyEpicCreated(newEpic, project)
    if (discordMsgId) {
      await db.update(epics).set({ discordMessageId: discordMsgId } as any).where(eq(epics.id, newEpic.id))
    }

    res.status(201).json(newEpic)
  } catch (error) {
    console.error('Error creating epic:', error)
    res.status(500).json({ error: 'Failed to create epic' })
  }
})

// PATCH /api/epics/:id - Update epic
epicsRouter.patch('/:id', auditMiddleware('epics', 'update'), async (req, res) => {
  try {
    const idParam = req.params.id
    const id = Array.isArray(idParam) ? idParam[0] : idParam
    const validation = updateEpicSchema.safeParse(req.body)

    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    // Fetch existing epic for audit log
    const existing = await db.query.epics.findFirst({ where: eq(epics.id, id) })
    if (!existing) {
      return res.status(404).json({ error: 'Epic not found' })
    }
    setAuditOldValue(res, existing)

    const updateData: any = { ...validation.data }
    updateData.updatedAt = new Date()

    const [updated] = await db
      .update(epics)
      .set(updateData)
      .where(eq(epics.id, id))
      .returning()

    if (!updated) {
      return res.status(404).json({ error: 'Epic not found' })
    }

    // Sync to GitHub (async, non-blocking)
    githubSync.syncEpicUpdated(id, validation.data).catch(() => {})

    // Send Discord notification
    const project = await db.query.projects.findFirst({ where: eq(projects.id, updated.projectId), with: { businessUnit: true } })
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

// DELETE /api/epics/:id - Delete epic
epicsRouter.delete('/:id', auditMiddleware('epics', 'delete'), async (req, res) => {
  try {
    const idParam = req.params.id
    const id = Array.isArray(idParam) ? idParam[0] : idParam

    // Fetch existing epic for audit log
    const existing = await db.query.epics.findFirst({ where: eq(epics.id, id) })
    if (existing) {
      setAuditOldValue(res, existing)
    }

    const [deleted] = await db
      .delete(epics)
      .where(eq(epics.id, id))
      .returning()

    if (!deleted) {
      return res.status(404).json({ error: 'Epic not found' })
    }

    res.json({ success: true, deleted })
  } catch (error) {
    console.error('Error deleting epic:', error)
    res.status(500).json({ error: 'Failed to delete epic' })
  }
})
