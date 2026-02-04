import { Router } from 'express'
import * as moltbotService from '../services/moltbotService.js'
import { z } from 'zod'

export const moltbotRouter = Router()

// Zod schemas
const createSessionSchema = z.object({
  userId: z.string().min(1).max(100),
  channel: z.enum(['web', 'slack', 'whatsapp', 'discord']).optional().default('web'),
})

// POST /api/moltbot/sessions - Create a new chat session
moltbotRouter.post('/sessions', async (req, res) => {
  try {
    const validation = createSessionSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { userId, channel } = validation.data
    const session = await moltbotService.createSession(userId, channel)
    res.status(201).json(session)
  } catch (error) {
    console.error('Error creating session:', error)
    res.status(500).json({ error: 'Failed to create session' })
  }
})

// POST /api/moltbot/sessions/:sessionId/end - End a session
moltbotRouter.post('/sessions/:sessionId/end', async (req, res) => {
  try {
    await moltbotService.endSession(req.params.sessionId)
    res.json({ success: true })
  } catch (error) {
    console.error('Error ending session:', error)
    res.status(500).json({ error: 'Failed to end session' })
  }
})

// GET /api/moltbot/sessions/:sessionId/history - Get session command history
moltbotRouter.get('/sessions/:sessionId/history', async (req, res) => {
  try {
    const history = await moltbotService.getSessionHistory(req.params.sessionId)
    res.json(history)
  } catch (error) {
    console.error('Error fetching history:', error)
    res.status(500).json({ error: 'Failed to fetch history' })
  }
})

// POST /api/moltbot/chat - Send a chat message
moltbotRouter.post('/chat', async (req, res) => {
  try {
    const schema = z.object({
      sessionId: z.string().uuid(),
      message: z.string().min(1).max(5000),
    })

    const validation = schema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { sessionId, message } = validation.data
    const result = await moltbotService.processChat(sessionId, message)

    res.json(result)
  } catch (error) {
    console.error('Error processing chat:', error)
    res.status(500).json({ error: 'Failed to process message' })
  }
})

// POST /api/moltbot/command - Send a direct command
moltbotRouter.post('/command', async (req, res) => {
  try {
    const schema = z.object({
      sessionId: z.string().uuid(),
      command: z.string().min(1),
      payload: z.record(z.any()).optional(),
    })

    const validation = schema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { sessionId, command, payload } = validation.data
    const result = await moltbotService.sendCommand(sessionId, command, payload)

    res.json(result)
  } catch (error) {
    console.error('Error sending command:', error)
    res.status(500).json({ error: 'Failed to send command' })
  }
})

// GET /api/moltbot/commands/:commandId - Get command status
moltbotRouter.get('/commands/:commandId', async (req, res) => {
  try {
    const status = await moltbotService.getCommandStatus(req.params.commandId)
    if (!status) {
      return res.status(404).json({ error: 'Command not found' })
    }
    res.json(status)
  } catch (error) {
    console.error('Error fetching command:', error)
    res.status(500).json({ error: 'Failed to fetch command status' })
  }
})
