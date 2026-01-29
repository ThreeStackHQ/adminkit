import * as settings from './platformSettingsService.js'

async function getApiUrl(): Promise<string> {
  return (await settings.get('COOLIFY_API_URL')) || 'https://coolify.codevier.com/api/v1'
}

async function getToken(): Promise<string> {
  return (await settings.get('COOLIFY_API_TOKEN')) || ''
}

async function getServerId(): Promise<string> {
  return (await settings.get('COOLIFY_SERVER_ID')) || ''
}

async function getGithubAppUuid(): Promise<string> {
  return (await settings.get('COOLIFY_GITHUB_APP_UUID')) || 's80c0wc40ok8c4oco04wccwg'
}

async function buildHeaders(): Promise<Record<string, string>> {
  const token = await getToken()
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  }
}

async function coolifyFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const apiUrl = await getApiUrl()
  const hdrs = await buildHeaders()

  const res = await fetch(`${apiUrl}${path}`, {
    ...options,
    headers: { ...hdrs, ...(options.headers as Record<string, string>) },
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Coolify API error ${res.status}: ${text}`)
  }

  return res.json() as Promise<T>
}

// Create a Coolify project
export async function createProject(name: string, description?: string): Promise<{ uuid: string }> {
  return coolifyFetch('/projects', {
    method: 'POST',
    body: JSON.stringify({ name, description: description || '' }),
  })
}

// Create a PostgreSQL database
export async function createDatabase(
  projectUuid: string,
  options: {
    name: string
    dbName: string
    dbUser?: string
    dbPassword?: string
  }
): Promise<{ uuid: string }> {
  const serverId = await getServerId()

  return coolifyFetch('/databases/postgresql', {
    method: 'POST',
    body: JSON.stringify({
      project_uuid: projectUuid,
      server_uuid: serverId,
      environment_name: 'production',
      name: options.name,
      postgres_db: options.dbName,
      postgres_user: options.dbUser || 'postgres',
      postgres_password: options.dbPassword,
      is_public: false,
    }),
  })
}

// Create application from private GitHub repo (via GitHub App)
export async function createApplication(
  projectUuid: string,
  options: {
    name: string
    repository: string
    branch?: string
    buildPack?: string
    port?: number
  }
): Promise<{ uuid: string }> {
  const serverId = await getServerId()
  const githubAppUuid = await getGithubAppUuid()

  return coolifyFetch('/applications/private-github-app', {
    method: 'POST',
    body: JSON.stringify({
      project_uuid: projectUuid,
      server_uuid: serverId,
      environment_name: 'production',
      github_app_uuid: githubAppUuid,
      git_repository: options.repository,
      git_branch: options.branch || 'main',
      build_pack: options.buildPack || 'nixpacks',
      name: options.name,
      ports_exposes: String(options.port || 3000),
    }),
  })
}

// Set domain for an application
// CRITICAL: domain MUST include https:// protocol
export async function setApplicationDomain(appUuid: string, domain: string) {
  const fqdn = domain.startsWith('https://') ? domain : `https://${domain}`

  return coolifyFetch(`/applications/${appUuid}`, {
    method: 'PATCH',
    body: JSON.stringify({ fqdn }),
  })
}

// Add environment variable to application
// CRITICAL: NODE_ENV must be is_buildtime: false (runtime only)
// CRITICAL: NEXT_PUBLIC_* vars must be is_buildtime: true
export async function addEnvVariable(
  appUuid: string,
  key: string,
  value: string,
  isBuildtime: boolean = false
) {
  return coolifyFetch(`/applications/${appUuid}/envs`, {
    method: 'POST',
    body: JSON.stringify({
      key,
      value,
      is_preview: false,
      is_buildtime: isBuildtime,
    }),
  })
}

// Add multiple env variables
export async function addEnvVariables(
  appUuid: string,
  vars: { key: string; value: string; isBuildtime?: boolean }[]
) {
  // Coolify has no bulk endpoint - POST one at a time
  for (const v of vars) {
    await addEnvVariable(appUuid, v.key, v.value, v.isBuildtime || false)
  }
}

// Trigger deployment
// CRITICAL: Coolify uses GET for deploy trigger (not POST)
export async function triggerDeploy(appUuid: string) {
  const apiUrl = await getApiUrl()
  const hdrs = await buildHeaders()

  const res = await fetch(`${apiUrl}/deploy?uuid=${appUuid}`, {
    headers: hdrs,
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Deploy trigger failed ${res.status}: ${text}`)
  }

  return res.json()
}

// Get application status
export async function getApplicationStatus(appUuid: string) {
  return coolifyFetch(`/applications/${appUuid}`)
}

// Get database connection string
export async function getDatabaseConnectionString(dbUuid: string): Promise<string> {
  const db = (await coolifyFetch(`/databases/${dbUuid}`)) as any
  return `postgres://${db.postgres_user}:${db.postgres_password}@${db.uuid}:5432/${db.postgres_db}`
}

// Delete application
export async function deleteApplication(appUuid: string) {
  return coolifyFetch(`/applications/${appUuid}`, { method: 'DELETE' })
}

// Delete database
export async function deleteDatabase(dbUuid: string) {
  return coolifyFetch(`/databases/${dbUuid}`, { method: 'DELETE' })
}

// Delete project
// CRITICAL: Deletion order must be Apps → Database → wait 5s → Project
export async function deleteProject(projectUuid: string) {
  return coolifyFetch(`/projects/${projectUuid}`, { method: 'DELETE' })
}

// Full cleanup of a project (apps, db, project)
export async function fullCleanup(options: {
  frontendUuid?: string
  backendUuid?: string
  dbUuid?: string
  projectUuid?: string
}) {
  if (options.frontendUuid) {
    await deleteApplication(options.frontendUuid).catch(() => {})
  }
  if (options.backendUuid) {
    await deleteApplication(options.backendUuid).catch(() => {})
  }
  if (options.dbUuid) {
    await deleteDatabase(options.dbUuid).catch(() => {})
  }
  await new Promise((r) => setTimeout(r, 5000))
  if (options.projectUuid) {
    await deleteProject(options.projectUuid).catch(() => {})
  }
}
