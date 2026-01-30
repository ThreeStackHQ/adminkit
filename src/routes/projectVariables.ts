import { Router, Request } from 'express'
import { z } from 'zod'
import { eq, and } from 'drizzle-orm'
import { db, projectVariables, projects, activityLog } from '../db/index.js'
import { encrypt, decrypt, mask } from '../utils/encryption.js'

export const projectVariablesRouter = Router({ mergeParams: true })

// Helper to get project ID from merged params
function getProjectId(req: Request): string {
  return (req.params as any).id
}

function getVariableId(req: Request): string {
  return (req.params as any).variableId
}

// Validation schemas
const createVariableSchema = z.object({
  key: z.string().min(1).max(255),
  value: z.string().min(1),
  description: z.string().optional(),
  isSecret: z.boolean().optional(),
})

const updateVariableSchema = z.object({
  key: z.string().min(1).max(255).optional(),
  value: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  isSecret: z.boolean().optional(),
})

// Helper: verify project exists
async function requireProject(projectId: string) {
  const project = await db.query.projects.findFirst({
    where: eq(projects.id, projectId),
  })
  return project
}

// ============================================
// Static routes FIRST (before :variableId param)
// ============================================

// GET /api/projects/:id/variables — List project variables
projectVariablesRouter.get('/', async (req, res) => {
  try {
    const projectId = getProjectId(req)

    const project = await requireProject(projectId)
    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    const variables = await db.query.projectVariables.findMany({
      where: eq(projectVariables.projectId, projectId),
      orderBy: (vars, { asc }) => [asc(vars.key)],
    })

    res.json(
      variables.map((v) => {
        const decrypted = decrypt(v.encryptedValue)
        return {
          id: v.id,
          projectId: v.projectId,
          key: v.key,
          value: v.isSecret ? mask(decrypted) : decrypted,
          description: v.description,
          isSecret: v.isSecret,
          createdAt: v.createdAt,
          updatedAt: v.updatedAt,
        }
      })
    )
  } catch (error: any) {
    console.error('Error fetching project variables:', error)
    res.status(500).json({ error: 'Failed to fetch project variables' })
  }
})

// POST /api/projects/:id/variables — Create a project variable
projectVariablesRouter.post('/', async (req, res) => {
  try {
    const projectId = getProjectId(req)

    const project = await requireProject(projectId)
    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    const validation = createVariableSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.issues[0].message })
    }

    const { key, value, description, isSecret } = validation.data

    // Check for duplicate key within project
    const existing = await db.query.projectVariables.findFirst({
      where: and(
        eq(projectVariables.projectId, projectId),
        eq(projectVariables.key, key)
      ),
    })
    if (existing) {
      return res.status(409).json({ error: `Variable "${key}" already exists for this project` })
    }

    const encryptedValue = encrypt(value)

    const [created] = await db
      .insert(projectVariables)
      .values({
        projectId,
        key,
        encryptedValue,
        description: description ?? null,
        isSecret: isSecret ?? true,
      } as any)
      .returning()

    // Audit log
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId,
        action: 'project_variable.created',
        details: { variableId: created.id, key, projectName: project.name },
      } as any)
      .catch(() => {})

    const decrypted = decrypt(created.encryptedValue)
    res.status(201).json({
      id: created.id,
      projectId: created.projectId,
      key: created.key,
      value: created.isSecret ? mask(decrypted) : decrypted,
      description: created.description,
      isSecret: created.isSecret,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    })
  } catch (error: any) {
    console.error('Error creating project variable:', error)
    res.status(500).json({ error: 'Failed to create project variable' })
  }
})

