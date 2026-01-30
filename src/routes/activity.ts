import { Router } from 'express'
import { db, activityLog } from '../db/index.js'
import { eq, desc } from 'drizzle-orm'
import { eventBus } from '../services/eventBus.js'

export const activityRouter = Router()

// GET /api/activity - List recent activity
activityRouter.get('/', async (req, res) => {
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
        user: e.user ? { id: e.user.id, name: e.user.name, email: e.user.email } : null,
        project: e.project ? { id: e.project.id, name: e.project.name, slug: e.project.slug } : null,
      }))
    )
  } catch (error) {
    console.error('Error fetching activity:', error)
    res.status(500).json({ error: 'Failed to fetch activity' })
  }
})
