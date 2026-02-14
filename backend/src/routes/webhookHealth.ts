import { Router } from 'express'
import pool from '../db/pool.js'

export const webhookHealthRouter = Router()

// GET /api/webhook-health — Events with stats
webhookHealthRouter.get('/', async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 200)
    const offset = Number(req.query.offset) || 0

    const [eventsRes, statsRes] = await Promise.all([
      pool.query(
        `SELECT id, event_type, processed, processed_at, error_message, created_at,
                payload->>'action' as action,
                payload->'repository'->>'full_name' as repo
         FROM webhook_events
         ORDER BY created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset]
      ),
      pool.query(`
        SELECT
          COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours') as today,
          COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours' AND processed = true AND error_message IS NULL) as today_success,
          COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours') as today_total,
          COUNT(*) FILTER (WHERE error_message IS NOT NULL AND created_at > NOW() - INTERVAL '7 days') as recent_failures
        FROM webhook_events
      `),
    ])

    const s = statsRes.rows[0]
    const todayTotal = Number(s.today_total) || 0
    const todaySuccess = Number(s.today_success) || 0

    res.json({
      stats: {
        today: Number(s.today) || 0,
        successRate: todayTotal > 0 ? Math.round((todaySuccess / todayTotal) * 100) : 100,
        recentFailures: Number(s.recent_failures) || 0,
      },
      events: eventsRes.rows.map((e: any) => ({
        id: e.id,
        eventType: e.event_type,
        action: e.action,
        repo: e.repo,
        processed: e.processed,
        processedAt: e.processed_at,
        errorMessage: e.error_message,
        createdAt: e.created_at,
      })),
    })
  } catch (error) {
    console.error('Error fetching webhook health:', error)
    res.status(500).json({ error: 'Failed to fetch webhook health' })
  }
})

// GET /api/webhook-health/:id — Single event with full payload
webhookHealthRouter.get('/:id', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM webhook_events WHERE id = $1`,
      [req.params.id]
    )
    if (!rows[0]) return res.status(404).json({ error: 'Event not found' })

    const e = rows[0] as any
    res.json({
      id: e.id,
      eventType: e.event_type,
      payload: e.payload,
      processed: e.processed,
      processedAt: e.processed_at,
      errorMessage: e.error_message,
      createdAt: e.created_at,
    })
  } catch (error) {
    console.error('Error fetching webhook event:', error)
    res.status(500).json({ error: 'Failed to fetch event' })
  }
})

// POST /api/webhook-health/:id/retry — Re-process a failed webhook
webhookHealthRouter.post('/:id/retry', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM webhook_events WHERE id = $1`,
      [req.params.id]
    )
    if (!rows[0]) return res.status(404).json({ error: 'Event not found' })

    // Reset processing state
    await pool.query(
      `UPDATE webhook_events SET processed = false, error_message = NULL, processed_at = NULL WHERE id = $1`,
      [req.params.id]
    )

    res.json({ ok: true, message: 'Webhook reset for reprocessing' })
  } catch (error) {
    console.error('Error retrying webhook:', error)
    res.status(500).json({ error: 'Failed to retry webhook' })
  }
})
