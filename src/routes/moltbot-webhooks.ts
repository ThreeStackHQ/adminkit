import { Router } from 'express'
import { db, moltbotCommands, moltbotSessions } from '../db/index.js'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import crypto from 'crypto'

export const moltbotWebhooksRouter = Router()

// Webhook signature verification
function verifyMoltbotSignature(
  payload: string,
  signature: string | undefined,
  secret: string
): boolean {
  if (!signature || !secret) return true // Skip if not configured

  const hmac = crypto.createHmac('sha256', secret)
  const digest = hmac.update(payload).digest('hex')

  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(digest))
}

// Validation schemas
const commandProgressSchema = z.object({
  commandId: z.string().uuid(),
  sessionId: z.string().uuid(),
  status: z.enum(['started', 'progress', 'completed', 'failed']),
  progress: z
    .object({
      step: z.string(),
      percent: z.number().min(0).max(100),
      message: z.string().optional(),
    })
    .optional(),
  result: z.any().optional(),
  error: z.string().optional(),
})

// Middleware to verify webhook signature
const verifySignature = (req: any, res: any, next: any) => {
  const signature = req.headers['x-moltbot-signature'] as string
  const secret = process.env.MOLTBOT_WEBHOOK_SECRET

  if (secret) {
    const payload = JSON.stringify(req.body)
    if (!verifyMoltbotSignature(payload, signature, secret)) {
      return res.status(401).json({ error: 'Invalid signature' })
    }
  }

  next()
}

// POST /api/webhooks/moltbot/command-started
moltbotWebhooksRouter.post(
  '/command-started',
  verifySignature,
  async (req, res) => {
    try {
      const validation = commandProgressSchema.safeParse(req.body)
      if (!validation.success) {
        return res.status(400).json({ error: validation.error.errors })
      }

      const { commandId } = validation.data

      await db
        .update(moltbotCommands)
        .set({ status: 'processing' } as any)
        .where(eq(moltbotCommands.id, commandId))

      console.log(`MoltBot command started: ${commandId}`)

      res.json({ success: true })
    } catch (error) {
      console.error('Error handling command-started:', error)
      res.status(500).json({ error: 'Failed to process webhook' })
    }
  }
)

// POST /api/webhooks/moltbot/command-progress
moltbotWebhooksRouter.post(
  '/command-progress',
  verifySignature,
  async (req, res) => {
    try {
      const validation = commandProgressSchema.safeParse(req.body)
      if (!validation.success) {
        return res.status(400).json({ error: validation.error.errors })
      }

      const { commandId, progress } = validation.data

      // Log progress (could be sent via WebSocket to frontend)
      console.log(
        `MoltBot command progress: ${commandId} - ${progress?.step} (${progress?.percent}%)`
      )

      // TODO: Broadcast progress via WebSocket to connected clients

      res.json({ success: true })
    } catch (error) {
      console.error('Error handling command-progress:', error)
      res.status(500).json({ error: 'Failed to process webhook' })
    }
  }
)

// POST /api/webhooks/moltbot/command-completed
moltbotWebhooksRouter.post(
  '/command-completed',
  verifySignature,
  async (req, res) => {
    try {
      const validation = commandProgressSchema.safeParse(req.body)
      if (!validation.success) {
        return res.status(400).json({ error: validation.error.errors })
      }

      const { commandId, result } = validation.data

      await db
        .update(moltbotCommands)
        .set({
          status: 'completed',
          result,
          completedAt: new Date(),
        } as any)
        .where(eq(moltbotCommands.id, commandId))

      console.log(`MoltBot command completed: ${commandId}`)

      res.json({ success: true })
    } catch (error) {
      console.error('Error handling command-completed:', error)
      res.status(500).json({ error: 'Failed to process webhook' })
    }
  }
)

// POST /api/webhooks/moltbot/command-failed
moltbotWebhooksRouter.post(
  '/command-failed',
  verifySignature,
  async (req, res) => {
    try {
      const validation = commandProgressSchema.safeParse(req.body)
      if (!validation.success) {
        return res.status(400).json({ error: validation.error.errors })
      }

      const { commandId, error: errorMsg } = validation.data

      await db
        .update(moltbotCommands)
        .set({
          status: 'failed',
          errorMessage: errorMsg,
          completedAt: new Date(),
        } as any)
        .where(eq(moltbotCommands.id, commandId))

      console.error(`MoltBot command failed: ${commandId} - ${errorMsg}`)

      res.json({ success: true })
    } catch (error) {
      console.error('Error handling command-failed:', error)
      res.status(500).json({ error: 'Failed to process webhook' })
    }
  }
)

// POST /api/webhooks/moltbot/session-started - New session started
moltbotWebhooksRouter.post(
  '/session-started',
  verifySignature,
  async (req, res) => {
    try {
      const { userId, channel, channelId } = req.body

      const [session] = await db
        .insert(moltbotSessions)
        .values({
          userId: userId ?? null,
          channel: channel || 'web',
          channelId: channelId ?? null,
        } as any)
        .returning()

      console.log(`MoltBot session started: ${session.id}`)

      res.json({ success: true, sessionId: session.id })
    } catch (error) {
      console.error('Error handling session-started:', error)
      res.status(500).json({ error: 'Failed to process webhook' })
    }
  }
)

// POST /api/webhooks/moltbot/session-ended - Session ended
moltbotWebhooksRouter.post(
  '/session-ended',
  verifySignature,
  async (req, res) => {
    try {
      const { sessionId } = req.body

      await db
        .update(moltbotSessions)
        .set({
          active: false,
          lastActivity: new Date(),
        } as any)
        .where(eq(moltbotSessions.id, sessionId))

      console.log(`MoltBot session ended: ${sessionId}`)

      res.json({ success: true })
    } catch (error) {
      console.error('Error handling session-ended:', error)
      res.status(500).json({ error: 'Failed to process webhook' })
    }
  }
)
