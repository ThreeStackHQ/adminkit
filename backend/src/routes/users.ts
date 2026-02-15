import { Router } from 'express'
import { db, users } from '../db/index.js'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { requireAuth } from '../middleware/auth.js'

export const usersRouter = Router()

// GET /api/users - List all users
usersRouter.get('/', requireAuth, async (req, res) => {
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

// GET /api/users/me - Get current user profile
usersRouter.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await db.query.users.findFirst({
      where: eq(users.id, req.user!.id),
    })

    if (!user) {
      return res.status(404).json({ error: 'User not found' })
    }

    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      profileColor: user.profileColor,
    })
  } catch (error) {
    console.error('Error fetching current user:', error)
    res.status(500).json({ error: 'Failed to fetch user profile' })
  }
})

const updateProfileSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  email: z.string().email().optional(),
})

const updateMyProfileSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  profileColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Must be a valid hex color (e.g., #FF5733)').nullable().optional(),
})

// PATCH /api/users/me/profile - Update current user's profile
usersRouter.patch('/me/profile', requireAuth, async (req, res) => {
  try {
    const validation = updateMyProfileSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    // Short-circuit if no fields to update
    const fieldsToUpdate = Object.fromEntries(
      Object.entries(validation.data).filter(([, v]) => v !== undefined)
    )
    if (Object.keys(fieldsToUpdate).length === 0) {
      const current = await db.query.users.findFirst({
        where: eq(users.id, req.user!.id),
      })
      if (!current) {
        return res.status(404).json({ error: 'User not found' })
      }
      return res.json({
        id: current.id,
        name: current.name,
        email: current.email,
        role: current.role,
        profileColor: current.profileColor,
      })
    }

    const updateData: Record<string, unknown> = { ...fieldsToUpdate, updatedAt: new Date() }

    const [updated] = await db
      .update(users)
      .set(updateData)
      .where(eq(users.id, req.user!.id))
      .returning()

    if (!updated) {
      return res.status(404).json({ error: 'User not found' })
    }

    res.json({
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
      profileColor: updated.profileColor,
    })
  } catch (error) {
    console.error('Error updating profile:', error)
    res.status(500).json({ error: 'Failed to update profile' })
  }
})

// PATCH /api/users/:id - Update user profile
usersRouter.patch('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params
    const validation = updateProfileSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const updateData: Record<string, unknown> = { ...validation.data, updatedAt: new Date() }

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
