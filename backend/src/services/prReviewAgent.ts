/**
 * PR Review Agent — Quint automatically reviews pull requests.
 *
 * When a PR is opened or updated (synchronize), this service:
 * 1. Fetches the PR diff via GitHub API
 * 2. Sends the diff to Quint for review via the gateway WebSocket
 * 3. Posts the review as a GitHub PR comment with inline comments
 * 4. Stores the review in the pr_reviews table
 * 5. Notifies the PR author via OpsHub notifications
 *
 * Environment variables:
 * - PR_REVIEW_ENABLED — enable/disable auto-review (default: true)
 * - GITHUB_TOKEN — fallback token for GitHub API access (prefers DB setting GITHUB_ORG_TOKEN)
 */

import { sendToQuint } from '../routes/chat.js'
import { setQuintStatus, setQuintStatusWithReset } from './quintStatus.js'
import { db, notifications, users, prReviews, projects } from '../db/index.js'
import { eq } from 'drizzle-orm'
import * as settings from './platformSettingsService.js'

const GITHUB_API = 'https://api.github.com'
const MAX_DIFF_SIZE = 50 * 1024 // 50KB max diff to avoid token limits
const RATE_LIMIT_MS = 5 * 60 * 1000 // 5 minutes between reviews per PR

// In-memory rate limit tracker: PR key → last review timestamp
const reviewTimestamps = new Map<string, number>()

// TypeScript interfaces for structured review response
interface InlineComment {
  path: string
  line: number
  body: string
}

interface StructuredReview {
  summary: string
  rating: 'looks_good' | 'suggestions' | 'issues_found'
  comments: InlineComment[]
}

interface PRPayload {
  action: string
  number: number
  pull_request: {
    number: number
    title: string
    body: string | null
    draft: boolean
    user: { login: string }
    html_url: string
    head: { sha: string }
    labels: Array<{ name: string }>
  }
  repository: {
    name: string
    full_name: string
    owner: { login: string }
  }
}

/**
 * Check if PR review is enabled.
 */
function isEnabled(): boolean {
  const env = process.env.PR_REVIEW_ENABLED
  // Default to true unless explicitly disabled
  return env !== 'false' && env !== '0'
}

/**
 * Get GitHub auth token. Prefers DB setting, falls back to env var.
 */
async function getGitHubToken(): Promise<string> {
  // Try DB setting first (same as githubService.ts)
  try {
    const orgToken = await settings.get('GITHUB_ORG_TOKEN')
    if (orgToken) return orgToken
  } catch {
    // DB might not be ready
  }

  // Fallback to env var
  const envToken = process.env.GITHUB_TOKEN || process.env.GITHUB_ORG_TOKEN
  if (envToken) return envToken

  throw new Error('No GitHub token available. Set GITHUB_ORG_TOKEN in Settings or GITHUB_TOKEN env var.')
}

/**
 * Check rate limit for a given PR. Returns true if review is allowed.
 */
function checkRateLimit(prKey: string): boolean {
  const lastReview = reviewTimestamps.get(prKey)
  if (!lastReview) return true
  return Date.now() - lastReview >= RATE_LIMIT_MS
}

/**
 * Record that a review was performed for rate limiting.
 */
function recordReview(prKey: string): void {
  reviewTimestamps.set(prKey, Date.now())

  // Clean up old entries (older than 1 hour)
  const oneHourAgo = Date.now() - 60 * 60 * 1000
  for (const [key, ts] of reviewTimestamps) {
    if (ts < oneHourAgo) reviewTimestamps.delete(key)
  }
}

/**
 * Extract rating from review text based on emoji at the beginning.
 * Returns 'looks_good', 'suggestions', 'issues_found', or null.
 */
