import { Router } from 'express'
import { officeService } from '../services/officeService.js'
import { presenceService } from '../services/presenceService.js'
import { broadcastOfficeNow } from '../services/officeBroadcaster.js'

export const officeRouter = Router()

/**
 * GET /api/office/status
 * Returns real-time status of all agents and team members
 */
officeRouter.get('/status', async (req, res) => {
  try {
    const status = await officeService.getStatus()
    res.json(status)
  } catch (error) {
    console.error('Error fetching office status:', error)
    res.status(500).json({
      error: 'Failed to fetch office status',
      timestamp: new Date().toISOString()
    })
  }
})

/**
 * POST /api/office/heartbeat
 * Frontend heartbeat — marks the current user as present in the office.
 */
officeRouter.post('/heartbeat', async (req, res) => {
  try {
    const user = (req as any).user
    if (!user?.name) {
      return res.status(400).json({ error: 'No user context' })
    }
    await presenceService.heartbeat(user.name)
    broadcastOfficeNow()
    res.json({ ok: true })
  } catch (error) {
    console.error('Error recording heartbeat:', error)
    res.status(500).json({ error: 'Failed to record heartbeat' })
  }
})

/**
 * POST /api/office/presence
 * External presence event (from Discord bot, Telegram webhook, GitHub webhook).
 * Expects: { userId, platform, action? }
 * Protected by Quint API key (X-Quint-Key header).
 */
officeRouter.post('/presence', async (req, res) => {
  try {
    const quintKey = req.headers['x-quint-key'] as string
    const expectedKey = process.env.QUINT_API_KEY
    if (!quintKey || quintKey !== expectedKey) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const { userId, platform, action } = req.body
    if (!userId || !platform) {
      return res.status(400).json({ error: 'userId and platform required' })
    }

    await presenceService.recordPresence(userId, platform, action)
    broadcastOfficeNow()
    res.json({ ok: true })
  } catch (error) {
    console.error('Error recording presence:', error)
    res.status(500).json({ error: 'Failed to record presence' })
  }
})
