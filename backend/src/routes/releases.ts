import { Router } from 'express'
import { db } from '../db/index.js'
import { releases, releaseItems, branches } from '../db/schema-branches.js'
import { tasks } from '../db/schema.js'
import { eq, desc, sql, and, gt } from 'drizzle-orm'
import * as settings from '../services/platformSettingsService.js'

const router = Router()

// ---------- helpers ----------

async function getGitHubToken(): Promise<string> {
  try {
    const orgToken = await settings.get('GITHUB_ORG_TOKEN')
    if (orgToken) return orgToken
  } catch { /* DB might not be ready */ }

  const envToken = process.env.GITHUB_TOKEN || process.env.GITHUB_ORG_TOKEN
  if (envToken) return envToken

  throw new Error('No GitHub token configured')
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

/**
 * Auto-generate changelog from tasks/PRs since last release
 */
async function generateChangelog(projectId: string, sinceDate?: Date): Promise<{ changelog: string; items: Array<{ type: string; title: string; taskId?: string; prNumber?: number; prUrl?: string }> }> {
  // Find the last release for this project
  const lastRelease = await db.query.releases.findFirst({
    where: eq(releases.projectId, projectId),
    orderBy: [desc(releases.createdAt)],
  })

  const since = sinceDate || lastRelease?.createdAt || new Date(0)

  // Get tasks completed since last release
  const completedTasks = await db.query.tasks.findMany({
    where: and(
      eq(tasks.projectId, projectId),
      eq(tasks.status, 'done'),
      gt(tasks.updatedAt, since)
    ),
    columns: { id: true, displayId: true, title: true, priority: true },
  })

  // Get branches with PRs merged since last release
  const mergedBranches = await db.query.branches.findMany({
    where: and(
      eq(branches.projectId, projectId),
      eq(branches.status, 'merged'),
      gt(branches.updatedAt, since)
    ),
    columns: { id: true, name: true, prNumber: true, prUrl: true, lastCommitMessage: true },
  })

  const items: Array<{ type: string; title: string; taskId?: string; prNumber?: number; prUrl?: string }> = []
  const lines: string[] = []

  // Group tasks by type based on displayId prefix or content
  if (completedTasks.length > 0) {
    lines.push('### ✅ Completed Tasks')
    for (const task of completedTasks) {
      const line = `- ${task.displayId ? `**${task.displayId}**: ` : ''}${task.title}`
      lines.push(line)
      items.push({ type: 'task', title: task.title, taskId: task.id })
    }
    lines.push('')
  }

  // Add merged PRs that aren't already covered by tasks
  const taskPrNumbers = new Set(mergedBranches.filter(b => b.prNumber).map(b => b.prNumber))
  const unlinkedPRs = mergedBranches.filter(b => b.prNumber && !completedTasks.some(t => t.id))

  if (mergedBranches.length > 0) {
    lines.push('### 🔀 Merged Pull Requests')
    for (const branch of mergedBranches) {
      if (branch.prNumber) {
        const line = `- PR #${branch.prNumber}: ${branch.lastCommitMessage || branch.name}`
        lines.push(line)
        items.push({ type: 'pr', title: branch.lastCommitMessage || branch.name, prNumber: branch.prNumber, prUrl: branch.prUrl || undefined })
      }
    }
    lines.push('')
  }

  if (lines.length === 0) {
    lines.push('No changes since last release.')
  }

  return { changelog: lines.join('\n'), items }
}

// ---------- routes ----------

// GET /api/releases — List releases (filterable by projectId)
router.get('/', async (req, res) => {
  try {
    const { projectId, page = '1', limit = '20' } = req.query
    const pageNum = Math.max(1, parseInt(page as string) || 1)
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string) || 20))
    const offset = (pageNum - 1) * limitNum

    const whereCondition = projectId ? eq(releases.projectId, projectId as string) : undefined

    const [releaseList, countResult] = await Promise.all([
      db.query.releases.findMany({
        where: whereCondition,
        with: {
          project: {
            columns: { id: true, name: true, githubOwner: true, githubRepo: true },
          },
          createdByUser: {
            columns: { id: true, name: true, email: true },
          },
          items: true,
        },
        orderBy: [desc(releases.createdAt)],
        limit: limitNum,
        offset,
      }),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(releases)
        .where(whereCondition),
    ])

    const total = countResult[0]?.count || 0

    res.json({
      releases: releaseList,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    })
  } catch (error) {
    console.error('[Releases API] Error fetching releases:', error)
    res.status(500).json({ error: 'Failed to fetch releases' })
  }
})

