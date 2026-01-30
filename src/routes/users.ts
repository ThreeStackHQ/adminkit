import { Router } from 'express'
import { db, users } from '../db/index.js'
import { eq } from 'drizzle-orm'
import { z } from 'zod'

export const usersRouter = Router()

// GET /api/users - List all users
usersRouter.get('/', async (req, res) => {
  try {
    const result = await db.query.users.findMany({
      orderBy: (users, { asc }) => [asc(users.name)],
    })

    res.json(result.map((u) => ({ id: u.id, name: u.name, email: u.email })))
  } catch (error) {
    console.error('Error fetching users:', error)
    res.status(500).json({ error: 'Failed to fetch users' })
  }
})

const updateProfileSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  email: z.string().email().optional(),
})

// PATCH /api/users/:id - Update user profile
usersRouter.patch('/:id', async (req, res) => {
  try {
    const { id } = req.params
    const validation = updateProfileSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const updateData: any = { ...validation.data, updatedAt: new Date() }

    const [updated] = await db
      .update(users)
      .set(updateData)
      .where(eq(users.id, id))
      .returning()

    if (!updated) {
      return res.status(404).json({ error: 'User not found' })
    }

    res.json({ id: updated.id, name: updated.name, email: updated.email })
  } catch (error) {
    console.error('Error updating user:', error)
    res.status(500).json({ error: 'Failed to update user' })
  }
})

// PATCH /api/users/:id/github-token - Update GitHub token
usersRouter.patch('/:id/github-token', async (req, res) => {
  try {
    const { id } = req.params
    const { githubToken } = req.body

    if (typeof githubToken !== 'string') {
      return res.status(400).json({ error: 'githubToken must be a string' })
    }

    const [updated] = await db
      .update(users)
      .set({ githubToken, updatedAt: new Date() } as any)
      .where(eq(users.id, id))
      .returning()

    if (!updated) {
      return res.status(404).json({ error: 'User not found' })
    }

    res.json({ success: true })
  } catch (error) {
    console.error('Error updating GitHub token:', error)
    res.status(500).json({ error: 'Failed to update GitHub token' })
  }
})
