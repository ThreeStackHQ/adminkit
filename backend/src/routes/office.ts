import { Router } from 'express'
import { officeService } from '../services/officeService.js'

export const officeRouter = Router()

/**
 * GET /api/office/status
 * Returns real-time status of all agents and team members for Virtual Office visualization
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
