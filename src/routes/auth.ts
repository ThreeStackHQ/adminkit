import { Router } from 'express'
import { db, users, passwordResetTokens } from '../db/index.js'
import { eq, and, gt, isNull } from 'drizzle-orm'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import { signToken, verifyToken } from '../middleware/auth.js'
import { sendPasswordResetEmail } from '../services/email.js'

export const authRouter = Router()

const signinSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

// POST /api/auth/signin
authRouter.post('/signin', async (req, res) => {
  try {
    const validation = signinSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: 'Invalid email or password' })
    }

    const { email, password } = validation.data

    const user = await db.query.users.findFirst({
      where: eq(users.email, email),
    })

    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: 'Invalid email or password' })
    }

    const valid = await bcrypt.compare(password, user.passwordHash)
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' })
    }

    const token = signToken({ id: user.id, email: user.email, name: user.name })

    res.json({
      token,
      user: { id: user.id, email: user.email, name: user.name },
    })
  } catch (error) {
    console.error('Error signing in:', error)
    res.status(500).json({ error: 'Failed to sign in' })
  }
})

// GET /api/auth/me
authRouter.get('/me', async (req, res) => {
  try {
    const header = req.headers.authorization
    if (!header?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Not authenticated' })
    }

    const token = header.slice(7)
    let payload
    try {
      payload = verifyToken(token)
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token' })
    }

    const user = await db.query.users.findFirst({
      where: eq(users.id, payload.id),
    })

    if (!user) {
      return res.status(401).json({ error: 'User not found' })
    }

    res.json({ id: user.id, email: user.email, name: user.name, role: user.role ?? 'member' })
  } catch (error) {
    console.error('Error fetching user:', error)
    res.status(500).json({ error: 'Failed to fetch user' })
  }
})

// POST /api/auth/forgot-password
authRouter.post('/forgot-password', async (req, res) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body)

    // Always return success to prevent email enumeration
    const user = await db.query.users.findFirst({
      where: eq(users.email, email),
    })

    if (user) {
      const token = crypto.randomBytes(32).toString('hex')
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000) // 1 hour

      await db.insert(passwordResetTokens).values({
        userId: user.id,
        token,
        expiresAt,
      } as any)

      sendPasswordResetEmail(email, user.name || '', token).catch((err) => {
        console.error('Failed to send reset email:', err)
      })
    }

    res.json({ success: true })
  } catch (error) {
    console.error('Error in forgot-password:', error)
    res.status(500).json({ error: 'Failed to process request' })
  }
})

// POST /api/auth/reset-password
authRouter.post('/reset-password', async (req, res) => {
  try {
    const { token, password } = z
      .object({
        token: z.string().min(1),
        password: z.string().min(6),
      })
      .parse(req.body)

    const resetToken = await db.query.passwordResetTokens.findFirst({
      where: and(
        eq(passwordResetTokens.token, token),
        gt(passwordResetTokens.expiresAt, new Date()),
        isNull(passwordResetTokens.usedAt)
      ),
    })

    if (!resetToken) {
      return res.status(400).json({ error: 'Invalid or expired reset link' })
    }

    const hash = await bcrypt.hash(password, 10)

    // Update password and mark token as used
    await db
      .update(users)
      .set({ passwordHash: hash, updatedAt: new Date() } as any)
      .where(eq(users.id, resetToken.userId))

    await db
      .update(passwordResetTokens)
      .set({ usedAt: new Date() } as any)
      .where(eq(passwordResetTokens.id, resetToken.id))

    res.json({ success: true })
  } catch (error) {
    console.error('Error in reset-password:', error)
    res.status(500).json({ error: 'Failed to reset password' })
  }
})
