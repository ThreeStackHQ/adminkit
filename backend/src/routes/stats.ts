import { Router } from 'express'
import { db, projects, tasks, epics, activityLog, taskAssignments, bugReports } from '../db/index.js'
import { sql, eq } from 'drizzle-orm'
import pool from '../db/pool.js'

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

// GET /api/stats/live - Extended stats for the live dashboard
statsRouter.get('/live', async (req, res) => {
  try {
    const allProjects = await db.query.projects.findMany()
    const allTasks = await db.query.tasks.findMany({
      with: { project: true, assignee: true },
    })
    const allEpics = await db.query.epics.findMany()

    const activeProjects = allProjects.filter((p) => p.status === 'active').length
    const openTasks = allTasks.filter((t) => !['done', 'cancelled'].includes(t.status as string)).length
    const criticalTasks = allTasks.filter((t) => t.priority === 'critical' && t.status !== 'done').length

    // Active sessions (task assignments with status accepted)
    let activeSessions = 0
    let sessionsData: any[] = []
    try {
      const assignments = await db.query.taskAssignments.findMany({
        where: eq(taskAssignments.status, 'accepted'),
        with: { targetUser: true },
      })
      activeSessions = assignments.length
      sessionsData = assignments.map((a) => ({
        id: a.id,
        action: a.action,
        message: a.message,
        targetUserName: a.targetUser?.name || 'Unknown',
        sourcePlatform: a.sourcePlatform,
        createdAt: a.createdAt,
      }))
    } catch {
      // table might not exist yet
    }

    // Pending reports
    let pendingReports = 0
    try {
      const reports = await db.query.bugReports.findMany({
        where: eq(bugReports.status, 'pending_approval'),
      })
      pendingReports = reports.length
    } catch {
      // table might not exist yet
    }

    // Board tasks (open tasks grouped by status)
    const boardStatuses = ['backlog', 'todo', 'in_progress', 'review'] as const
    const boardTasks = allTasks
      .filter((t) => boardStatuses.includes(t.status as any))
      .map((t) => ({
        id: t.id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        displayId: (t as any).displayId,
        projectName: (t as any).project?.name || null,
        projectSlug: (t as any).project?.slug || null,
        assigneeName: (t as any).assignee?.name || null,
      }))

    res.json({
      activeProjects,
      totalProjects: allProjects.length,
      openTasks,
      criticalTasks,
      activeSessions,
      pendingReports,
      boardTasks,
      sessionsData,
    })
  } catch (error) {
    console.error('Error fetching live stats:', error)
    res.status(500).json({ error: 'Failed to fetch live stats' })
  }
})
