import { db, projects, provisioningJobs, activityLog } from '../db/index.js'
import { eq, and } from 'drizzle-orm'
import * as github from './githubService.js'
import * as cloudflare from './cloudflareService.js'
import * as coolify from './coolifyService.js'
import * as settings from './platformSettingsService.js'
import crypto from 'crypto'

const DOMAIN = 'codevier.com'
const MAX_RETRIES = 3
const HEALTH_CHECK_INTERVAL = 10_000 // 10s
const HEALTH_CHECK_TIMEOUT = 300_000 // 5min

type ProvisioningStep =
  | 'github_repo'
  | 'cloudflare_dns'
  | 'coolify_project'
  | 'coolify_database'
  | 'coolify_frontend'
  | 'coolify_backend'
  | 'health_check'

interface ProvisioningContext {
  projectId: string
  slug: string
  name: string
  org: string
  // Accumulated during provisioning
  githubRepo?: string
  frontendDomain?: string
  apiDomain?: string
  coolifyProjectUuid?: string
  coolifyDbUuid?: string
  coolifyDbConnectionString?: string
  coolifyFrontendUuid?: string
  coolifyBackendUuid?: string
}

async function updateJobStatus(
  projectId: string,
  step: ProvisioningStep,
  status: 'in_progress' | 'completed' | 'failed',
  errorMessage?: string,
  metadata?: Record<string, any>
) {
  await db
    .update(provisioningJobs)
    .set({
      status,
      errorMessage: errorMessage || null,
      metadata: metadata || undefined,
      updatedAt: new Date(),
    } as any)
    .where(
      and(
        eq(provisioningJobs.projectId, projectId),
        eq(provisioningJobs.step, step)
      )
    )
}

async function logActivity(projectId: string, action: string, details?: Record<string, any>) {
  await db.insert(activityLog).values({
    projectId,
    action,
    details,
  } as any)
}

// Step 1: Create GitHub repository
async function stepGithubRepo(ctx: ProvisioningContext) {
  await updateJobStatus(ctx.projectId, 'github_repo', 'in_progress')

  try {
    const repo = await github.createRepository({
      name: ctx.slug,
      description: `${ctx.name} - Created by CodeVier Ops Hub`,
      private: true,
      org: ctx.org,
    })

    // Setup webhook
    const backendUrl = process.env.BACKEND_URL || 'https://api.codevier.com'
    const webhookUrl = `${backendUrl}/api/github/webhook`
    const webhookSecret = (await settings.get('GITHUB_WEBHOOK_SECRET')) || crypto.randomBytes(32).toString('hex')

    await github.createWebhook({
      owner: ctx.org,
      repo: ctx.slug,
      webhookUrl,
      secret: webhookSecret,
    })

    ctx.githubRepo = ctx.slug

    // Update project with GitHub info
    await db
      .update(projects)
      .set({
        githubRepo: ctx.slug,
        githubOwner: ctx.org,
        updatedAt: new Date(),
      } as any)
      .where(eq(projects.id, ctx.projectId))

    await updateJobStatus(ctx.projectId, 'github_repo', 'completed', undefined, {
      repoUrl: repo.html_url,
    })
    await logActivity(ctx.projectId, 'github_repo_created', { repo: repo.full_name })
  } catch (error: any) {
    await updateJobStatus(ctx.projectId, 'github_repo', 'failed', error.message)
    throw error
  }
}

// Step 2: Create Cloudflare DNS records
async function stepCloudflareDns(ctx: ProvisioningContext) {
  await updateJobStatus(ctx.projectId, 'cloudflare_dns', 'in_progress')

  try {
    const records = await cloudflare.createProjectDnsRecords(ctx.slug, DOMAIN)

    ctx.frontendDomain = records.frontend.name
    ctx.apiDomain = records.api.name

    // Update project URLs
    await db
      .update(projects)
      .set({
        frontendUrl: `https://${records.frontend.name}`,
        backendUrl: `https://${records.api.name}`,
        updatedAt: new Date(),
      } as any)
      .where(eq(projects.id, ctx.projectId))

    await updateJobStatus(ctx.projectId, 'cloudflare_dns', 'completed', undefined, {
      frontend: records.frontend.name,
      api: records.api.name,
    })
    await logActivity(ctx.projectId, 'dns_records_created', records)
  } catch (error: any) {
    await updateJobStatus(ctx.projectId, 'cloudflare_dns', 'failed', error.message)
    throw error
  }
}

