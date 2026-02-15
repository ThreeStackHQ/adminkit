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
import { handleReviewAction } from './prLifecycle.js'

/**
 * GitHub API base URL for all API requests
 */
const GITHUB_API = 'https://api.github.com'

/**
 * Maximum diff size in bytes (50KB) to prevent token limit issues when sending to Quint
 */
const MAX_DIFF_SIZE = 50 * 1024

/**
 * Rate limit cooldown period in milliseconds (5 minutes) between reviews for the same PR
 * Applies only to synchronize events to prevent overwhelming the system on rapid pushes
 */
const RATE_LIMIT_MS = 5 * 60 * 1000

/**
 * In-memory rate limit tracker mapping PR keys to last review timestamps
 * @example "CodeVier/OpsHub#123" -> 1706543210000
 */
const reviewTimestamps = new Map<string, number>()

/**
 * Represents an inline code review comment on a specific file and line
 */
interface InlineComment {
  /** Relative path to the file from repository root */
  path: string
  /** Line number in the file where the comment applies */
  line: number
  /** Review comment text/feedback for this line */
  body: string
}

/**
 * Structured review response format from Quint with inline comments support
 */
interface StructuredReview {
  /** Overall review summary (2-3 sentences) */
  summary: string
  /** Rating category determining GitHub review event (APPROVE/REQUEST_CHANGES/COMMENT) */
  rating: 'looks_good' | 'suggestions' | 'issues_found'
  /** Array of inline comments on specific files/lines */
  comments: InlineComment[]
}

/**
 * GitHub webhook payload structure for pull request events
 */
interface PRPayload {
  /** Webhook action type (opened, synchronize, reopened, etc.) */
  action: string
  /** PR number (deprecated field, use pull_request.number instead) */
  number: number
  /** Pull request details */
  pull_request: {
    /** PR number */
    number: number
    /** PR title */
    title: string
    /** PR description/body (may be null) */
    body: string | null
    /** Whether this is a draft PR */
    draft: boolean
    /** PR author information */
    user: { login: string }
    /** GitHub web URL for the PR */
    html_url: string
    /** Head commit SHA */
    head: { sha: string }
    /** PR labels */
    labels: Array<{ name: string }>
  }
  /** Repository information */
  repository: {
    /** Repository name (without owner) */
    name: string
    /** Full repository name (owner/repo) */
    full_name: string
    /** Repository owner information */
    owner: { login: string }
  }
}

/**
 * Check if PR review feature is enabled via environment variable.
 * 
 * @returns True if PR_REVIEW_ENABLED is not explicitly set to 'false' or '0'
 */
function isEnabled(): boolean {
  const env = process.env.PR_REVIEW_ENABLED
  // Default to true unless explicitly disabled
  return env !== 'false' && env !== '0'
}

/**
 * Get GitHub authentication token from database settings or environment variables.
 * Prefers GITHUB_ORG_TOKEN from database settings, falls back to env vars.
 * 
 * @returns GitHub personal access token with repo permissions
 * @throws {Error} If no token is available in either DB settings or environment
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
 * Check if a PR has exceeded the rate limit for reviews.
 * Used to prevent spamming reviews on synchronize events (rapid pushes).
 * 
 * @param prKey - Unique PR identifier (format: "owner/repo#number")
 * @returns True if review is allowed (no recent review or cooldown expired)
 */
function checkRateLimit(prKey: string): boolean {
  const lastReview = reviewTimestamps.get(prKey)
  if (!lastReview) return true
  return Date.now() - lastReview >= RATE_LIMIT_MS
}

