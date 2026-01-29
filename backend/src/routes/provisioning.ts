import { Router } from 'express'
import { db, projects, provisioningJobs, activityLog } from '../db/index.js'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { provisionProject } from '../services/provisioningOrchestrator.js'

export const provisioningRouter = Router()

// Validation schemas
const startProvisioningSchema = z.object({
  projectId: z.string().uuid(),
  options: z
    .object({
      skipGithub: z.boolean().optional(),
      skipDns: z.boolean().optional(),
      skipCoolify: z.boolean().optional(),
    })
    .optional(),
})

// POST /api/provisioning/start - Start full project provisioning
provisioningRouter.post('/start', async (req, res) => {
  try {
    const validation = startProvisioningSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { projectId, options } = validation.data

    // Get project
    const project = await db.query.projects.findFirst({
      where: eq(projects.id, projectId),
    })

    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    if (project.status === 'provisioning') {
      return res
        .status(409)
        .json({ error: 'Project is already being provisioned' })
    }

    // Update project status
    await db
      .update(projects)
      .set({ status: 'provisioning', updatedAt: new Date() } as any)
      .where(eq(projects.id, projectId))

    // Create provisioning job entries
    const steps = [
      'github_repo',
      'cloudflare_dns',
      'coolify_project',
      'coolify_database',
      'coolify_frontend',
      'coolify_backend',
      'health_check',
    ] as const

    const jobEntries = steps
      .filter((step) => {
        if (options?.skipGithub && step === 'github_repo') return false
        if (options?.skipDns && step === 'cloudflare_dns') return false
        if (options?.skipCoolify && step.startsWith('coolify')) return false
        return true
      })
      .map((step) => ({
        projectId,
        step,
      }))

    await db.insert(provisioningJobs).values(jobEntries as any)

    // Log activity
    await db.insert(activityLog).values({
      projectId,
      action: 'provisioning_started',
      details: { options },
    } as any)

    // Start provisioning asynchronously
    provisionProject(projectId).catch((err) => {
      console.error(`Provisioning failed for ${projectId}:`, err)
    })

    res.json({
      success: true,
      projectId,
      message: 'Provisioning started',
      steps: jobEntries.map((j) => j.step),
    })
  } catch (error) {
    console.error('Error starting provisioning:', error)
    res.status(500).json({ error: 'Failed to start provisioning' })
  }
})

// GET /api/provisioning/:projectId/status - Get provisioning status
provisioningRouter.get('/:projectId/status', async (req, res) => {
  try {
    const { projectId } = req.params

    const project = await db.query.projects.findFirst({
      where: eq(projects.id, projectId),
    })

    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    const jobs = await db.query.provisioningJobs.findMany({
      where: eq(provisioningJobs.projectId, projectId),
      orderBy: (jobs, { asc }) => [asc(jobs.createdAt)],
    })

    const completedSteps = jobs.filter((j) => j.status === 'completed').length
    const totalSteps = jobs.length
    const currentStep = jobs.find((j) => j.status === 'in_progress')
    const failedStep = jobs.find((j) => j.status === 'failed')

    res.json({
      projectId,
      projectStatus: project.status,
      progress: {
        completed: completedSteps,
        total: totalSteps,
        percent:
          totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0,
      },
      currentStep: currentStep?.step || null,
      failedStep: failedStep
        ? {
            step: failedStep.step,
            error: failedStep.errorMessage,
            retries: failedStep.retries,
          }
        : null,
      steps: jobs.map((j) => ({
        step: j.step,
        status: j.status,
        error: j.errorMessage,
        retries: j.retries,
        updatedAt: j.updatedAt,
      })),
      urls: {
        frontend: project.frontendUrl,
        backend: project.backendUrl,
        github: project.githubRepo
          ? `https://github.com/${project.githubOwner}/${project.githubRepo}`
          : null,
      },
    })
  } catch (error) {
    console.error('Error fetching provisioning status:', error)
    res.status(500).json({ error: 'Failed to fetch status' })
  }
})

// POST /api/provisioning/:projectId/retry - Retry failed step
provisioningRouter.post('/:projectId/retry', async (req, res) => {
  try {
    const { projectId } = req.params

    const failedJob = await db.query.provisioningJobs.findFirst({
      where: eq(provisioningJobs.projectId, projectId),
      orderBy: (jobs, { desc }) => [desc(jobs.updatedAt)],
    })

    if (!failedJob || failedJob.status !== 'failed') {
      return res.status(400).json({ error: 'No failed step to retry' })
    }

    // Reset failed job to pending
    await db
      .update(provisioningJobs)
      .set({
        status: 'pending',
        errorMessage: null,
        retries: failedJob.retries + 1,
        updatedAt: new Date(),
      } as any)
      .where(eq(provisioningJobs.id, failedJob.id))

    // Update project status back to provisioning
    await db
      .update(projects)
      .set({ status: 'provisioning', updatedAt: new Date() } as any)
      .where(eq(projects.id, projectId))

    // Restart provisioning from failed step
    provisionProject(projectId, failedJob.step as any).catch((err) => {
      console.error(`Retry failed for ${projectId}:`, err)
    })

    res.json({
      success: true,
      step: failedJob.step,
      retryCount: failedJob.retries + 1,
    })
  } catch (error) {
    console.error('Error retrying provisioning:', error)
    res.status(500).json({ error: 'Failed to retry provisioning' })
  }
})

// POST /api/provisioning/:projectId/cancel - Cancel provisioning
provisioningRouter.post('/:projectId/cancel', async (req, res) => {
  try {
    const { projectId } = req.params

    // Update all pending jobs to failed
    await db
      .update(provisioningJobs)
      .set({
        status: 'failed',
        errorMessage: 'Cancelled by user',
        updatedAt: new Date(),
      } as any)
      .where(eq(provisioningJobs.projectId, projectId))

    // Update project status
    await db
      .update(projects)
      .set({ status: 'failed', updatedAt: new Date() } as any)
      .where(eq(projects.id, projectId))

    // Log activity
    await db.insert(activityLog).values({
      projectId,
      action: 'provisioning_cancelled',
    } as any)

    res.json({ success: true })
  } catch (error) {
    console.error('Error cancelling provisioning:', error)
    res.status(500).json({ error: 'Failed to cancel provisioning' })
  }
})