// Step 3: Create Coolify project
async function stepCoolifyProject(ctx: ProvisioningContext) {
  await updateJobStatus(ctx.projectId, 'coolify_project', 'in_progress')

  try {
    const project = await coolify.createProject(ctx.name, `Managed by CodeVier Ops Hub`)
    ctx.coolifyProjectUuid = project.uuid

    await db
      .update(projects)
      .set({
        coolifyProjectUuid: project.uuid,
        updatedAt: new Date(),
      } as any)
      .where(eq(projects.id, ctx.projectId))

    await updateJobStatus(ctx.projectId, 'coolify_project', 'completed', undefined, {
      uuid: project.uuid,
    })
    await logActivity(ctx.projectId, 'coolify_project_created', { uuid: project.uuid })
  } catch (error: any) {
    await updateJobStatus(ctx.projectId, 'coolify_project', 'failed', error.message)
    throw error
  }
}

// Step 4: Create Coolify database
async function stepCoolifyDatabase(ctx: ProvisioningContext) {
  await updateJobStatus(ctx.projectId, 'coolify_database', 'in_progress')

  try {
    if (!ctx.coolifyProjectUuid) throw new Error('Coolify project UUID required')

    const dbPassword = crypto.randomBytes(24).toString('base64url')
    const database = await coolify.createDatabase(ctx.coolifyProjectUuid, {
      name: `${ctx.slug}-db`,
      dbName: ctx.slug.replace(/-/g, '_'),
      dbUser: 'postgres',
      dbPassword,
    })

    ctx.coolifyDbUuid = database.uuid

    await db
      .update(projects)
      .set({
        coolifyDbUuid: database.uuid,
        updatedAt: new Date(),
      } as any)
      .where(eq(projects.id, ctx.projectId))

    await updateJobStatus(ctx.projectId, 'coolify_database', 'completed', undefined, {
      uuid: database.uuid,
    })
    await logActivity(ctx.projectId, 'database_created', { uuid: database.uuid })
  } catch (error: any) {
    await updateJobStatus(ctx.projectId, 'coolify_database', 'failed', error.message)
    throw error
  }
}

// Step 5: Deploy frontend application
async function stepCoolifyFrontend(ctx: ProvisioningContext) {
  await updateJobStatus(ctx.projectId, 'coolify_frontend', 'in_progress')

  try {
    if (!ctx.coolifyProjectUuid) throw new Error('Coolify project UUID required')
    if (!ctx.githubRepo) throw new Error('GitHub repo required')

    const app = await coolify.createApplication(ctx.coolifyProjectUuid, {
      name: `${ctx.slug}-frontend`,
      repository: `${ctx.org}/${ctx.githubRepo}`,
      branch: 'main',
      buildPack: 'nixpacks',
      port: 3000,
    })

    ctx.coolifyFrontendUuid = app.uuid

    // Set domain (MUST include https://)
    if (ctx.frontendDomain) {
      await coolify.setApplicationDomain(app.uuid, ctx.frontendDomain)
    }

    // Set env variables
    await coolify.addEnvVariables(app.uuid, [
      { key: 'NODE_ENV', value: 'production', isBuildtime: false },
      {
        key: 'NEXT_PUBLIC_API_URL',
        value: `https://${ctx.apiDomain}`,
        isBuildtime: true,
      },
    ])

    // Trigger deploy
    await coolify.triggerDeploy(app.uuid)

    await db
      .update(projects)
      .set({
        coolifyFrontendUuid: app.uuid,
        updatedAt: new Date(),
      } as any)
      .where(eq(projects.id, ctx.projectId))

    await updateJobStatus(ctx.projectId, 'coolify_frontend', 'completed', undefined, {
      uuid: app.uuid,
    })
    await logActivity(ctx.projectId, 'frontend_deployed', { uuid: app.uuid })
  } catch (error: any) {
    await updateJobStatus(ctx.projectId, 'coolify_frontend', 'failed', error.message)
    throw error
  }
}

