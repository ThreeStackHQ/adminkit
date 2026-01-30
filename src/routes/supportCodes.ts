import { Router } from 'express'
import { db } from '../db/index.js'
import { supportCodes, projects } from '../db/schema.js'
import { eq } from 'drizzle-orm'
import { quintAuth } from '../middleware/quint-auth.js'
import crypto from 'crypto'

const router = Router()

function generateCode(projectName: string): string {
  const prefix = String(projectName).substring(0, 3).toUpperCase()
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let random = ''
  for (let i = 0; i < 6; i++) {
    random += chars[crypto.randomInt(chars.length)]
  }
  return `${prefix}-${random}`
}

// POST /api/support-codes/generate (auth: X-Quint-Key)
router.post('/generate', quintAuth, async (req: any, res: any) => {
  try {
    const { projectId, userEmail, userName, multiUse, expiresInDays } = req.body

    if (!projectId || !userEmail) {
      return res.status(400).json({ error: 'projectId and userEmail are required' })
    }

    const project = await db.query.projects.findFirst({
      where: eq(projects.id, projectId),
    })
    if (!project) return res.status(404).json({ error: 'Project not found' })

    const code = generateCode(String(project.name))
    const expiresAt = new Date()
    expiresAt.setDate(expiresAt.getDate() + (expiresInDays || 30))

    const [created] = await (db.insert(supportCodes) as any).values({
      projectId,
      code,
      userEmail,
      userName: userName || null,
      expiresAt,
      isMultiUse: multiUse || false,
    }).returning()

    return res.json({
      code: created.code,
      expiresAt: created.expiresAt,
      projectName: project.name,
    })
  } catch (error: any) {
    console.error('[SupportCodes] Generate error:', error.message)
    return res.status(500).json({ error: 'Failed to generate support code' })
  }
})

// POST /api/support-codes/verify (no auth — used internally by /bug handler)
router.post('/verify', async (req: any, res: any) => {
  try {
    const { code } = req.body
    if (!code) return res.json({ valid: false })

    const found = await db.query.supportCodes.findFirst({
      where: eq(supportCodes.code, String(code).toUpperCase().trim()),
      with: { project: true },
    })

    if (!found) return res.json({ valid: false, reason: 'Code niet gevonden' })
    if (new Date() > new Date(found.expiresAt)) return res.json({ valid: false, reason: 'Code verlopen' })
    if (!found.isMultiUse && found.usedAt) return res.json({ valid: false, reason: 'Code al gebruikt' })

    // Mark as used (single-use)
    if (!found.isMultiUse) {
      await (db.update(supportCodes) as any).set({ usedAt: new Date() }).where(eq(supportCodes.id, found.id))
    }

    return res.json({
      valid: true,
      projectId: found.projectId,
      projectName: (found as any).project?.name || null,
      email: found.userEmail,
      userName: found.userName,
    })
  } catch (error: any) {
    console.error('[SupportCodes] Verify error:', error.message)
    return res.json({ valid: false })
  }
})

export { router as supportCodesRouter }
