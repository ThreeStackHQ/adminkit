import pool from '../db/pool.js'

const PRESENCE_TIMEOUT_MINUTES = 15

// Map OpsHub user IDs / Discord IDs / Telegram IDs to office character IDs
// This will be extended — for now we match by name (case-insensitive)
const USER_ALIASES: Record<string, string> = {
  // Discord user IDs
  '345735817': 'ruud',      // Telegram ID
  // Add Discord/GitHub IDs as needed
}

interface PresenceRecord {
  userId: string
  platform: string
  lastActivity: Date
  lastAction: string | null
}

class PresenceService {
  /**
   * Record a presence event for a user.
   * Called from Discord bot events, Telegram webhooks, GitHub webhooks, or OpsHub heartbeat.
   */
  async recordPresence(
    userId: string,
    platform: string,
    action?: string
  ): Promise<void> {
    // Resolve alias
    const resolvedId = USER_ALIASES[userId] ?? userId.toLowerCase()

    await pool.query(
      `INSERT INTO office_presence (user_id, platform, last_activity, last_action, updated_at)
       VALUES ($1, $2, NOW(), $3, NOW())
       ON CONFLICT (user_id, platform)
       DO UPDATE SET last_activity = NOW(), last_action = COALESCE($3, office_presence.last_action), updated_at = NOW()`,
      [resolvedId, platform, action ?? null]
    )
  }

  /**
   * Get all currently present team members (active within timeout).
   */
  async getPresent(): Promise<Array<{
    userId: string
    present: boolean
    lastPlatform: string
    lastActivity: string
    lastAction: string | null
  }>> {
    const { rows } = await pool.query(
      `SELECT DISTINCT ON (user_id)
         user_id,
         platform,
         last_activity,
         last_action
       FROM office_presence
       WHERE last_activity > NOW() - INTERVAL '${PRESENCE_TIMEOUT_MINUTES} minutes'
       ORDER BY user_id, last_activity DESC`,
      []
    )

    return (rows as PresenceRecord[]).map((row) => ({
      userId: row.userId ?? (row as Record<string, unknown>).user_id as string,
      present: true,
      lastPlatform: row.platform ?? (row as Record<string, unknown>).platform as string,
      lastActivity: (row.lastActivity ?? (row as Record<string, unknown>).last_activity as Date).toISOString
        ? new Date(row.lastActivity ?? (row as Record<string, unknown>).last_activity as string).toISOString()
        : new Date().toISOString(),
      lastAction: row.lastAction ?? (row as Record<string, unknown>).last_action as string | null,
    }))
  }

  /**
   * Frontend heartbeat — user is active on OpsHub.
   */
  async heartbeat(userName: string): Promise<void> {
    await this.recordPresence(userName.toLowerCase(), 'opshub', 'Active on OpsHub')
  }
}

export const presenceService = new PresenceService()
