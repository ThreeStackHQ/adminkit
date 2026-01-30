import { Router } from 'express'
import { db } from '../db/index.js'
import { bugReports, projects } from '../db/schema.js'
import { eq, and, desc, sql } from 'drizzle-orm'
import { approveReport, rejectReport } from '../utils/reportActions.js'

const router = Router()

// GET /api/reports - List all reports with filters
router.get('/', async (req, res) => {
  try {
    const { status, type, projectId } = req.query

    let whereClause = []
    
    if (status && status !== 'all') {
      whereClause.push(eq(bugReports.status, status as any))
    }
    
    if (type && type !== 'all') {
      whereClause.push(eq(bugReports.type, type as any))
    }
    
    if (projectId) {
      whereClause.push(eq(bugReports.projectId, projectId as string))
    }

    // Build the where condition
    const whereCondition = whereClause.length > 0 ? and(...whereClause) : undefined

    // Query reports with project information
    const reports = await db.query.bugReports.findMany({
      where: whereCondition,
      with: {
        project: {
          columns: {
            id: true,
            name: true,
          }
        },
        task: {
          columns: {
            id: true,
            title: true,
            status: true,
          }
        }
      },
      orderBy: [desc(bugReports.createdAt)]
    })

    // Format the response to include display_id and project name
    const formattedReports = reports.map(report => ({
      id: report.id,
      reportNumber: (report as any).displayId || `${report.type.toUpperCase()}-${String(report.reportNumber).padStart(3, '0')}`,
      displayId: (report as any).displayId || null,
      type: report.type,
      description: report.description,
      projectName: report.project?.name || 'Unknown',
      projectId: report.projectId,
      reporterDiscordName: report.reporterDiscordName,
      reporterEmail: report.reporterEmail,
      status: report.status,
      supportCode: report.supportCode,
      stepsToReproduce: report.stepsToReproduce,
      attachments: report.attachments || [],
      createdAt: report.createdAt,
      updatedAt: report.updatedAt,
      isVerified: !!report.supportCode, // Basic verification check
      task: report.task,
      approvedBy: report.approvedBy
    }))

    res.json(formattedReports)
  } catch (error) {
    console.error('[Reports API] Error fetching reports:', error)
    res.status(500).json({ error: 'Failed to fetch reports' })
  }
})

// PATCH /api/reports/:id/approve - Approve a report
router.patch('/:id/approve', async (req, res) => {
  try {
    const { id } = req.params
    const userId = (req as any).user?.discordId || 'web-user' // Use Discord ID if available, fallback to web-user
    
    const result = await approveReport(id, userId)
    
    res.json({ 
      message: 'Report approved successfully',
      report: result.report,
      task: result.task
    })
  } catch (error) {
    console.error('[Reports API] Error approving report:', error)
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to approve report' })
  }
})

// PATCH /api/reports/:id/reject - Reject a report
router.patch('/:id/reject', async (req, res) => {
  try {
    const { id } = req.params
    const { reason } = req.body
    const userId = (req as any).user?.discordId || 'web-user' // Use Discord ID if available, fallback to web-user
    
    const report = await rejectReport(id, userId, reason)
    
    res.json({ 
      message: 'Report rejected successfully',
      report
    })
  } catch (error) {
    console.error('[Reports API] Error rejecting report:', error)
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to reject report' })
  }
})

// GET /api/reports/stats - Get report statistics for badge counts
router.get('/stats', async (req, res) => {
  try {
    // Get pending reports count
    const [pendingCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(bugReports)
      .where(eq(bugReports.status, 'pending_approval'))

    res.json({
      pendingCount: pendingCount?.count || 0
    })
  } catch (error) {
    console.error('[Reports API] Error fetching stats:', error)
    res.status(500).json({ error: 'Failed to fetch report statistics' })
  }
})

export { router as reportsRouter }