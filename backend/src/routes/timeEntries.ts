import { Router } from 'express'
import { z } from 'zod'
import { eq, and, sum, sql, desc } from 'drizzle-orm'
import { db, timeEntries, tasks, users } from '../db/index.js'

export const timeEntriesRouter = Router()

// ============================================
// Validation schemas
// ============================================

const createTimeEntrySchema = z.object({
  startedAt: z.string().datetime(),
  endedAt: z.string().datetime().nullable().optional(),
  duration: z.number().int().min(1),
  description: z.string().optional(),
  source: z.enum(['manual', 'timer', 'quint', 'quintcoder']).optional(),
})

const updateTimeEntrySchema = z.object({
  startedAt: z.string().datetime().optional(),
  endedAt: z.string().datetime().nullable().optional(),
  duration: z.number().int().min(1).optional(),
  description: z.string().nullable().optional(),
})

// ============================================
// Task-scoped routes (mounted at /api/tasks/:id/time-entries)
// ============================================

// GET /api/tasks/:id/time-entries — List time entries for a task
timeEntriesRouter.get('/tasks/:id/time-entries', async (req, res) => {
  try {
    const { id } = req.params

    // Verify task exists
    const task = await db.query.tasks.findFirst({
      where: eq(tasks.id, id),
    })

    if (!task) {
      return res.status(404).json({ error: 'Task not found' })
    }

    const entries = await db.query.timeEntries.findMany({
      where: eq(timeEntries.taskId, id),
      with: {
        user: true,
      },
      orderBy: [desc(timeEntries.startedAt)],
    })

    // Calculate total duration
    const totalResult = await db
      .select({ total: sum(timeEntries.duration) })
      .from(timeEntries)
      .where(eq(timeEntries.taskId, id))

    const totalMinutes = Number(totalResult[0]?.total) || 0

    res.json({
      entries: entries.map((e) => ({
        id: e.id,
        taskId: e.taskId,
        userId: e.userId,
        user: e.user
          ? { id: e.user.id, name: e.user.name, email: e.user.email }
          : null,
        startedAt: e.startedAt,
        endedAt: e.endedAt,
        duration: e.duration,
        description: e.description,
        source: e.source,
        createdAt: e.createdAt,
        updatedAt: e.updatedAt,
      })),
      totalMinutes,
    })
  } catch (error) {
    console.error('Error fetching time entries:', error)
    res.status(500).json({ error: 'Failed to fetch time entries' })
  }
})

// POST /api/tasks/:id/time-entries — Create a time entry
timeEntriesRouter.post('/tasks/:id/time-entries', async (req, res) => {
  try {
    const { id } = req.params
    const validation = createTimeEntrySchema.safeParse(req.body)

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

    const { startedAt, endedAt, duration, description, source } = validation.data

    const [created] = await db
      .insert(timeEntries)
      .values({
        taskId: id,
        userId: req.user?.id ?? null,
        startedAt: new Date(startedAt),
        endedAt: endedAt ? new Date(endedAt) : null,
        duration,
        description: description ?? null,
        source: source ?? 'manual',
      } as any)
      .returning()

    // Fetch with user relation
    const full = await db.query.timeEntries.findFirst({
      where: eq(timeEntries.id, created.id),
      with: { user: true },
    })

    res.status(201).json(full)
  } catch (error) {
    console.error('Error creating time entry:', error)
    res.status(500).json({ error: 'Failed to create time entry' })
  }
})

// ============================================
// Direct time entry routes (mounted at /api/time-entries/:id)
// ============================================

// PATCH /api/time-entries/:id — Update a time entry
timeEntriesRouter.patch('/time-entries/:id', async (req, res) => {
  try {
    const { id } = req.params
    const validation = updateTimeEntrySchema.safeParse(req.body)

    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const updateData: any = { updatedAt: new Date() }
    const { startedAt, endedAt, duration, description } = validation.data

    if (startedAt !== undefined) updateData.startedAt = new Date(startedAt)
    if (endedAt !== undefined) updateData.endedAt = endedAt ? new Date(endedAt) : null
    if (duration !== undefined) updateData.duration = duration
    if (description !== undefined) updateData.description = description

    const [updated] = await db
      .update(timeEntries)
      .set(updateData)
      .where(eq(timeEntries.id, id))
      .returning()

    if (!updated) {
      return res.status(404).json({ error: 'Time entry not found' })
    }

    // Fetch with user relation
    const full = await db.query.timeEntries.findFirst({
      where: eq(timeEntries.id, updated.id),
      with: { user: true },
    })

    res.json(full)
  } catch (error) {
    console.error('Error updating time entry:', error)
    res.status(500).json({ error: 'Failed to update time entry' })
  }
})

// DELETE /api/time-entries/:id — Delete a time entry
timeEntriesRouter.delete('/time-entries/:id', async (req, res) => {
  try {
    const { id } = req.params

    const [deleted] = await db
      .delete(timeEntries)
      .where(eq(timeEntries.id, id))
      .returning()

    if (!deleted) {
      return res.status(404).json({ error: 'Time entry not found' })
    }

    res.json({ success: true, deleted })
  } catch (error) {
    console.error('Error deleting time entry:', error)
    res.status(500).json({ error: 'Failed to delete time entry' })
  }
})
