import crypto from 'crypto'
import * as settings from './platformSettingsService.js'

const GITHUB_API = 'https://api.github.com'

interface CreateRepoOptions {
  name: string
  description?: string
  private?: boolean
  org?: string
  template?: string
}

interface CreateWebhookOptions {
  owner: string
  repo: string
  webhookUrl: string
  secret: string
  events?: string[]
}

// Generate JWT for GitHub App authentication
function generateJwt(appId: string, privateKey: string): string {
  const now = Math.floor(Date.now() / 1000)
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url')
  const payload = Buffer.from(
    JSON.stringify({
      iat: now - 60,
      exp: now + 600,
      iss: appId,
    })
  ).toString('base64url')

  const signature = crypto
    .createSign('RSA-SHA256')
    .update(`${header}.${payload}`)
    .sign(privateKey, 'base64url')

  return `${header}.${payload}.${signature}`
}

// Get installation access token from GitHub App
async function getInstallationToken(appId: string, privateKey: string, org: string): Promise<string> {
  const jwt = generateJwt(appId, privateKey)

  const installationsRes = await fetch(`${GITHUB_API}/app/installations`, {
    headers: {
      Authorization: `Bearer ${jwt}`,
      Accept: 'application/vnd.github+json',
    },
  })

  if (!installationsRes.ok) {
    throw new Error(`Failed to get installations: ${installationsRes.status}`)
  }

  const installations = (await installationsRes.json()) as any[]
  const installation = installations.find(
    (i: any) => i.account?.login?.toLowerCase() === org.toLowerCase()
  )

  if (!installation) {
    throw new Error(`No installation found for org: ${org}`)
  }

  const tokenRes = await fetch(
    `${GITHUB_API}/app/installations/${installation.id}/access_tokens`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jwt}`,
        Accept: 'application/vnd.github+json',
      },
    }
  )

  if (!tokenRes.ok) {
    throw new Error(`Failed to get installation token: ${tokenRes.status}`)
  }

  const tokenData = (await tokenRes.json()) as any
  return tokenData.token
}

async function getAuth(): Promise<{ token: string; org: string }> {
  const orgToken = await settings.get('GITHUB_ORG_TOKEN')
  const org = (await settings.get('GITHUB_ORG')) || 'CodeVier'

  if (!orgToken) {
    throw new Error('GITHUB_ORG_TOKEN is required. Configure it in Settings → Integrations.')
  }

  return { token: orgToken, org }
}

// Create a new GitHub repository
export async function createRepository(options: CreateRepoOptions) {
  const { token, org } = await getAuth()
  const targetOrg = options.org || org

  const res = await fetch(`${GITHUB_API}/orgs/${targetOrg}/repos`, {
    method: 'POST',
    headers: {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: options.name,
      description: options.description || '',
      private: options.private !== false,
      auto_init: true,
    }),
  })

  if (!res.ok) {
    const error = (await res.json()) as any
    throw new Error(`GitHub repo creation failed: ${error.message || res.status}`)
  }

  return (await res.json()) as any
}

// Create a repository from template
export async function createRepoFromTemplate(
  templateOwner: string,
  templateRepo: string,
  options: CreateRepoOptions
) {
  const { token, org } = await getAuth()
  const targetOrg = options.org || org

  const res = await fetch(
    `${GITHUB_API}/repos/${templateOwner}/${templateRepo}/generate`,
    {
      method: 'POST',
      headers: {
        Authorization: `token ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        owner: targetOrg,
        name: options.name,
        description: options.description || '',
        private: options.private !== false,
      }),
    }
  )

  if (!res.ok) {
    const error = (await res.json()) as any
    throw new Error(`Template repo creation failed: ${error.message || res.status}`)
  }

  return (await res.json()) as any
}

