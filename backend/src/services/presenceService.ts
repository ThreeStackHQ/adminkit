import pool from '../db/pool.js'

const PRESENCE_TIMEOUT_MINUTES = 15

const USER_ALIASES: Record<string, string> = {
  '345735817': 'ruud',
}

class PresenceService {
  async recordPresence(
    userId: string,
    platform: string,
    action?: string
  ): Promise<void> {
    const resolvedId = USER_ALIASES[userId] ?? userId.toLowerCase()

    await pool.query(
      `INSERT INTO office_presence (user_id, platform, last_activity, last_action, updated_at)
       VALUES ($1, $2, NOW(), $3, NOW())
       ON CONFLICT (user_id, platform)
       DO UPDATE SET last_activity = NOW(), last_action = COALESCE($3, office_presence.last_action), updated_at = NOW()`,
      [resolvedId, platform, action ?? null]
    )
  }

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

    // postgres.js returns snake_case column names
    return (rows as unknown as Array<{
      user_id: string
      platform: string
      last_activity: string
      last_action: string | null
    }>).map((row) => ({
      userId: row.user_id,
      present: true,
      lastPlatform: row.platform,
      lastActivity: new Date(row.last_activity).toISOString(),
      lastAction: row.last_action,
    }))
  }

  async heartbeat(userName: string): Promise<void> {
    await this.recordPresence(userName.toLowerCase(), 'opshub', 'Active on OpsHub')
  }
}

export const presenceService = new PresenceService()