// GET /api/projects/:id/variables/bundle — All vars decrypted (for QuintCoder injection)
// MUST be before /:variableId routes to prevent "bundle" matching as a variableId
projectVariablesRouter.get('/bundle', async (req, res) => {
  try {
    const projectId = getProjectId(req)

    const project = await requireProject(projectId)
    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    const variables = await db.query.projectVariables.findMany({
      where: eq(projectVariables.projectId, projectId),
      orderBy: (vars, { asc }) => [asc(vars.key)],
    })

    // Return all values decrypted — this is for machine-to-machine use
    const bundle: Record<string, string> = {}
    for (const v of variables) {
      bundle[v.key] = decrypt(v.encryptedValue)
    }

    // Audit log
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId,
        action: 'project_variable.bundle_accessed',
        details: {
          projectName: project.name,
          variableCount: variables.length,
          accessedBy: req.user?.email ?? 'api_key',
        },
      } as any)
      .catch(() => {})

    res.json({
      projectId: project.id,
      projectSlug: project.slug,
      variables: bundle,
    })
  } catch (error: any) {
    console.error('Error fetching variable bundle:', error)
    res.status(500).json({ error: 'Failed to fetch variable bundle' })
  }
})

// ============================================
// Parameterized routes (/:variableId)
// ============================================

// PUT /api/projects/:projectId/variables/:variableId — Update a project variable
projectVariablesRouter.put('/:variableId', async (req, res) => {
  try {
    const projectId = getProjectId(req)
    const variableId = getVariableId(req)

    const variable = await db.query.projectVariables.findFirst({
      where: and(
        eq(projectVariables.id, variableId),
        eq(projectVariables.projectId, projectId)
      ),
    })
    if (!variable) {
      return res.status(404).json({ error: 'Variable not found' })
    }

    const validation = updateVariableSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.issues[0].message })
    }

    const updateData: any = { updatedAt: new Date() }
    if (validation.data.key) updateData.key = validation.data.key
    if (validation.data.description !== undefined) updateData.description = validation.data.description
    if (validation.data.isSecret !== undefined) updateData.isSecret = validation.data.isSecret
    if (validation.data.value) updateData.encryptedValue = encrypt(validation.data.value)

    // If key is being changed, check for duplicates
    if (validation.data.key && validation.data.key !== variable.key) {
      const dup = await db.query.projectVariables.findFirst({
        where: and(
          eq(projectVariables.projectId, projectId),
          eq(projectVariables.key, validation.data.key)
        ),
      })
      if (dup) {
        return res.status(409).json({ error: `Variable "${validation.data.key}" already exists for this project` })
      }
    }

    const [updated] = await db
      .update(projectVariables)
      .set(updateData)
      .where(eq(projectVariables.id, variableId))
      .returning()

    // Audit log
    const changes = Object.keys(validation.data).filter((k) => k !== 'value')
    if (validation.data.value) changes.push('value (updated)')
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId,
        action: 'project_variable.updated',
        details: { variableId, key: updated.key, changes },
      } as any)
      .catch(() => {})

    const decrypted = decrypt(updated.encryptedValue)
    res.json({
      id: updated.id,
      projectId: updated.projectId,
      key: updated.key,
      value: updated.isSecret ? mask(decrypted) : decrypted,
      description: updated.description,
      isSecret: updated.isSecret,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    })
  } catch (error: any) {
    console.error('Error updating project variable:', error)
    res.status(500).json({ error: 'Failed to update project variable' })
  }
})

// DELETE /api/projects/:projectId/variables/:variableId — Delete a project variable
projectVariablesRouter.delete('/:variableId', async (req, res) => {
  try {
    const projectId = getProjectId(req)
    const variableId = getVariableId(req)

    const variable = await db.query.projectVariables.findFirst({
      where: and(
        eq(projectVariables.id, variableId),
        eq(projectVariables.projectId, projectId)
      ),
    })
    if (!variable) {
      return res.status(404).json({ error: 'Variable not found' })
    }

    await db.delete(projectVariables).where(eq(projectVariables.id, variableId))

    // Audit log
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        projectId,
        action: 'project_variable.deleted',
        details: { variableId, key: variable.key },
      } as any)
      .catch(() => {})

    res.json({ success: true })
  } catch (error: any) {
    console.error('Error deleting project variable:', error)
    res.status(500).json({ error: 'Failed to delete project variable' })
  }
})
