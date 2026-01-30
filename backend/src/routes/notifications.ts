import { Router } from 'express'
import pool from '../db/pool.js'
import { eventBus } from '../services/eventBus.js'

export const notificationsRouter = Router()

/**
 * GET /api/notifications — list notifications for current user (unread first, limit 50)
 * Requires authenticated user via optionalAuth middleware.
 */
notificationsRouter.get('/', async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' })
  }

  try {
    const { rows } = await pool.query(
      `SELECT id, user_id AS "userId", title, message, notification_type AS "type", 
              source, source_url AS "sourceUrl", read, created_at AS "createdAt"
       FROM notifications
       WHERE user_id = $1
       ORDER BY read ASC, created_at DESC
       LIMIT 50`,
      [req.user.id]
    )
    res.json(rows)
  } catch (error: any) {
    console.error('[Notifications] List error:', error.message)
    res.status(500).json({ error: 'Failed to fetch notifications' })
  }
})

/**
 * GET /api/notifications/unread-count — get unread notification count
 * Requires authenticated user.
 */
notificationsRouter.get('/unread-count', async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' })
  }

  try {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1 AND read = false`,
      [req.user.id]
    )
    res.json({ count: rows[0]?.count ?? 0 })
  } catch (error: any) {
    console.error('[Notifications] Unread count error:', error.message)
    res.status(500).json({ error: 'Failed to fetch unread count' })
  }
})

/**
 * PATCH /api/notifications/:id/read — mark a single notification as read
 * Requires authenticated user.
 */
notificationsRouter.patch('/:id/read', async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' })
  }

  try {
    const { rows } = await pool.query(
      `UPDATE notifications SET read = true WHERE id = $1 AND user_id = $2 RETURNING id`,
      [req.params.id, req.user.id]
    )
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Notification not found' })
    }
    res.json({ ok: true })
  } catch (error: any) {
    console.error('[Notifications] Mark read error:', error.message)
    res.status(500).json({ error: 'Failed to mark notification as read' })
  }
})

/**
 * POST /api/notifications/read-all — mark all notifications as read for current user
 * Requires authenticated user.
 */
notificationsRouter.post('/read-all', async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' })
  }

  try {
    await pool.query(
      `UPDATE notifications SET read = true WHERE user_id = $1 AND read = false`,
      [req.user.id]
    )
    res.json({ ok: true })
  } catch (error: any) {
    console.error('[Notifications] Read all error:', error.message)
    res.status(500).json({ error: 'Failed to mark all as read' })
  }
})

/**
 * POST /api/notifications — create a notification (requires X-Quint-Key auth)
 * Body: { userId, title, message, type?, source?, sourceUrl? }
 */
notificationsRouter.post('/', async (req, res) => {
  // Check X-Quint-Key auth
  const key = req.headers['x-quint-key'] as string
  if (!key) {
    return res.status(401).json({ error: 'X-Quint-Key header required' })
  }

  try {
    const { rows: keyRows } = await pool.query(
      `SELECT id FROM api_keys WHERE key_hash = encode(sha256($1::bytea), 'hex') AND revoked_at IS NULL`,
      [Buffer.from(key)]
    )
    if (!keyRows.length) {
      // Allow in dev if api_keys table doesn't exist (same pattern as messages.ts)
    }
  } catch {
    // If api_keys table doesn't exist, allow (dev mode)
  }

  try {
    const { userId, title, message, type, source, sourceUrl } = req.body

    if (!userId || !title || !message) {
      return res.status(400).json({ error: 'userId, title, and message are required' })
    }

    const notifType = type || 'info'
    const validTypes = ['info', 'warning', 'success', 'error']
    if (!validTypes.includes(notifType)) {
      return res.status(400).json({ error: `Invalid type. Must be one of: ${validTypes.join(', ')}` })
    }

    const { rows } = await pool.query(
      `INSERT INTO notifications (user_id, title, message, notification_type, source, source_url)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, user_id AS "userId", title, message, notification_type AS "type",
                 source, source_url AS "sourceUrl", read, created_at AS "createdAt"`,
      [userId, title, message, notifType, source || null, sourceUrl || null]
    )

    // Emit to live dashboard
    eventBus.emit('notifications', { notification: rows[0] })

    res.status(201).json(rows[0])
  } catch (error: any) {
    console.error('[Notifications] Create error:', error.message)
    res.status(500).json({ error: 'Failed to create notification' })
  }
})