/**
 * Record that a review was performed for rate limiting purposes.
 * Also cleans up old entries (older than 1 hour) to prevent memory leaks.
 * 
 * @param prKey - Unique PR identifier (format: "owner/repo#number")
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
 * Extract overall rating from review text based on emoji markers.
 * 
 * @param reviewText - The full review text from Quint
 * @returns Rating string ('looks_good' | 'suggestions' | 'issues_found') or null if no rating found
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
 * 
 * @param response - Raw response string from Quint
 * @returns Structured review object with summary, rating, and inline comments
 * 
 * @example
 * const review = parseReviewResponse('{"summary": "...", "rating": "looks_good", "comments": []}');
 * // Returns: { summary: "...", rating: "looks_good", comments: [] }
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
 * Find the OpsHub project ID for a given GitHub repository.
 * Matches by repository name (without owner).
 * 
 * @param repoFullName - Full repository name (format: "owner/repo")
 * @returns Project ID if found, null otherwise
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
 * Store a completed review in the pr_reviews database table.
 * Links the review to a project if found, and stores the GitHub comment ID.
 * 
 * @param pr - Pull request object from webhook payload
 * @param repoFullName - Full repository name (owner/repo)
 * @param reviewText - The review text from Quint
 * @param githubCommentId - Optional GitHub review ID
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
 * Main entry point for PR review flow.
 * Called from the GitHub webhook handler when a PR is opened or updated.
 * 
 * Performs the full review pipeline:
 * 1. Validates guards (enabled, not draft, not rate limited)
 * 2. Fetches PR diff from GitHub
 * 3. Sends to Quint for review
 * 4. Posts review as GitHub PR review (APPROVE/REQUEST_CHANGES/COMMENT)
 * 5. Stores in database
 * 6. Notifies team members
 * 
 * @param payload - GitHub webhook payload for pull_request event
 * 
 * @example
 * // Called from webhook handler:
 * await handlePRForReview(webhookPayload);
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

    // If issues found on QuintBot's own PR, trigger fix flow directly
    // (GitHub won't fire a changes_requested webhook since we had to post as COMMENT)
    if (structuredReview.rating === 'issues_found' && (pr.user.login === 'QuintBot' || pr.user.login === 'codevier-bot')) {
      console.log(`[PRReview] Issues found on QuintBot PR #${prNumber} — triggering fix flow directly`)
      // Fetch branch ref from GitHub (not available in our webhook payload type)
      const token = await getGitHubToken()
      const prDetail = await fetch(`${GITHUB_API}/repos/${owner}/${repoName}/pulls/${prNumber}`, {
        headers: { Authorization: `token ${token}`, Accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(10000),
      }).then(r => r.json()).catch(() => null) as any

      handleReviewAction({
        review: { state: 'changes_requested', user: { login: 'QuintReview' }, body: structuredReview.summary },
        pull_request: { number: prNumber, title: pr.title, user: { login: pr.user.login }, html_url: pr.html_url, head: { ref: prDetail?.head?.ref || '' } },
        repository: { full_name: repo.full_name, name: repoName, owner: { login: owner } },
      }).catch((err: any) => {
        console.error(`[PRReview] Fix flow trigger failed:`, err.message)
      })
    }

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
 * Fetch the diff/changed files for a PR from GitHub API.
 * Returns a formatted string with file summaries and patches, truncated to MAX_DIFF_SIZE.
 * 
 * @param owner - Repository owner (organization or user)
 * @param repo - Repository name
 * @param prNumber - Pull request number
 * @returns Formatted diff string with file changes
 * @throws {Error} If GitHub API request fails or returns non-OK status
 * 
 * @example
 * const diff = await fetchPRDiff('CodeVier', 'OpsHub', 123);
 * // Returns:
 * // ### Changed files (2):
 * // - src/file.ts (modified: +10 -5)
 * // 
 * // ### src/file.ts
 * // ```diff
 * // @@ ... @@
 * // + added line
 * // - removed line
 * // ```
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
 * Build the review prompt for Quint with PR details, diff, and guardrail instructions.
 * Instructs Quint to load current guardrails via mcporter and output structured JSON.
 * 
 * @param pr - Pull request object from webhook payload
 * @param repo - Repository object from webhook payload
 * @param diff - Formatted diff string from fetchPRDiff
 * @returns Complete review prompt string ready to send to Quint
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

Before reviewing this PR, you MUST load the current CodeVier guardrails using the get_relevant_guardrails tool:

get_relevant_guardrails task="code review for ${pr.title}"

This is MANDATORY. Do not skip this step. The guardrails contain TypeScript, security, API design rules that you must check against.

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
 * Format structured review for database storage.
 * Combines summary and inline comments into a single readable text string.
 * 
 * @param review - Structured review object from parseReviewResponse
 * @returns Formatted review text with summary and inline comments section
 * 
 * @example
 * const formatted = formatReviewForStorage({
 *   summary: "Looks good!",
 *   rating: "looks_good",
 *   comments: [{ path: "src/file.ts", line: 42, body: "Nice fix!" }]
 * });
 * // Returns:
 * // Looks good!
 * //
 * // ### Inline Comments
 * //
 * // **src/file.ts:42**
 * // Nice fix!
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
 * Post a GitHub PR review using the Pull Request Review API.
 * Creates an actual review (APPROVE/REQUEST_CHANGES/COMMENT) with inline comments
 * rather than just posting a comment.
 * 
 * @param owner - Repository owner
 * @param repo - Repository name
 * @param prNumber - Pull request number
 * @param review - Structured review object with summary, rating, and inline comments
 * @returns GitHub review ID as string, or undefined if posting failed
 * @throws {Error} If GitHub API request fails
 * 
 * @example
 * const reviewId = await postGitHubReview('CodeVier', 'OpsHub', 123, {
 *   summary: "Looks good!",
 *   rating: "looks_good",
 *   comments: []
 * });
 * // Returns: "12345678" (GitHub review ID)
 */
async function postGitHubReview(
  owner: string,
  repo: string,
  prNumber: number,
  review: StructuredReview
): Promise<string | undefined> {
  const token = await getGitHubToken()

  // Fetch PR details to get the head commit SHA and author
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

  const prData = await prRes.json() as { head: { sha: string }; user: { login: string } }
  const commitSha = prData.head.sha
  const prAuthor = prData.user?.login

  // Determine review event based on rating
  let event: 'APPROVE' | 'REQUEST_CHANGES' | 'COMMENT'
  if (review.rating === 'looks_good') {
    event = 'APPROVE'
  } else if (review.rating === 'issues_found') {
    event = 'REQUEST_CHANGES'
  } else {
    event = 'COMMENT'
  }

  // GitHub blocks REQUEST_CHANGES and APPROVE on your own PR — downgrade to COMMENT
  if ((event === 'REQUEST_CHANGES' || event === 'APPROVE') && (prAuthor === 'QuintBot' || prAuthor === 'codevier-bot')) {
    console.log(`[PRReview] Downgrading ${event} to COMMENT (can't review own PR by ${prAuthor})`)
    event = 'COMMENT'
  }

  // Build review body with summary
  const reviewBody = `## 🤖 Quint Review\n\n${review.summary}\n\n---\n<sub>Automated review by Quint • CodeVier OpsHub</sub>`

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
 * Notify all OpsHub team members about a completed PR review.
 * The PR author receives a personalized message; other team members get an info notification.
 * Quint (the reviewer) is excluded from notifications.
 * 
 * @param githubUsername - GitHub username of the PR author
 * @param prNumber - Pull request number
 * @param prTitle - Pull request title
 * @param repoFullName - Full repository name (owner/repo)
 * @param prUrl - GitHub web URL for the PR
 * 
 * @example
 * await notifyPRAuthor('john-doe', 123, 'Add feature X', 'CodeVier/OpsHub', 'https://github.com/...');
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