// GET /api/releases/:id — Get release with items
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params

    const release = await db.query.releases.findFirst({
      where: eq(releases.id, id),
      with: {
        project: {
          columns: { id: true, name: true, githubOwner: true, githubRepo: true },
        },
        createdByUser: {
          columns: { id: true, name: true, email: true },
        },
        items: {
          with: {
            task: {
              columns: { id: true, displayId: true, title: true, status: true },
            },
          },
        },
      },
    })

    if (!release) {
      return res.status(404).json({ error: 'Release not found' })
    }

    res.json(release)
  } catch (error) {
    console.error('[Releases API] Error fetching release:', error)
    res.status(500).json({ error: 'Failed to fetch release' })
  }
})

// POST /api/releases — Create release (auto-generate changelog)
router.post('/', async (req, res) => {
  try {
    const {
      projectId,
      version,
      title,
      changelog: manualChangelog,
      tagName,
      targetCommitish,
      isDraft,
      isPrerelease,
      createdBy,
    } = req.body

    if (!projectId || !version) {
      return res.status(400).json({ error: 'projectId and version are required' })
    }

    // Auto-generate changelog if not provided
    let changelog = manualChangelog
    let generatedItems: Array<{ type: string; title: string; taskId?: string; prNumber?: number; prUrl?: string }> = []
    if (!changelog) {
      const generated = await generateChangelog(projectId)
      changelog = generated.changelog
      generatedItems = generated.items
    }

    // Insert release
    const [release] = await db.insert(releases).values({
      projectId,
      version,
      title: title || `Release ${version}`,
      changelog,
      tagName: tagName || version,
      targetCommitish: targetCommitish || 'main',
      isDraft: isDraft || false,
      isPrerelease: isPrerelease || false,
      createdBy: createdBy || null,
    } as any).returning()

    // Insert release items
    if (generatedItems.length > 0) {
      await db.insert(releaseItems).values(
        generatedItems.map(item => ({
          releaseId: release.id,
          type: item.type as any,
          title: item.title,
          taskId: item.taskId || null,
          prNumber: item.prNumber || null,
          prUrl: item.prUrl || null,
        }))
      )
    }

    // Fetch complete release with relations
    const fullRelease = await db.query.releases.findFirst({
      where: eq(releases.id, release.id),
      with: {
        project: { columns: { id: true, name: true } },
        items: true,
      },
    })

    res.status(201).json(fullRelease)
  } catch (error: any) {
    console.error('[Releases API] Create error:', error)
    res.status(500).json({ error: error.message || 'Failed to create release' })
  }
})

