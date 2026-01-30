import { Router } from 'express'
import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { db, orgCredentials, activityLog } from '../db/index.js'
import { encrypt, decrypt, mask } from '../utils/encryption.js'

export const credentialsRouter = Router()

// Validation schemas
const createCredentialSchema = z.object({
  name: z.string().min(1).max(255),
  key: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[A-Z][A-Z0-9_]*$/, 'Key must be UPPER_SNAKE_CASE'),
  value: z.string().min(1),
  description: z.string().optional(),
  category: z.enum(['api_key', 'token', 'secret', 'certificate', 'other']).optional(),
})

const updateCredentialSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  value: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  category: z.enum(['api_key', 'token', 'secret', 'certificate', 'other']).optional(),
})

// GET /api/credentials — List all org credentials (without values)
credentialsRouter.get('/', async (req, res) => {
  try {
    const credentials = await db.query.orgCredentials.findMany({
      orderBy: (creds, { asc }) => [asc(creds.name)],
    })

    // Never expose encrypted values in list
    res.json(
      credentials.map((c) => ({
        id: c.id,
        name: c.name,
        key: c.key,
        description: c.description,
        category: c.category,
        hasValue: true,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      }))
    )
  } catch (error: any) {
    console.error('Error fetching credentials:', error)
    res.status(500).json({ error: 'Failed to fetch credentials' })
  }
})

// POST /api/credentials — Create a new org credential
credentialsRouter.post('/', async (req, res) => {
  try {
    const validation = createCredentialSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.issues[0].message })
    }

    const { name, key, value, description, category } = validation.data

    // Check for duplicate key
    const existing = await db.query.orgCredentials.findFirst({
      where: eq(orgCredentials.key, key),
    })
    if (existing) {
      return res.status(409).json({ error: `Credential with key "${key}" already exists` })
    }

    const encryptedValue = encrypt(value)

    const [created] = await db
      .insert(orgCredentials)
      .values({
        name,
        key,
        encryptedValue,
        description: description ?? null,
        category: category ?? 'api_key',
      } as any)
      .returning()

    // Audit log
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        action: 'credential.created',
        details: { credentialId: created.id, key, name },
      } as any)
      .catch(() => {})

    res.status(201).json({
      id: created.id,
      name: created.name,
      key: created.key,
      description: created.description,
      category: created.category,
      hasValue: true,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    })
  } catch (error: any) {
    console.error('Error creating credential:', error)
    res.status(500).json({ error: 'Failed to create credential' })
  }
})

// PUT /api/credentials/:id — Update an org credential
credentialsRouter.put('/:id', async (req, res) => {
  try {
    const { id } = req.params
    const validation = updateCredentialSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.issues[0].message })
    }

    const existing = await db.query.orgCredentials.findFirst({
      where: eq(orgCredentials.id, id),
    })
    if (!existing) {
      return res.status(404).json({ error: 'Credential not found' })
    }

    const updateData: any = { updatedAt: new Date() }
    if (validation.data.name) updateData.name = validation.data.name
    if (validation.data.description !== undefined) updateData.description = validation.data.description
    if (validation.data.category) updateData.category = validation.data.category
    if (validation.data.value) updateData.encryptedValue = encrypt(validation.data.value)

    const [updated] = await db
      .update(orgCredentials)
      .set(updateData)
      .where(eq(orgCredentials.id, id))
      .returning()

    // Audit log
    const changes = Object.keys(validation.data).filter((k) => k !== 'value')
    if (validation.data.value) changes.push('value (updated)')
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        action: 'credential.updated',
        details: { credentialId: id, key: existing.key, changes },
      } as any)
      .catch(() => {})

    res.json({
      id: updated.id,
      name: updated.name,
      key: updated.key,
      description: updated.description,
      category: updated.category,
      hasValue: true,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    })
  } catch (error: any) {
    console.error('Error updating credential:', error)
    res.status(500).json({ error: 'Failed to update credential' })
  }
})

// DELETE /api/credentials/:id — Delete an org credential
credentialsRouter.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params

    const existing = await db.query.orgCredentials.findFirst({
      where: eq(orgCredentials.id, id),
    })
    if (!existing) {
      return res.status(404).json({ error: 'Credential not found' })
    }

    await db.delete(orgCredentials).where(eq(orgCredentials.id, id))

    // Audit log
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        action: 'credential.deleted',
        details: { credentialId: id, key: existing.key, name: existing.name },
      } as any)
      .catch(() => {})

    res.json({ success: true })
  } catch (error: any) {
    console.error('Error deleting credential:', error)
    res.status(500).json({ error: 'Failed to delete credential' })
  }
})

// GET /api/credentials/:id/reveal — Reveal decrypted value (audit logged)
credentialsRouter.get('/:id/reveal', async (req, res) => {
  try {
    const { id } = req.params

    const credential = await db.query.orgCredentials.findFirst({
      where: eq(orgCredentials.id, id),
    })
    if (!credential) {
      return res.status(404).json({ error: 'Credential not found' })
    }

    const decryptedValue = decrypt(credential.encryptedValue)

    // Audit log — always log reveals
    db.insert(activityLog)
      .values({
        userId: req.user?.id ?? null,
        action: 'credential.revealed',
        details: {
          credentialId: id,
          key: credential.key,
          name: credential.name,
          revealedBy: req.user?.email ?? 'unknown',
        },
      } as any)
      .catch(() => {})

    res.json({
      id: credential.id,
      key: credential.key,
      value: decryptedValue,
    })
  } catch (error: any) {
    console.error('Error revealing credential:', error)
    res.status(500).json({ error: 'Failed to reveal credential' })
  }
})
