import { Router } from 'express'
import { db } from '../db/index.js'
import { branches } from '../db/schema-branches.js'
import { eq, desc, sql, and } from 'drizzle-orm'
import { syncProjectBranches, syncAllBranches } from '../services/branchSync.js'

const router = Router()

// GET /api/branches — List all branches (filterable by projectId, status)
router.get('/', async (req, res) => {
  try {
    const { projectId, status, page = '1', limit = '50' } = req.query
    const pageNum = Math.max(1, parseInt(page as string) || 1)
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string) || 50))
    const offset = (pageNum - 1) * limitNum

    const whereClause = []
    if (projectId) {
      whereClause.push(eq(branches.projectId, projectId as string))
    }
    if (status && status !== 'all') {
      whereClause.push(eq(branches.status, status as any))
    }

    const whereCondition = whereClause.length > 0 ? and(...whereClause) : undefined

    const [branchList, countResult] = await Promise.all([
      db.query.branches.findMany({
        where: whereCondition,
        with: {
          project: {
            columns: { id: true, name: true, githubOwner: true, githubRepo: true },
          },
          linkedTask: {
            columns: { id: true, displayId: true, title: true, status: true },
          },
          author: {
            columns: { id: true, name: true, email: true },
          },
        },
        orderBy: [desc(branches.updatedAt)],
        limit: limitNum,
        offset,
      }),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(branches)
        .where(whereCondition),
    ])

    const total = countResult[0]?.count || 0

    res.json({
      branches: branchList,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    })
  } catch (error) {
    console.error('[Branches API] Error fetching branches:', error)
    res.status(500).json({ error: 'Failed to fetch branches' })
  }
})

// GET /api/branches/:id — Get single branch with task/PR details
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params

    const branch = await db.query.branches.findFirst({
      where: eq(branches.id, id),
      with: {
        project: {
          columns: { id: true, name: true, githubOwner: true, githubRepo: true },
        },
        linkedTask: {
          columns: { id: true, displayId: true, title: true, status: true, priority: true },
        },
        author: {
          columns: { id: true, name: true, email: true, githubUsername: true },
        },
      },
    })

    if (!branch) {
      return res.status(404).json({ error: 'Branch not found' })
    }

    res.json(branch)
  } catch (error) {
    console.error('[Branches API] Error fetching branch:', error)
    res.status(500).json({ error: 'Failed to fetch branch' })
  }
})

// POST /api/branches/sync — Trigger sync for all projects (or specific projectId in body)
router.post('/sync', async (req, res) => {
  try {
    const { projectId } = req.body

    if (projectId) {
      const result = await syncProjectBranches(projectId)
      res.json({
        success: true,
        message: `Synced ${result.synced} branches`,
        ...result,
      })
    } else {
      const result = await syncAllBranches()
      const totalSynced = result.results.reduce((sum, r) => sum + r.synced, 0)
      res.json({
        success: true,
        message: `Synced ${totalSynced} branches across ${result.results.length} projects`,
        ...result,
      })
    }
  } catch (error: any) {
    console.error('[Branches API] Sync error:', error)
    res.status(500).json({ error: error.message || 'Failed to sync branches' })
  }
})

// DELETE /api/branches/:id — Soft-delete (mark as deleted)
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params

    const branch = await db.query.branches.findFirst({
      where: eq(branches.id, id),
    })

    if (!branch) {
      return res.status(404).json({ error: 'Branch not found' })
    }

    // Soft-delete: mark as deleted
    await db.update(branches)
      .set({ status: 'deleted', updatedAt: new Date() } as any)
      .where(eq(branches.id, id))

    res.json({ success: true, message: `Branch '${branch.name}' marked as deleted` })
  } catch (error) {
    console.error('[Branches API] Delete error:', error)
    res.status(500).json({ error: 'Failed to delete branch' })
  }
})

export { router as branchesRouter }