function extractRating(reviewText: string): string | null {
  // Strip markdown heading prefixes (## ) before checking emoji
  const trimmed = reviewText.trim().replace(/^#+\s*/, '')
  if (trimmed.startsWith('✅') || reviewText.includes('✅'))
    return 'looks_good'
  if (trimmed.startsWith('⚠️') || reviewText.includes('⚠️'))
    return 'suggestions'
  if (trimmed.startsWith('❌') || reviewText.includes('❌'))
    return 'issues_found'
  return null
}

/**
 * Parse structured JSON review response from Quint.
 * Falls back to legacy plain-text format if JSON parsing fails.
 */
function parseReviewResponse(response: string): StructuredReview {
  try {
    // Try to extract JSON from response (in case it's wrapped in markdown)
    const jsonMatch = response.match(/\{[\s\S]*"summary"[\s\S]*\}/)
    const jsonStr = jsonMatch ? jsonMatch[0] : response.trim()
    
    const parsed = JSON.parse(jsonStr)
    
    // Validate structure
    if (!parsed.summary || !parsed.rating || !Array.isArray(parsed.comments)) {
      throw new Error('Invalid review structure')
    }

    // Validate rating values
    if (!['looks_good', 'suggestions', 'issues_found'].includes(parsed.rating)) {
      throw new Error(`Invalid rating: ${parsed.rating}`)
    }

    // Validate inline comments
    for (const comment of parsed.comments) {
      if (!comment.path || typeof comment.line !== 'number' || !comment.body) {
        throw new Error('Invalid comment structure')
      }
    }

    return parsed as StructuredReview
  } catch (error: any) {
    // Fallback: treat entire response as summary with no inline comments
    console.warn(`[PRReview] Failed to parse JSON response, using fallback: ${error.message}`)
    
    return {
      summary: response,
      rating: extractRating(response) as any || 'suggestions',
      comments: []
    }
  }
}

/**
 * Try to find the project_id for a given repo full_name.
 */
async function findProjectId(repoFullName: string): Promise<string | null> {
  try {
    const parts = repoFullName.split('/')
    if (parts.length !== 2) return null
    const [owner, repo] = parts

    const project = await db.query.projects.findFirst({
      where: eq(projects.githubRepo, repo),
      columns: { id: true },
    })

    return project?.id || null
  } catch {
    return null
  }
}

/**
 * Store a review in the pr_reviews table.
 */
async function storeReview(
  pr: PRPayload['pull_request'],
  repoFullName: string,
  reviewText: string,
  githubCommentId?: string
): Promise<void> {
  try {
    const rating = extractRating(reviewText)
    const projectId = await findProjectId(repoFullName)

    await db.insert(prReviews).values({
      prNumber: pr.number,
      prTitle: pr.title,
      prAuthor: pr.user.login,
      prUrl: pr.html_url,
      repoFullName,
      reviewText,
      rating,
      projectId,
      githubCommentId: githubCommentId || null,
    } as any)

    console.log(`[PRReview] Stored review in DB for ${repoFullName}#${pr.number} (rating: ${rating})`)
  } catch (error: any) {
    // Don't fail the review if DB storage fails
    console.error(`[PRReview] Failed to store review in DB:`, error.message)
  }
}

/**
 * Main entry point — called from the GitHub webhook handler.
 * Handles the full review flow: fetch diff → Quint review → post comment → store → notify.
 */
export async function handlePRForReview(payload: PRPayload): Promise<void> {
  const { action, pull_request: pr, repository: repo } = payload
  const prNumber = pr.number
  const owner = repo.owner.login
  const repoName = repo.name
  const prKey = `${repo.full_name}#${prNumber}`

  // Guard: feature enabled?
  if (!isEnabled()) {
    console.log(`[PRReview] Disabled — skipping ${prKey}`)
    return
  }

  // Guard: don't review draft PRs
  if (pr.draft) {
    console.log(`[PRReview] Draft PR — skipping ${prKey}`)
    return
  }

  // Guard: skip if PR has 'skip-review' label
  if (pr.labels?.some(l => l.name.toLowerCase() === 'skip-review')) {
    console.log(`[PRReview] Has skip-review label — skipping ${prKey}`)
    return
  }

  // Guard: rate limit for synchronize events
  // Synchronize events fire on every push to the PR branch. To avoid overwhelming
  // Quint and GitHub API with duplicate reviews, we enforce a cooldown period.
  if (action === 'synchronize' && !checkRateLimit(prKey)) {
    console.log(`[PRReview] Rate limited — skipping ${prKey}`)
    return
  }

  console.log(`[PRReview] Starting review for ${prKey} (action: ${action})`)

  try {
    // Step 1: Fetch the PR diff
    const diff = await fetchPRDiff(owner, repoName, prNumber)
    if (!diff || diff.trim().length === 0) {
      console.log(`[PRReview] No diff found for ${prKey}`)
      return
    }

    // Step 2: Build review prompt and send to Quint
    const reviewPrompt = buildReviewPrompt(pr, repo, diff)
    const sessionKey = `agent:main:pr-review:${prNumber}`

    // Track Quint status: reviewing
    setQuintStatus({
      status: 'reviewing',
      platform: null,
      activity: `Reviewing PR #${prNumber}: ${pr.title}`,
    })

    console.log(`[PRReview] Sending to Quint (${reviewPrompt.length} chars)...`)
    const rawResponse = await sendToQuint(reviewPrompt, sessionKey)

    if (!rawResponse || rawResponse.trim().length === 0) {
      console.error(`[PRReview] Empty response from Quint for ${prKey}`)
      return
    }

    // Parse structured response
    const structuredReview = parseReviewResponse(rawResponse)
    console.log(`[PRReview] Got review (rating: ${structuredReview.rating}, ${structuredReview.comments.length} inline comments), posting to GitHub...`)

    // Step 3: Post review as actual GitHub PR review with inline comments
    const reviewId = await postGitHubReview(owner, repoName, prNumber, structuredReview)

    // Step 4: Store review in database (store the full summary + inline comments)
    const fullReviewText = formatReviewForStorage(structuredReview)
    await storeReview(pr, repo.full_name, fullReviewText, reviewId)

    // Step 5: Notify PR author in OpsHub
    await notifyPRAuthor(pr.user.login, prNumber, pr.title, repo.full_name, pr.html_url)

    // Record for rate limiting
    recordReview(prKey)

    // Reset status after review
    setQuintStatusWithReset({
      status: 'chatting',
      platform: null,
      activity: `Review posted on PR #${prNumber}`,
    }, 10_000)

    console.log(`[PRReview] ✅ Review complete for ${prKey}`)
  } catch (error: any) {
    console.error(`[PRReview] ❌ Failed to review ${prKey}:`, error.message)
  }
}

/**
 * Fetch the PR diff/files via GitHub API.
 * Returns a formatted diff string, truncated to MAX_DIFF_SIZE.
 */
async function fetchPRDiff(owner: string, repo: string, prNumber: number): Promise<string> {
  const token = await getGitHubToken()

  const res = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/pulls/${prNumber}/files`, {
    headers: {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github+json',
    },
    signal: AbortSignal.timeout(15000),
  })

  if (!res.ok) {
    throw new Error(`GitHub API returned ${res.status}: ${await res.text()}`)
  }

  const files = (await res.json()) as Array<{
    filename: string
    status: string
    additions: number
    deletions: number
    changes: number
    patch?: string
  }>

  // Build a readable diff summary
  let diff = ''
  let totalSize = 0

  // First: file summary
  diff += `### Changed files (${files.length}):\n`
  for (const file of files) {
    diff += `- ${file.filename} (${file.status}: +${file.additions} -${file.deletions})\n`
  }
  diff += '\n'

  // Then: patches for each file
  for (const file of files) {
    if (!file.patch) continue

    const fileHeader = `\n### ${file.filename}\n\`\`\`diff\n`
    const fileFooter = '\n```\n'
    const patchBlock = fileHeader + file.patch + fileFooter

    // Check if adding this would exceed the limit
    if (totalSize + patchBlock.length > MAX_DIFF_SIZE) {
      // Try to include a truncated version
      const remaining = MAX_DIFF_SIZE - totalSize - fileHeader.length - fileFooter.length - 50
      if (remaining > 200) {
        diff += fileHeader + file.patch.substring(0, remaining) + '\n... (truncated)' + fileFooter
      } else {
        diff += `\n### ${file.filename}\n(diff truncated — file too large)\n`
      }
      diff += `\n... (remaining files truncated to stay within size limit)\n`
      break
    }

    diff += patchBlock
    totalSize += patchBlock.length
  }

  return diff
}

/**
 * Build the review prompt for Quint.
 * Includes CodeVier guardrails for consistent code quality.
 * Instructs Quint to output structured JSON with inline comments.
 */
function buildReviewPrompt(
  pr: PRPayload['pull_request'],
  repo: PRPayload['repository'],
  diff: string
): string {
  return `You are reviewing a Pull Request for the CodeVier team. Be a helpful, thorough code reviewer.

## PR Details
- **Repository:** ${repo.full_name}
- **PR #${pr.number}:** ${pr.title}
- **Author:** ${pr.user.login}
- **URL:** ${pr.html_url}

### Description
${pr.body || '_No description provided._'}

## Diff
\`\`\`diff
${diff}
\`\`\`

## IMPORTANT: Load Guardrails First!

Before reviewing this PR, you MUST load the current CodeVier guardrails via mcporter:

\`\`\`bash
mcporter call codevier.get_relevant_guardrails task="code review for PR"
\`\`\`

This ensures you have the latest guardrails (TypeScript, security, API design, etc.) rather than outdated rules.

## Review Instructions

After loading guardrails, review the diff against them. Focus on:
1. **Guardrail violations** — TypeScript errors, security issues, architecture violations
2. **Bugs** — logic errors, null safety, race conditions
3. **Performance** — N+1 queries, unnecessary re-renders
4. **Missing validation** — unvalidated inputs, missing error handling

## CRITICAL: Response Format

You MUST respond with VALID JSON in this EXACT format (no markdown, no code blocks, ONLY the JSON object):

{
  "summary": "Brief overall assessment (2-3 sentences)",
  "rating": "looks_good" | "suggestions" | "issues_found",
  "comments": [
    {
      "path": "src/example.ts",
      "line": 42,
      "body": "Specific issue or suggestion for this line"
    }
  ]
}

**Rules:**
- **summary**: Overall assessment with rating emoji (✅/⚠️/❌) at the start
- **rating**: MUST be exactly "looks_good", "suggestions", or "issues_found"
- **comments**: Array of inline comments. Each comment MUST have:
  - **path**: Exact file path from the diff (e.g., "src/services/auth.ts")
  - **line**: Exact line number from the diff (the number after the + or - in the diff hunk)
  - **body**: Clear, actionable feedback for that specific line
- If the PR is clean, use an empty comments array: \`"comments": []\`
- Be concise. Focus on what matters. Don't invent issues if the PR is clean.

**IMPORTANT: Output ONLY the JSON object. No markdown, no code blocks, no extra text.**

Example output:
{
  "summary": "✅ Looks good! Clean implementation following guardrails. Minor suggestion for error handling.",
  "rating": "suggestions",
  "comments": [
    {
      "path": "src/auth.ts",
      "line": 42,
      "body": "Consider adding null check here for edge case when user is not found."
    }
  ]
}

**Always respond in English.**`
}

/**
 * Format structured review for database storage (combines summary + inline comments).
 */
function formatReviewForStorage(review: StructuredReview): string {
  let text = review.summary

  if (review.comments.length > 0) {
    text += '\n\n### Inline Comments\n'
    for (const comment of review.comments) {
      text += `\n**${comment.path}:${comment.line}**\n${comment.body}\n`
    }
  }

  return text
}

/**
 * Post a GitHub PR review with inline comments.
 * Uses the Pull Request Review API to submit an actual APPROVE/REQUEST_CHANGES/COMMENT review
 * with inline comments on specific lines.
 */
async function postGitHubReview(
  owner: string,
  repo: string,
  prNumber: number,
  review: StructuredReview
): Promise<string | undefined> {
  const token = await getGitHubToken()

  // Determine review event based on rating
  let event: 'APPROVE' | 'REQUEST_CHANGES' | 'COMMENT'
  if (review.rating === 'looks_good') {
    event = 'APPROVE'
  } else if (review.rating === 'issues_found') {
    event = 'REQUEST_CHANGES'
  } else {
    // 'suggestions' or unknown → just comment (doesn't block merge)
    event = 'COMMENT'
  }

  // Build review body with summary
  const reviewBody = `## 🤖 Quint Review\n\n${review.summary}\n\n---\n<sub>Automated review by Quint • CodeVier OpsHub</sub>`

  // Fetch PR details to get the head commit SHA (required for inline comments)
  const prRes = await fetch(
    `${GITHUB_API}/repos/${owner}/${repo}/pulls/${prNumber}`,
    {
      headers: {
        Authorization: `token ${token}`,
        Accept: 'application/vnd.github+json',
      },
      signal: AbortSignal.timeout(10000),
    }
  )

  if (!prRes.ok) {
    throw new Error(`Failed to fetch PR details: ${prRes.status}`)
  }

  const prData = await prRes.json() as { head: { sha: string } }
  const commitSha = prData.head.sha

  // Build inline comments array for GitHub API
  const comments = review.comments.map(comment => ({
    path: comment.path,
    line: comment.line,
    body: comment.body,
  }))

  // Post review with inline comments
  const reviewPayload: any = {
    body: reviewBody,
    event: event,
    commit_id: commitSha,
  }

  // Only include comments array if there are inline comments
  if (comments.length > 0) {
    reviewPayload.comments = comments
  }

  const res = await fetch(
    `${GITHUB_API}/repos/${owner}/${repo}/pulls/${prNumber}/reviews`,
    {
      method: 'POST',
      headers: {
        Authorization: `token ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(reviewPayload),
      signal: AbortSignal.timeout(10000),
    }
  )

  if (!res.ok) {
    const errorBody = await res.text()
    throw new Error(`Failed to post GitHub review: ${res.status} ${errorBody}`)
  }

  const reviewData = await res.json() as { id: number }
  const commentInfo = comments.length > 0 ? ` with ${comments.length} inline comments` : ''
  console.log(`[PRReview] Posted ${event} review${commentInfo} on ${owner}/${repo}#${prNumber} (review ID: ${reviewData.id})`)
  return String(reviewData.id)
}

/**
 * Notify the PR author AND all team members in OpsHub about a completed review.
 * The PR author gets a personalized message; other team members get an info notification.
 * Quint (the reviewer) is excluded from notifications.
 */
async function notifyPRAuthor(
  githubUsername: string,
  prNumber: number,
  prTitle: string,
  repoFullName: string,
  prUrl: string
): Promise<void> {
  try {
    const QUINT_USER_ID = process.env.QUINT_USER_ID || 'a831cd23-d448-4989-afed-f9b7688a2056'

    // Find PR author by GitHub username
    const prAuthor = await db.query.users.findFirst({
      where: eq(users.githubUsername, githubUsername),
    })

    // Get all team members
    const allUsers = await db.query.users.findMany()

    for (const user of allUsers) {
      // Skip Quint (the reviewer)
      if (user.id === QUINT_USER_ID) continue

      const isAuthor = prAuthor && user.id === prAuthor.id
      await db.insert(notifications).values({
        userId: user.id,
        title: `PR Review: #${prNumber} ${prTitle}`,
        message: isAuthor
          ? `Quint has reviewed your PR #${prNumber} in ${repoFullName}. Check the GitHub comment for details.`
          : `Quint reviewed PR #${prNumber} "${prTitle}" in ${repoFullName}.`,
        type: 'info',
        source: 'pr-review',
        sourceUrl: prUrl,
      } as any)

      console.log(`[PRReview] Notified ${user.name || user.email} about PR #${prNumber}`)
    }
  } catch (error: any) {
    // Don't fail the review if notification fails
    console.error(`[PRReview] Failed to notify team about PR review:`, error.message)
  }
}
