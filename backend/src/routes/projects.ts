import { Router } from 'express'
import { db, projects, businessUnits, epics, tasks } from '../db/index.js'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { generateDisplayId } from '../utils/displayId.js'

export const projectsRouter = Router()

// Validation schemas
const createProjectSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/),
  description: z.string().optional(),
  businessUnitId: z.string().uuid().optional(),
  businessUnit: z.enum(['codevier', 'solvematiq', 'servematiq']).default('codevier'),
  supportEnabled: z.boolean().optional().default(false),
})

const updateProjectSchema = createProjectSchema.partial()

// GET /api/projects - List all projects
projectsRouter.get('/', async (req, res) => {
  try {
    const { businessUnitId, businessUnit } = req.query

    const result = await db.query.projects.findMany({
      where: businessUnitId
        ? eq(projects.businessUnitId, businessUnitId as string)
        : businessUnit
        ? eq(projects.businessUnit, businessUnit as string)
        : undefined,
      with: {
        businessUnit: true,
      },
      orderBy: (projects, { desc }) => [desc(projects.createdAt)],
    })

    res.json(result)
  } catch (error) {
    console.error('Error fetching projects:', error)
    res.status(500).json({ error: 'Failed to fetch projects' })
  }
})

// GET /api/projects/:id - Get single project
projectsRouter.get('/:id', async (req, res) => {
  try {
    const { id } = req.params

    const project = await db.query.projects.findFirst({
      where: eq(projects.id, id),
      with: {
        businessUnit: true,
        epics: true,
        tasks: true,
      },
    })

    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    res.json(project)
  } catch (error) {
    console.error('Error fetching project:', error)
    res.status(500).json({ error: 'Failed to fetch project' })
  }
})

// POST /api/projects - Create new project
projectsRouter.post('/', async (req, res) => {
  try {
    const validation = createProjectSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { name, slug, description, businessUnitId, businessUnit, supportEnabled } = validation.data

    // Check if slug is unique
    const existing = await db.query.projects.findFirst({
      where: eq(projects.slug, slug),
    })

    if (existing) {
      return res.status(409).json({ error: 'Project slug already exists' })
    }

    // Generate display ID if business unit is set
    let displayId: string | null = null
    if (businessUnitId) {
      try {
        displayId = await generateDisplayId(businessUnitId, 'P')
      } catch (e) {
        console.error('Failed to generate display ID:', e)
      }
    }

    const [newProject] = await db
      .insert(projects)
      .values({
        name,
        slug,
        description: description ?? null,
        businessUnitId: businessUnitId ?? null,
        businessUnit,
        supportEnabled: supportEnabled ?? false,
        displayId,
      } as any)
      .returning()

    res.status(201).json(newProject)
  } catch (error) {
    console.error('Error creating project:', error)
    res.status(500).json({ error: 'Failed to create project' })
  }
})

// PATCH /api/projects/:id - Update project
projectsRouter.patch('/:id', async (req, res) => {
  try {
    const { id } = req.params
    const validation = updateProjectSchema.safeParse(req.body)

    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const updateData: any = { ...validation.data }
    updateData.updatedAt = new Date()

    const [updated] = await db
      .update(projects)
      .set(updateData)
      .where(eq(projects.id, id))
      .returning()

    if (!updated) {
      return res.status(404).json({ error: 'Project not found' })
    }

    res.json(updated)
  } catch (error) {
    console.error('Error updating project:', error)
    res.status(500).json({ error: 'Failed to update project' })
  }
})

// DELETE /api/projects/:id - Delete project
projectsRouter.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params

    const [deleted] = await db
      .delete(projects)
      .where(eq(projects.id, id))
      .returning()

    if (!deleted) {
      return res.status(404).json({ error: 'Project not found' })
    }

    res.json({ success: true, deleted })
  } catch (error) {
    console.error('Error deleting project:', error)
    res.status(500).json({ error: 'Failed to delete project' })
  }
})

// GET /api/projects/:id/status - Get project provisioning status
projectsRouter.get('/:id/status', async (req, res) => {
  try {
    const { id } = req.params

    const project = await db.query.projects.findFirst({
      where: eq(projects.id, id),
      with: {
        provisioningJobs: {
          orderBy: (jobs, { asc }) => [asc(jobs.createdAt)],
        },
      },
    })

    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    res.json({
      projectId: project.id,
      status: project.status,
      frontendUrl: project.frontendUrl,
      backendUrl: project.backendUrl,
      githubRepo: project.githubRepo
        ? `https://github.com/${project.githubOwner}/${project.githubRepo}`
        : null,
      provisioningSteps: project.provisioningJobs,
    })
  } catch (error) {
    console.error('Error fetching project status:', error)
    res.status(500).json({ error: 'Failed to fetch project status' })
  }
})
