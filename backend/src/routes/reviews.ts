import { Router } from 'express'
import { z } from 'zod'
import { db } from '../db/index.js'
import { prReviews, projects } from '../db/schema.js'
import { eq, desc, sql, and } from 'drizzle-orm'
import * as settings from '../services/platformSettingsService.js'

const router = Router()

// Zod schemas
const reviewBodySchema = z.object({
  body: z.string().max(65535).optional(),
})

const reviewBodyRequiredSchema = z.object({
  body: z.string().min(1, 'Body is required').max(65535),
})

const mergeSchema = z.object({
  merge_method: z.enum(['merge', 'squash', 'rebase']).optional(),
  commit_title: z.string().max(255).optional(),
})

// ---------- helpers ----------

async function getGitHubToken(userName?: string): Promise<string> {
  // Try user-specific PAT first (for member review actions)
  if (userName) {
    const userKey = `GITHUB_PAT_${userName.toUpperCase()}` as any
    if (userKey in settings.PLATFORM_KEYS) {
      try {
        const userToken = await settings.get(userKey)
        if (userToken) return userToken
      } catch { /* fallback to org token */ }
    }
  }

  // Fallback to org token (QuintBot)
  try {
    const orgToken = await settings.get('GITHUB_ORG_TOKEN')
    if (orgToken) return orgToken
  } catch { /* DB might not be ready */ }

  const envToken = process.env.GITHUB_TOKEN || process.env.GITHUB_ORG_TOKEN
  if (envToken) return envToken

  throw new Error('No GitHub token configured')
}

async function getReviewById(id: string) {
  const review = await db.query.prReviews.findFirst({
    where: eq(prReviews.id, id),
    with: { project: { columns: { id: true, name: true } } },
  })
  return review
}

async function githubApi(method: string, path: string, token: string, body?: any) {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json: any
  try { json = JSON.parse(text) } catch { json = { message: text } }
  if (!res.ok) throw new Error(json.message || `GitHub API ${res.status}`)
  return json
}

// ---------- existing routes ----------

// GET /api/reviews ??? List all PR reviews (paginated, newest first)
// GET /api/reviews/pending-count — Count reviews awaiting human action
router.get('/pending-count', async (req, res) => {
  try {
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(prReviews)
      .where(eq(prReviews.humanReviewed, false))
    res.json({ count: result[0]?.count || 0 })
  } catch (error) {
    console.error('[Reviews API] Error fetching pending count:', error)
    res.status(500).json({ error: 'Failed to fetch pending count' })
  }
})

// GET /api/reviews — List all reviews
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

// GET /api/reviews/stats ??? Stats: total reviews, by rating, by repo
router.get('/stats', async (req, res) => {
  try {
    const [totalResult, uniquePRsResult, ratingResult, repoResult] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(prReviews),
      db.select({ count: sql<number>`count(distinct (${prReviews.prNumber}::text || '-' || ${prReviews.repoFullName}))::int` }).from(prReviews),
      db
        .select({
          rating: prReviews.rating,
          count: sql<number>`count(*)::int`,
        })
        .from(prReviews)
        .groupBy(prReviews.rating),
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
    const uniquePRs = uniquePRsResult[0]?.count || 0
    const byRating: Record<string, number> = {}
    for (const row of ratingResult) {
      byRating[row.rating || 'unknown'] = row.count
    }
    const byRepo = repoResult.map((r) => ({ repo: r.repo, count: r.count }))

    res.json({ total, uniquePRs, byRating, byRepo })
  } catch (error) {
    console.error('[Reviews API] Error fetching stats:', error)
    res.status(500).json({ error: 'Failed to fetch review stats' })
  }
})

// GET /api/reviews/:id ??? Single review detail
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

// ---------- NEW: GitHub action endpoints ----------

// POST /api/reviews/:id/approve ??? Approve the PR on GitHub
router.post('/:id/approve', async (req, res) => {
  try {
    const validation = reviewBodySchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const review = await getReviewById(req.params.id)
    if (!review) return res.status(404).json({ error: 'Review not found' })

    const token = await getGitHubToken(req.user?.name ?? undefined)
    const [owner, repo] = review.repoFullName.split('/')

    await githubApi('POST', `/repos/${owner}/${repo}/pulls/${review.prNumber}/reviews`, token, {
      event: 'APPROVE',
      body: validation.data.body || '',
    })

    await db.update(prReviews).set({ humanReviewed: true } as any).where(eq(prReviews.id, review.id))
    res.json({ success: true, message: `PR #${review.prNumber} approved` })
  } catch (error: any) {
    console.error('[Reviews API] Approve error:', error)
    res.status(500).json({ error: error.message || 'Failed to approve PR' })
  }
})

// POST /api/reviews/:id/changes ??? Request changes on the PR
router.post('/:id/changes', async (req, res) => {
  try {
    const validation = reviewBodyRequiredSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const review = await getReviewById(req.params.id)
    if (!review) return res.status(404).json({ error: 'Review not found' })

    const token = await getGitHubToken(req.user?.name ?? undefined)
    const [owner, repo] = review.repoFullName.split('/')

    await githubApi('POST', `/repos/${owner}/${repo}/pulls/${review.prNumber}/reviews`, token, {
      event: 'REQUEST_CHANGES',
      body: validation.data.body,
    })

    await db.update(prReviews).set({ humanReviewed: true } as any).where(eq(prReviews.id, review.id))
    res.json({ success: true, message: `Changes requested on PR #${review.prNumber}` })
  } catch (error: any) {
    console.error('[Reviews API] Request changes error:', error)
    res.status(500).json({ error: error.message || 'Failed to request changes' })
  }
})