// Step 6: Deploy backend application
async function stepCoolifyBackend(ctx: ProvisioningContext) {
  await updateJobStatus(ctx.projectId, 'coolify_backend', 'in_progress')

  try {
    if (!ctx.coolifyProjectUuid) throw new Error('Coolify project UUID required')
    if (!ctx.githubRepo) throw new Error('GitHub repo required')

    const app = await coolify.createApplication(ctx.coolifyProjectUuid, {
      name: `${ctx.slug}-backend`,
      repository: `${ctx.org}/${ctx.githubRepo}`,
      branch: 'main',
      buildPack: 'nixpacks',
      port: 3001,
    })

    ctx.coolifyBackendUuid = app.uuid

    // Set domain (MUST include https://)
    if (ctx.apiDomain) {
      await coolify.setApplicationDomain(app.uuid, ctx.apiDomain)
    }

    // Set env variables
    const dbConnStr = ctx.coolifyDbUuid
      ? await coolify.getDatabaseConnectionString(ctx.coolifyDbUuid)
      : ''

    await coolify.addEnvVariables(app.uuid, [
      { key: 'NODE_ENV', value: 'production', isBuildtime: false },
      { key: 'DATABASE_URL', value: dbConnStr, isBuildtime: false },
      { key: 'PORT', value: '3001', isBuildtime: false },
    ])

    // Trigger deploy
    await coolify.triggerDeploy(app.uuid)

    await db
      .update(projects)
      .set({
        coolifyBackendUuid: app.uuid,
        updatedAt: new Date(),
      } as any)
      .where(eq(projects.id, ctx.projectId))

    await updateJobStatus(ctx.projectId, 'coolify_backend', 'completed', undefined, {
      uuid: app.uuid,
    })
    await logActivity(ctx.projectId, 'backend_deployed', { uuid: app.uuid })
  } catch (error: any) {
    await updateJobStatus(ctx.projectId, 'coolify_backend', 'failed', error.message)
    throw error
  }
}

// Step 7: Health check - wait for deployment to be live
async function stepHealthCheck(ctx: ProvisioningContext) {
  await updateJobStatus(ctx.projectId, 'health_check', 'in_progress')

  try {
    const frontendUrl = ctx.frontendDomain ? `https://${ctx.frontendDomain}` : null
    const apiUrl = ctx.apiDomain ? `https://${ctx.apiDomain}/health` : null

    const start = Date.now()

    while (Date.now() - start < HEALTH_CHECK_TIMEOUT) {
      let frontendOk = !frontendUrl
      let apiOk = !apiUrl

      if (frontendUrl) {
        try {
          const res = await fetch(frontendUrl, { signal: AbortSignal.timeout(5000) })
          frontendOk = res.ok
        } catch {
          frontendOk = false
        }
      }

      if (apiUrl) {
        try {
          const res = await fetch(apiUrl, { signal: AbortSignal.timeout(5000) })
          apiOk = res.ok
        } catch {
          apiOk = false
        }
      }

      if (frontendOk && apiOk) {
        // Update project to active
        await db
          .update(projects)
          .set({ status: 'active', updatedAt: new Date() } as any)
          .where(eq(projects.id, ctx.projectId))

        await updateJobStatus(ctx.projectId, 'health_check', 'completed', undefined, {
          frontendOk,
          apiOk,
          duration: Date.now() - start,
        })
        await logActivity(ctx.projectId, 'provisioning_completed', {
          frontendUrl: `https://${ctx.frontendDomain}`,
          apiUrl: `https://${ctx.apiDomain}`,
        })
        return
      }

      await new Promise((r) => setTimeout(r, HEALTH_CHECK_INTERVAL))
    }

    throw new Error('Health check timeout - services did not become healthy within 5 minutes')
  } catch (error: any) {
    await updateJobStatus(ctx.projectId, 'health_check', 'failed', error.message)
    throw error
  }
}