// PATCH /api/releases/:id — Update release
router.patch('/:id', async (req, res) => {
  try {
    const { id } = req.params
    const {
      version,
      title,
      changelog,
      tagName,
      targetCommitish,
      isDraft,
      isPrerelease,
      deployedStaging,
      deployedStagingAt,
      deployedProduction,
      deployedProductionAt,
    } = req.body

    const existing = await db.query.releases.findFirst({
      where: eq(releases.id, id),
    })

    if (!existing) {
      return res.status(404).json({ error: 'Release not found' })
    }

    const updateData: Record<string, any> = {}
    if (version !== undefined) updateData.version = version
    if (title !== undefined) updateData.title = title
    if (changelog !== undefined) updateData.changelog = changelog
    if (tagName !== undefined) updateData.tagName = tagName
    if (targetCommitish !== undefined) updateData.targetCommitish = targetCommitish
    if (isDraft !== undefined) updateData.isDraft = isDraft
    if (isPrerelease !== undefined) updateData.isPrerelease = isPrerelease
    if (deployedStaging !== undefined) {
      updateData.deployedStaging = deployedStaging
      if (deployedStaging && !existing.deployedStagingAt) {
        updateData.deployedStagingAt = new Date()
      }
    }
    if (deployedStagingAt !== undefined) updateData.deployedStagingAt = deployedStagingAt
    if (deployedProduction !== undefined) {
      updateData.deployedProduction = deployedProduction
      if (deployedProduction && !existing.deployedProductionAt) {
        updateData.deployedProductionAt = new Date()
      }
    }
    if (deployedProductionAt !== undefined) updateData.deployedProductionAt = deployedProductionAt

    await db.update(releases)
      .set(updateData as any)
      .where(eq(releases.id, id))

    const updated = await db.query.releases.findFirst({
      where: eq(releases.id, id),
      with: {
        project: { columns: { id: true, name: true } },
        items: true,
      },
    })

    res.json(updated)
  } catch (error: any) {
    console.error('[Releases API] Update error:', error)
    res.status(500).json({ error: error.message || 'Failed to update release' })
  }
})

// POST /api/releases/:id/publish — Publish to GitHub Releases
router.post('/:id/publish', async (req, res) => {
  try {
    const { id } = req.params

    const release = await db.query.releases.findFirst({
      where: eq(releases.id, id),
      with: {
        project: {
          columns: { id: true, name: true, githubOwner: true, githubRepo: true },
        },
      },
    })

    if (!release) {
      return res.status(404).json({ error: 'Release not found' })
    }

    if (!release.project?.githubOwner || !release.project?.githubRepo) {
      return res.status(400).json({ error: 'Project has no GitHub repo configured' })
    }

    const token = await getGitHubToken()
    const owner = release.project.githubOwner
    const repo = release.project.githubRepo

    // Create GitHub release
    const ghRelease = await githubApi(
      'POST',
      `/repos/${owner}/${repo}/releases`,
      token,
      {
        tag_name: release.tagName || release.version,
        target_commitish: release.targetCommitish || 'main',
        name: release.title || `Release ${release.version}`,
        body: release.changelog || '',
        draft: release.isDraft,
        prerelease: release.isPrerelease,
      }
    )

    // Update release with GitHub info
    await db.update(releases)
      .set({
        githubReleaseId: String(ghRelease.id),
        githubReleaseUrl: ghRelease.html_url,
        publishedAt: new Date(),
        isDraft: false,
      } as any)
      .where(eq(releases.id, id))

    const updated = await db.query.releases.findFirst({
      where: eq(releases.id, id),
      with: {
        project: { columns: { id: true, name: true } },
        items: true,
      },
    })

    res.json({
      success: true,
      message: `Release ${release.version} published to GitHub`,
      release: updated,
      githubUrl: ghRelease.html_url,
    })
  } catch (error: any) {
    console.error('[Releases API] Publish error:', error)
    res.status(500).json({ error: error.message || 'Failed to publish release' })
  }
})

// GET /api/releases/:id/changelog — Auto-generate changelog
router.get('/:id/changelog', async (req, res) => {
  try {
    const { id } = req.params

    const release = await db.query.releases.findFirst({
      where: eq(releases.id, id),
      columns: { id: true, projectId: true, createdAt: true },
    })

    if (!release) {
      return res.status(404).json({ error: 'Release not found' })
    }

    const result = await generateChangelog(release.projectId)

    res.json({
      changelog: result.changelog,
      items: result.items,
    })
  } catch (error: any) {
    console.error('[Releases API] Changelog error:', error)
    res.status(500).json({ error: error.message || 'Failed to generate changelog' })
  }
})

export { router as releasesRouter }
