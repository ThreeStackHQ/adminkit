import { db } from '../db/index.js'
import { branches } from '../db/schema-branches.js'
import { projects, tasks, users } from '../db/schema.js'
import { eq, and, ne } from 'drizzle-orm'
import * as settings from './platformSettingsService.js'

const GITHUB_API = 'https://api.github.com'
const STALE_THRESHOLD_DAYS = 30

// ---------- helpers ----------

async function getAuth(): Promise<{ token: string; org: string }> {
  const orgToken = await settings.get('GITHUB_ORG_TOKEN')
  const org = (await settings.get('GITHUB_ORG')) || 'CodeVier'

  if (!orgToken) {
    throw new Error('GITHUB_ORG_TOKEN is required. Configure it in Settings → Integrations.')
  }

  return { token: orgToken, org }
}

async function githubApi(method: string, path: string, token: string, body?: any) {
  const res = await fetch(`${GITHUB_API}${path}`, {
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
 * Fetch all branches for a repo (handles pagination)
 */
async function fetchAllBranches(owner: string, repo: string, token: string): Promise<any[]> {
  const allBranches: any[] = []
  let page = 1
  const perPage = 100

  while (true) {
    const result = await githubApi('GET', `/repos/${owner}/${repo}/branches?per_page=${perPage}&page=${page}`, token) as any[]
    allBranches.push(...result)
    if (result.length < perPage) break
    page++
  }

  return allBranches
}

/**
 * Fetch compare info between two branches
 */
export async function fetchBranchCompare(
  owner: string,
  repo: string,
  base: string,
  head: string
): Promise<{ ahead_by: number; behind_by: number }> {
  const { token } = await getAuth()
  try {
    const result = await githubApi(
      'GET',
      `/repos/${owner}/${repo}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`,
      token
    )
    return {
      ahead_by: result.ahead_by || 0,
      behind_by: result.behind_by || 0,
    }
  } catch (error) {
    console.warn(`[BranchSync] Compare failed for ${base}...${head}:`, error)
    return { ahead_by: 0, behind_by: 0 }
  }
}

/**
 * Extract a task displayId from a branch name.
 * Supports patterns like: feat/CV-T15-auth-flow, fix/CV-T15, bugfix/CV-T15-description
 */
function extractTaskDisplayId(branchName: string): string | null {
  // Match patterns like CV-T15, CV-E3, etc.
  const match = branchName.match(/([A-Z]{2,}-[TE]\d+)/i)
  return match ? match[1].toUpperCase() : null
}

/**
 * Fetch open PRs for a repo to match with branches
 */
async function fetchOpenAndMergedPRs(owner: string, repo: string, token: string): Promise<Map<string, any>> {
  const prMap = new Map<string, any>()

  // Fetch open PRs
  let page = 1
  while (true) {
    const prs = await githubApi('GET', `/repos/${owner}/${repo}/pulls?state=all&per_page=100&page=${page}`, token) as any[]
    for (const pr of prs) {
      prMap.set(pr.head.ref, pr)
    }
    if (prs.length < 100) break
    page++
  }

  return prMap
}

/**
 * Sync branches for a single project
 */
export async function syncProjectBranches(projectId: string): Promise<{ synced: number; errors: string[] }> {
  const errors: string[] = []

  // Get project details
  const project = await db.query.projects.findFirst({
    where: eq(projects.id, projectId),
  })

  if (!project) {
    throw new Error(`Project not found: ${projectId}`)
  }

  if (!project.githubOwner || !project.githubRepo) {
    return { synced: 0, errors: ['Project has no GitHub repo configured'] }
  }

  const { token } = await getAuth()
  const owner = project.githubOwner
  const repo = project.githubRepo

  // Fetch all branches from GitHub
  const ghBranches = await fetchAllBranches(owner, repo, token)

  // Get default branch info
  const repoInfo = await githubApi('GET', `/repos/${owner}/${repo}`, token)
  const defaultBranch = repoInfo.default_branch || 'main'

  // Fetch PRs for branch matching
  const prMap = await fetchOpenAndMergedPRs(owner, repo, token)

  // Fetch all tasks for this project (for linking)
  const projectTasks = await db.query.tasks.findMany({
    where: eq(tasks.projectId, projectId),
    columns: { id: true, displayId: true },
  })
  const taskByDisplayId = new Map(
    projectTasks.filter(t => t.displayId).map(t => [t.displayId!.toUpperCase(), t.id])
  )

  // Track branch names we've seen for cleanup
  const seenBranchNames = new Set<string>()
  let synced = 0

  for (const ghBranch of ghBranches) {
    try {
      seenBranchNames.add(ghBranch.name)

      const isDefault = ghBranch.name === defaultBranch

      // Get commit details
      const commitData = ghBranch.commit
      const commitDate = commitData?.commit?.author?.date
        ? new Date(commitData.commit.author.date)
        : null
      const commitMessage = commitData?.commit?.message || null
      const authorGithub = commitData?.author?.login || commitData?.commit?.author?.name || null

      // Compare with default branch (skip for default branch itself)
      let aheadBy = 0
      let behindBy = 0
      if (!isDefault) {
        try {
          const compare = await githubApi(
            'GET',
            `/repos/${owner}/${repo}/compare/${encodeURIComponent(defaultBranch)}...${encodeURIComponent(ghBranch.name)}`,
            token
          )
          aheadBy = compare.ahead_by || 0
          behindBy = compare.behind_by || 0
        } catch (e) {
          // Compare might fail for diverged branches; that's OK
        }
      }

      // Determine status
      const pr = prMap.get(ghBranch.name)
      let status: 'active' | 'stale' | 'merged' | 'deleted' = 'active'
      if (pr?.merged) {
        status = 'merged'
      } else if (commitDate) {
        const daysSinceCommit = (Date.now() - commitDate.getTime()) / (1000 * 60 * 60 * 24)
        if (daysSinceCommit > STALE_THRESHOLD_DAYS) {
          status = 'stale'
        }
      }

      // Try to link to task
      const displayId = extractTaskDisplayId(ghBranch.name)
      const linkedTaskId = displayId ? taskByDisplayId.get(displayId) || null : null

      // Match author to user
      let authorUserId: string | null = null
      if (authorGithub) {
        const user = await db.query.users.findFirst({
          where: eq(users.githubUsername, authorGithub),
          columns: { id: true },
        })
        if (user) authorUserId = user.id
      }

      // Upsert branch
      const existing = await db.query.branches.findFirst({
        where: and(
          eq(branches.projectId, projectId),
          eq(branches.name, ghBranch.name)
        ),
      })

      const branchData = {
        projectId,
        name: ghBranch.name,
        sha: commitData?.sha || '',
        status,
        authorGithub,
        authorUserId,
        isDefault,
        aheadBy,
        behindBy,
        lastCommitMessage: commitMessage,
        lastCommitDate: commitDate,
        linkedTaskId,
        prNumber: pr?.number || null,
        prUrl: pr?.html_url || null,
        updatedAt: new Date(),
      }

      if (existing) {
        await db.update(branches)
          .set(branchData as any)
          .where(eq(branches.id, existing.id))
      } else {
        await db.insert(branches).values(branchData as any)
      }

      synced++
    } catch (error: any) {
      errors.push(`Branch ${ghBranch.name}: ${error.message}`)
    }
  }

  // Mark branches not seen on GitHub as deleted (if they were previously tracked)
  if (seenBranchNames.size > 0) {
    const existingBranches = await db.query.branches.findMany({
      where: and(
        eq(branches.projectId, projectId),
        ne(branches.status, 'deleted')
      ),
      columns: { id: true, name: true },
    })

    for (const existingBranch of existingBranches) {
      if (!seenBranchNames.has(existingBranch.name)) {
        await db.update(branches)
          .set({ status: 'deleted' as const, updatedAt: new Date() } as any)
          .where(eq(branches.id, existingBranch.id))
      }
    }
  }

  console.log(`[BranchSync] Synced ${synced} branches for ${owner}/${repo}`)
  return { synced, errors }
}

/**
 * Sync branches for all projects that have GitHub repos
 */
export async function syncAllBranches(): Promise<{ results: Array<{ projectId: string; projectName: string; synced: number; errors: string[] }> }> {
  const allProjects = await db.query.projects.findMany({
    where: and(
      eq(projects.status, 'active')
    ),
    columns: { id: true, name: true, githubOwner: true, githubRepo: true },
  })

  const results: Array<{ projectId: string; projectName: string; synced: number; errors: string[] }> = []

  for (const project of allProjects) {
    if (!project.githubOwner || !project.githubRepo) continue

    try {
      const result = await syncProjectBranches(project.id)
      results.push({
        projectId: project.id,
        projectName: project.name,
        ...result,
      })
    } catch (error: any) {
      results.push({
        projectId: project.id,
        projectName: project.name,
        synced: 0,
        errors: [error.message],
      })
    }
  }

  return { results }
}