// Main orchestrator: run all provisioning steps sequentially
export async function provisionProject(projectId: string, startFromStep?: ProvisioningStep) {
  // Get project info
  const project = await db.query.projects.findFirst({
    where: eq(projects.id, projectId),
    with: { businessUnit: true },
  })

  if (!project) throw new Error(`Project ${projectId} not found`)

  const ctx: ProvisioningContext = {
    projectId,
    slug: project.slug,
    name: project.name,
    org: (await settings.get('GITHUB_ORG')) || 'CodeVier',
    // Restore existing values for retry scenarios
    githubRepo: project.githubRepo || undefined,
    frontendDomain: project.frontendUrl?.replace('https://', '') || undefined,
    apiDomain: project.backendUrl?.replace('https://', '') || undefined,
    coolifyProjectUuid: project.coolifyProjectUuid || undefined,
    coolifyDbUuid: project.coolifyDbUuid || undefined,
    coolifyFrontendUuid: project.coolifyFrontendUuid || undefined,
    coolifyBackendUuid: project.coolifyBackendUuid || undefined,
  }

  const steps: { step: ProvisioningStep; fn: (ctx: ProvisioningContext) => Promise<void> }[] = [
    { step: 'github_repo', fn: stepGithubRepo },
    { step: 'cloudflare_dns', fn: stepCloudflareDns },
    { step: 'coolify_project', fn: stepCoolifyProject },
    { step: 'coolify_database', fn: stepCoolifyDatabase },
    { step: 'coolify_frontend', fn: stepCoolifyFrontend },
    { step: 'coolify_backend', fn: stepCoolifyBackend },
    { step: 'health_check', fn: stepHealthCheck },
  ]

  // Find starting index
  let startIndex = 0
  if (startFromStep) {
    startIndex = steps.findIndex((s) => s.step === startFromStep)
    if (startIndex === -1) startIndex = 0
  }

  // Check which steps have provisioning jobs
  const existingJobs = await db.query.provisioningJobs.findMany({
    where: eq(provisioningJobs.projectId, projectId),
  })
  const completedSteps = new Set(
    existingJobs.filter((j) => j.status === 'completed').map((j) => j.step)
  )

  console.log(`Starting provisioning for ${project.name} (${projectId})`)

  for (let i = startIndex; i < steps.length; i++) {
    const { step, fn } = steps[i]

    // Skip completed steps
    if (completedSteps.has(step)) {
      console.log(`  Skipping completed step: ${step}`)
      continue
    }

    console.log(`  Running step: ${step}`)
    try {
      await fn(ctx)
    } catch (error: any) {
      console.error(`  Step ${step} failed: ${error.message}`)

      // Mark project as failed
      await db
        .update(projects)
        .set({ status: 'failed', updatedAt: new Date() } as any)
        .where(eq(projects.id, projectId))

      await logActivity(projectId, 'provisioning_failed', {
        step,
        error: error.message,
      })

      throw error
    }
  }

  console.log(`Provisioning completed for ${project.name}`)
}

// Full cleanup: tear down all provisioned resources
export async function deprovisionProject(projectId: string) {
  const project = await db.query.projects.findFirst({
    where: eq(projects.id, projectId),
  })

  if (!project) throw new Error(`Project ${projectId} not found`)

  console.log(`Deprovisioning ${project.name}...`)

  // 1. Delete Coolify resources
  await coolify.fullCleanup({
    frontendUuid: project.coolifyFrontendUuid || undefined,
    backendUuid: project.coolifyBackendUuid || undefined,
    dbUuid: project.coolifyDbUuid || undefined,
    projectUuid: project.coolifyProjectUuid || undefined,
  })

  // 2. Delete DNS records
  if (project.slug) {
    await cloudflare.deleteProjectDnsRecords(project.slug).catch(() => {})
  }

  // 3. Delete GitHub repo (optional - be careful)
  if (project.githubOwner && project.githubRepo) {
    await github.deleteRepository(project.githubOwner, project.githubRepo).catch(() => {})
  }

  // 4. Update project status
  await db
    .update(projects)
    .set({
      status: 'archived',
      coolifyProjectUuid: null,
      coolifyFrontendUuid: null,
      coolifyBackendUuid: null,
      coolifyDbUuid: null,
      updatedAt: new Date(),
    } as any)
    .where(eq(projects.id, projectId))

  await logActivity(projectId, 'project_deprovisioned')
  console.log(`Deprovisioning complete for ${project.name}`)
}
