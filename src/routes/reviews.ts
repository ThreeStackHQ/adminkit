import { Router } from 'express'
import { db } from '../db/index.js'
import { prReviews, projects } from '../db/schema.js'
import { eq, desc, sql, and } from 'drizzle-orm'

const router = Router()

// GET /api/reviews — List all PR reviews (paginated, newest first)
router.get('/', async (req, res) => {
  try {
    const { repo, rating, page = '1', limit = '50' } = req.query
    const pageNum = Math.max(1, parseInt(page as string) || 1)
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string) || 50))
    const offset = (pageNum - 1) * limitNum

    const whereClause = []
    if (repo && repo !== 'all') {
      whereClause.push(eq(prReviews.repoFullName, repo as string))
    }
    if (rating && rating !== 'all') {
      whereClause.push(eq(prReviews.rating, rating as string))
    }

    const whereCondition = whereClause.length > 0 ? and(...whereClause) : undefined

    const [reviews, countResult] = await Promise.all([
      db.query.prReviews.findMany({
        where: whereCondition,
        with: {
          project: {
            columns: {
              id: true,
              name: true,
            },
          },
        },
        orderBy: [desc(prReviews.createdAt)],
        limit: limitNum,
        offset,
      }),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(prReviews)
        .where(whereCondition),
    ])

    const total = countResult[0]?.count || 0

    res.json({
      reviews,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    })
  } catch (error) {
    console.error('[Reviews API] Error fetching reviews:', error)
    res.status(500).json({ error: 'Failed to fetch reviews' })
  }
})

// GET /api/reviews/stats — Stats: total reviews, by rating, by repo
router.get('/stats', async (req, res) => {
  try {
    const [totalResult, ratingResult, repoResult] = await Promise.all([
      // Total count
      db.select({ count: sql<number>`count(*)::int` }).from(prReviews),
      // By rating
      db
        .select({
          rating: prReviews.rating,
          count: sql<number>`count(*)::int`,
        })
        .from(prReviews)
        .groupBy(prReviews.rating),
      // By repo
      db
        .select({
          repo: prReviews.repoFullName,
          count: sql<number>`count(*)::int`,
        })
        .from(prReviews)
        .groupBy(prReviews.repoFullName)
        .orderBy(sql`count(*) DESC`)
        .limit(20),
    ])

    const total = totalResult[0]?.count || 0
    const byRating: Record<string, number> = {}
    for (const row of ratingResult) {
      byRating[row.rating || 'unknown'] = row.count
    }
    const byRepo = repoResult.map((r) => ({ repo: r.repo, count: r.count }))

    res.json({ total, byRating, byRepo })
  } catch (error) {
    console.error('[Reviews API] Error fetching stats:', error)
    res.status(500).json({ error: 'Failed to fetch review stats' })
  }
})

// GET /api/reviews/:id — Single review detail
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params

    const review = await db.query.prReviews.findFirst({
      where: eq(prReviews.id, id),
      with: {
        project: {
          columns: {
            id: true,
            name: true,
          },
        },
      },
    })

    if (!review) {
      return res.status(404).json({ error: 'Review not found' })
    }

    res.json(review)
  } catch (error) {
    console.error('[Reviews API] Error fetching review:', error)
    res.status(500).json({ error: 'Failed to fetch review' })
  }
})

export { router as reviewsRouter }
