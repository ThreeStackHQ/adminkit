import { Router } from 'express'
import { db, projects, tasks, epics, activityLog } from '../db/index.js'
import { sql } from 'drizzle-orm'

export const statsRouter = Router()

// GET /api/stats - Dashboard statistics
statsRouter.get('/', async (req, res) => {
  try {
    const allProjects = await db.query.projects.findMany()
    const allTasks = await db.query.tasks.findMany()
    const allEpics = await db.query.epics.findMany()

    const activeProjects = allProjects.filter((p) => p.status === 'active').length
    const provisioningProjects = allProjects.filter((p) => p.status === 'provisioning').length
    const openTasks = allTasks.filter((t) => !['done', 'cancelled'].includes(t.status as string)).length
    const criticalTasks = allTasks.filter((t) => t.priority === 'critical' && t.status !== 'done').length
    const inProgressEpics = allEpics.filter((e) => e.status === 'in_progress').length
    const completedTasks = allTasks.filter((t) => t.status === 'done').length

    res.json({
      activeProjects,
      provisioningProjects,
      totalProjects: allProjects.length,
      openTasks,
      criticalTasks,
      completedTasks,
      totalTasks: allTasks.length,
      inProgressEpics,
      totalEpics: allEpics.length,
    })
  } catch (error) {
    console.error('Error fetching stats:', error)
    res.status(500).json({ error: 'Failed to fetch stats' })
  }
})