// POST /api/reviews/:id/merge ??? Merge the PR on GitHub
router.post('/:id/merge', async (req, res) => {
  try {
    const validation = mergeSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const review = await getReviewById(req.params.id)
    if (!review) return res.status(404).json({ error: 'Review not found' })

    const token = await getGitHubToken(req.user?.name ?? undefined)
    const [owner, repo] = review.repoFullName.split('/')

    // Check if PR has been approved
    const ghReviews = await githubApi('GET', `/repos/${owner}/${repo}/pulls/${review.prNumber}/reviews`, token) as any[]
    const hasApproval = ghReviews?.some((r: any) => r.state === 'APPROVED' && !['QuintBot', 'codevier-bot'].includes(r.user?.login))
    if (!hasApproval) {
      return res.status(400).json({ error: 'PR moet eerst approved zijn voor merge. Gebruik de Approve knop.' })
    }

    await githubApi('PUT', `/repos/${owner}/${repo}/pulls/${review.prNumber}/merge`, token, {
      merge_method: validation.data.merge_method || 'squash',
      commit_title: validation.data.commit_title || undefined,
    })

    await db.update(prReviews).set({ humanReviewed: true } as any).where(eq(prReviews.id, review.id))
    res.json({ success: true, message: `PR #${review.prNumber} merged` })
  } catch (error: any) {
    console.error('[Reviews API] Merge error:', error)
    res.status(500).json({ error: error.message || 'Failed to merge PR' })
  }
})

// POST /api/reviews/:id/comment ??? Add a comment to the PR
router.post('/:id/comment', async (req, res) => {
  try {
    const validation = reviewBodyRequiredSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const review = await getReviewById(req.params.id)
    if (!review) return res.status(404).json({ error: 'Review not found' })

    const token = await getGitHubToken(req.user?.name ?? undefined)
    const [owner, repo] = review.repoFullName.split('/')

    // Use issues API (PR comments are issue comments)
    const result = await githubApi('POST', `/repos/${owner}/${repo}/issues/${review.prNumber}/comments`, token, {
      body: validation.data.body,
    })

    res.json({ success: true, message: `Comment added to PR #${review.prNumber}`, commentId: result.id })
  } catch (error: any) {
    console.error('[Reviews API] Comment error:', error)
    res.status(500).json({ error: error.message || 'Failed to add comment' })
  }
})

// POST /api/reviews/:id/re-review ??? Trigger a new Quint review
router.post('/:id/re-review', async (req, res) => {
  try {
    const review = await getReviewById(req.params.id)
    if (!review) return res.status(404).json({ error: 'Review not found' })

    // Import and call the PR review agent
    const { handlePRForReview } = await import('../services/prReviewAgent.js')

    const token = await getGitHubToken()
    const [owner, repo] = review.repoFullName.split('/')

    // Fetch PR details from GitHub to rebuild the payload
    const prData = await githubApi('GET', `/repos/${owner}/${repo}/pulls/${review.prNumber}`, token)

    // Build a synthetic webhook payload for the review agent
    const payload = {
      action: 'synchronize',
      number: review.prNumber,
      pull_request: {
        number: review.prNumber,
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
        full_name: review.repoFullName,
        owner: { login: owner },
      },
    }

    // Fire and forget ??? the review agent is async
    handlePRForReview(payload).catch((err: Error) => {
      console.error('[Reviews API] Re-review failed:', err)
    })

    res.json({ success: true, message: `Re-review triggered for PR #${review.prNumber}` })
  } catch (error: any) {
    console.error('[Reviews API] Re-review error:', error)
    res.status(500).json({ error: error.message || 'Failed to trigger re-review' })
  }
})


// GET /api/reviews/:id/pr-status — Get current PR state from GitHub
router.get('/:id/pr-status', async (req, res) => {
  try {
    const review = await getReviewById(req.params.id)
    if (!review) return res.status(404).json({ error: 'Review not found' })
    const token = await getGitHubToken()
    const [owner, repo] = review.repoFullName.split('/')
    const prData = await githubApi('GET', `/repos/${owner}/${repo}/pulls/${review.prNumber}`, token) as any
    res.json({
      state: prData.state,
      merged: prData.merged || false,
      mergeable: prData.mergeable,
      draft: prData.draft,
    })
  } catch (error: any) {
    console.error('[Reviews API] PR status error:', error)
    res.status(500).json({ error: error.message || 'Failed to fetch PR status' })
  }
})

// POST /api/reviews/:id/close — Close the PR on GitHub
router.post('/:id/close', async (req, res) => {
  try {
    const review = await getReviewById(req.params.id)
    if (!review) return res.status(404).json({ error: 'Review not found' })

    const token = await getGitHubToken(req.user?.name ?? undefined)
    const [owner, repo] = review.repoFullName.split('/')

    await githubApi('PATCH', `/repos/${owner}/${repo}/pulls/${review.prNumber}`, token, {
      state: 'closed',
    })

    await db.update(prReviews).set({ humanReviewed: true } as any).where(eq(prReviews.id, review.id))
    res.json({ success: true, message: `PR #${review.prNumber} closed` })
  } catch (error: any) {
    console.error('[Reviews API] Close error:', error)
    res.status(500).json({ error: error.message || 'Failed to close PR' })
  }
})

export { router as reviewsRouter }