// Setup webhook on a repository
export async function createWebhook(options: CreateWebhookOptions) {
  const { token } = await getAuth()

  const res = await fetch(
    `${GITHUB_API}/repos/${options.owner}/${options.repo}/hooks`,
    {
      method: 'POST',
      headers: {
        Authorization: `token ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        config: {
          url: options.webhookUrl,
          secret: options.secret,
          content_type: 'json',
          insecure_ssl: '0',
        },
        events: options.events || ['issues', 'milestone', 'pull_request', 'push'],
        active: true,
      }),
    }
  )

  if (!res.ok) {
    const error = (await res.json()) as any
    throw new Error(`Webhook creation failed: ${error.message || res.status}`)
  }

  return (await res.json()) as any
}

// Create a GitHub milestone (for epic sync)
export async function createMilestone(
  owner: string,
  repo: string,
  title: string,
  description?: string
) {
  const { token } = await getAuth()

  const res = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/milestones`, {
    method: 'POST',
    headers: {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title, description }),
  })

  if (!res.ok) {
    const error = (await res.json()) as any
    throw new Error(`Milestone creation failed: ${error.message || res.status}`)
  }

  return (await res.json()) as any
}

// Create a GitHub issue (for task sync)
export async function createIssue(
  owner: string,
  repo: string,
  title: string,
  body?: string,
  milestoneNumber?: number
) {
  const { token } = await getAuth()

  const res = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/issues`, {
    method: 'POST',
    headers: {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title,
      body,
      ...(milestoneNumber ? { milestone: milestoneNumber } : {}),
    }),
  })

  if (!res.ok) {
    const error = (await res.json()) as any
    throw new Error(`Issue creation failed: ${error.message || res.status}`)
  }

  return (await res.json()) as any
}

// Close a GitHub issue
export async function closeIssue(owner: string, repo: string, issueNumber: number) {
  const { token } = await getAuth()

  const res = await fetch(
    `${GITHUB_API}/repos/${owner}/${repo}/issues/${issueNumber}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `token ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ state: 'closed' }),
    }
  )

  if (!res.ok) {
    const error = (await res.json()) as any
    throw new Error(`Issue close failed: ${error.message || res.status}`)
  }

  return (await res.json()) as any
}

// Update a GitHub issue
export async function updateIssue(
  owner: string,
  repo: string,
  issueNumber: number,
  title: string,
  body?: string,
  milestoneNumber?: number | null
) {
  const { token } = await getAuth()

  const payload: any = { title }
  if (body !== undefined) payload.body = body
  if (milestoneNumber !== undefined) payload.milestone = milestoneNumber

  const res = await fetch(
    `${GITHUB_API}/repos/${owner}/${repo}/issues/${issueNumber}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `token ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  )

  if (!res.ok) {
    const error = (await res.json()) as any
    throw new Error(`Issue update failed: ${error.message || res.status}`)
  }

  return (await res.json()) as any
}

// Reopen a GitHub issue
export async function reopenIssue(owner: string, repo: string, issueNumber: number) {
  const { token } = await getAuth()

  const res = await fetch(
    `${GITHUB_API}/repos/${owner}/${repo}/issues/${issueNumber}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `token ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ state: 'open' }),
    }
  )

  if (!res.ok) {
    const error = (await res.json()) as any
    throw new Error(`Issue reopen failed: ${error.message || res.status}`)
  }

  return (await res.json()) as any
}

// Update a GitHub milestone
export async function updateMilestone(
  owner: string,
  repo: string,
  milestoneNumber: number,
  title: string,
  description?: string,
  state?: 'open' | 'closed'
) {
  const { token } = await getAuth()

  const payload: any = { title }
  if (description !== undefined) payload.description = description
  if (state) payload.state = state

  const res = await fetch(
    `${GITHUB_API}/repos/${owner}/${repo}/milestones/${milestoneNumber}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `token ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  )

  if (!res.ok) {
    const error = (await res.json()) as any
    throw new Error(`Milestone update failed: ${error.message || res.status}`)
  }

  return (await res.json()) as any
}

// Delete a repository (careful!)
export async function deleteRepository(owner: string, repo: string) {
  const { token } = await getAuth()

  const res = await fetch(`${GITHUB_API}/repos/${owner}/${repo}`, {
    method: 'DELETE',
    headers: {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github+json',
    },
  })

  if (!res.ok && res.status !== 404) {
    throw new Error(`Repo deletion failed: ${res.status}`)
  }

  return { deleted: true }
}

// Post a comment on a PR (via issues API)
export async function postPRComment(owner: string, repo: string, prNumber: number, body: string) {
  const { token } = await getAuth()

  const res = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/issues/${prNumber}/comments`, {
    method: 'POST',
    headers: {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ body }),
  })

  if (!res.ok) {
    const error = (await res.json()) as any
    throw new Error(`PR comment failed: ${error.message || res.status}`)
  }

  return (await res.json()) as any
}
