import { Router } from 'express'
import { db, projects, businessUnits, epics, tasks } from '../db/index.js'
import { eq, and, or, ilike, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { generateDisplayId } from '../utils/displayId.js'
import * as discordNotifier from '../services/discordNotifier.js'
import { auditMiddleware, setAuditOldValue } from '../middleware/audit.js'

export const projectsRouter = Router()

// Helper to generate slug from name
function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 100)
}

// Validation schemas
const createProjectSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/).optional(),
  description: z.string().optional().nullable(),
  businessUnitId: z.string().uuid().optional(),
  businessUnit: z.enum(['codevier', 'solvematiq', 'servematiq']).default('codevier'),
  status: z.enum(['draft', 'provisioning', 'active', 'archived', 'failed']).optional().default('draft'),
  githubRepo: z.string().optional().nullable(),
  githubOwner: z.string().optional().nullable(),
  supportEnabled: z.boolean().optional().default(false),
})

const updateProjectSchema = createProjectSchema.partial()

// GET /api/projects - List all projects
// Query params: ?businessUnitId=uuid, ?businessUnit=codevier, ?status=active, ?search=keyword
projectsRouter.get('/', async (req, res) => {
  try {
    const { businessUnitId, businessUnit, status, search } = req.query

    // Build filter conditions
    const conditions: SQL[] = []

    if (businessUnitId && typeof businessUnitId === 'string') {
      conditions.push(eq(projects.businessUnitId, businessUnitId))
    }

    if (businessUnit && typeof businessUnit === 'string') {
      conditions.push(eq(projects.businessUnit, businessUnit))
    }

    if (status && typeof status === 'string') {
      const validStatuses = ['draft', 'provisioning', 'active', 'archived', 'failed'] as const
      if (validStatuses.includes(status as typeof validStatuses[number])) {
        conditions.push(eq(projects.status, status as typeof validStatuses[number]))
      }
    }

    if (search && typeof search === 'string') {
      const searchPattern = `%${search}%`
      conditions.push(
        or(
          ilike(projects.name, searchPattern),
          ilike(projects.description, searchPattern)
        )!
      )
    }

    const result = await db.query.projects.findMany({
      where: conditions.length > 0 ? and(...conditions) : undefined,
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
projectsRouter.post('/', auditMiddleware('projects', 'create'), async (req, res) => {
  try {
    const validation = createProjectSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { name, description, businessUnitId, businessUnit, status, githubRepo, githubOwner, supportEnabled } = validation.data
    
    // Auto-generate slug from name if not provided
    const slug = validation.data.slug || generateSlug(name)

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
        status: status ?? 'draft',
        githubRepo: githubRepo ?? null,
        githubOwner: githubOwner ?? null,
        supportEnabled: supportEnabled ?? false,
        displayId,
      } as any)
      .returning()

    // Discord notification for new project
    discordNotifier.notifyProjectCreated(newProject).catch(() => {})
    
    // Log to #quint-log
    discordNotifier.notifyQuintLog(
      `Project created: ${newProject.displayId || ''} ${newProject.name}`,
      `Business Unit: ${newProject.businessUnit || 'codevier'} • Status: ${newProject.status || 'draft'}`
    ).catch(() => {})

    res.status(201).json(newProject)
  } catch (error) {
    console.error('Error creating project:', error)
    res.status(500).json({ error: 'Failed to create project' })
  }
})

// PATCH /api/projects/:id - Update project
projectsRouter.patch('/:id', auditMiddleware('projects', 'update'), async (req, res) => {
  try {
    const idParam = req.params.id
    const id = Array.isArray(idParam) ? idParam[0] : idParam
    const validation = updateProjectSchema.safeParse(req.body)

    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    // Get old project for comparison and audit log
    const oldProject = await db.query.projects.findFirst({
      where: eq(projects.id, id),
    })

    if (!oldProject) {
      return res.status(404).json({ error: 'Project not found' })
    }

    // Store old value for audit log
    setAuditOldValue(res, oldProject)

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

    // Log significant changes to #quint-log
    if (oldProject) {
      const changes: string[] = []
      if (oldProject.status !== updated.status) changes.push(`status: ${oldProject.status} → ${updated.status}`)
      if (oldProject.name !== updated.name) changes.push(`name: ${oldProject.name} → ${updated.name}`)
      
      if (changes.length > 0) {
        discordNotifier.notifyQuintLog(
          `Project updated: ${updated.displayId || ''} ${updated.name}`,
          changes.join(' • ')
        ).catch(() => {})
      }
    }

    res.json(updated)
  } catch (error) {
    console.error('Error updating project:', error)
    res.status(500).json({ error: 'Failed to update project' })
  }
})

// DELETE /api/projects/:id - Delete project
projectsRouter.delete('/:id', auditMiddleware('projects', 'delete'), async (req, res) => {
  try {
    const idParam = req.params.id
    const id = Array.isArray(idParam) ? idParam[0] : idParam

    // Fetch existing project for audit log
    const existing = await db.query.projects.findFirst({ where: eq(projects.id, id) })
    if (existing) {
      setAuditOldValue(res, existing)
    }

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
