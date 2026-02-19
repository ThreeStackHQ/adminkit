import pool from '../db/pool.js'

// Agent metadata
const AGENTS = [
  { id: 'quint', name: 'Quint', emoji: '🔥', role: 'AI Assistant', zone: 'codevierHQ', position: { x: 5, y: 3 }, wakeSchedule: '24/7' },
  { id: 'corey', name: 'Corey', emoji: '🧠', role: 'Backend Developer', zone: 'codevierHQ', position: { x: 8, y: 3 }, wakeSchedule: 'On-demand' },
  { id: 'pixie', name: 'Pixie', emoji: '🎨', role: 'Frontend Developer', zone: 'codevierHQ', position: { x: 11, y: 3 }, wakeSchedule: 'On-demand' },
  { id: 'wally', name: 'Wally', emoji: '🛡️', role: 'DevOps Engineer', zone: 'codevierHQ', position: { x: 5, y: 8 }, wakeSchedule: 'On-demand' },
  { id: 'sage', name: 'Sage', emoji: '🧠', role: 'ThreeStack Architect', zone: 'threestack', position: { x: 8, y: 12 }, wakeSchedule: 'On-demand' },
  { id: 'bolt', name: 'Bolt', emoji: '⚡', role: 'ThreeStack Backend', zone: 'threestack', position: { x: 11, y: 12 }, wakeSchedule: 'On-demand' },
  { id: 'wren', name: 'Wren', emoji: '🕊️', role: 'ThreeStack Frontend', zone: 'threestack', position: { x: 14, y: 12 }, wakeSchedule: 'On-demand' },
]

const TEAM_MEMBERS = [
  { id: 'ruud', name: 'Ruud', emoji: '👨‍💻', role: 'Co-founder', position: { x: 8, y: 5 } },
  { id: 'roland', name: 'Roland', emoji: '👨‍💼', role: 'Co-founder', position: { x: 11, y: 5 } },
  { id: 'marijn', name: 'Marijn', emoji: '👨‍🔧', role: 'Co-founder', position: { x: 14, y: 5 } },
  { id: 'bas', name: 'Bas', emoji: '👨‍🎨', role: 'Team Member', position: { x: 5, y: 5 } },
]

interface OfficeStatus {
  agents: Array<{
    id: string; name: string; emoji: string; role: string; zone: string
    status: 'working' | 'idle' | 'offline'; position: { x: number; y: number }
    currentTask: string | null; lastActivity: string | null
    wakeSchedule: string; recentStandup: string | null; isAgent: true
  }>
  teamMembers: Array<{
    id: string; name: string; emoji: string; role: string
    present: boolean; position: { x: number; y: number }
    status: 'working' | 'offline'; lastActivity: string | null
    lastPlatform: string | null; lastAction: string | null
  }>
  interactions: unknown[]
  timestamp: string
}

// Simple in-memory cache
let cachedStatus: OfficeStatus | null = null
let cacheTimestamp = 0
const CACHE_TTL = 5000

class OfficeService {
  /**
   * Get aggregated office status.
   * Reads ALL status from the office_presence DB table.
   * Agent status is synced by a host cron script (sync-agent-status.sh).
   * Team member status comes from heartbeat/presence API calls.
   */
  async getStatus(): Promise<OfficeStatus> {
    const now = Date.now()
    if (cachedStatus && now - cacheTimestamp < CACHE_TTL) {
      return cachedStatus
    }

    // Read all presence records from DB
    let presenceRows: Array<{
      user_id: string
      platform: string
      last_activity: Date
      last_action: string | null
    }> = []

    try {
      const result = await pool.query(
        `SELECT user_id, platform, last_activity, last_action
         FROM office_presence
         WHERE last_activity > NOW() - INTERVAL '60 minutes'
         ORDER BY user_id, last_activity DESC`
      )
      presenceRows = result.rows as unknown as typeof presenceRows
    } catch {
      // DB unavailable
    }

    // Build presence map: user_id → { status, task, lastActivity, platform }
    const presenceMap = new Map<string, {
      status: 'working' | 'idle' | 'offline'
      task: string | null
      lastActivity: string
      platform: string
    }>()

    for (const row of presenceRows) {
      const userId = row.user_id
      if (presenceMap.has(userId)) continue // already have newest

      const lastAction = row.last_action ?? ''
      const platform = row.platform

      if (platform === 'agent') {
        // Agent status synced by cron: last_action = "working|task description" or "idle|" or "offline|"
        const [status, task] = lastAction.split('|', 2)
        presenceMap.set(userId, {
          status: (status === 'working' || status === 'idle') ? status : 'offline',
          task: task || null,
          lastActivity: new Date(row.last_activity).toISOString(),
          platform,
        })
      } else {
        // Team member presence (opshub, discord, telegram, github)
        const ageMs = Date.now() - new Date(row.last_activity).getTime()
        const ageMinutes = ageMs / 1000 / 60
        presenceMap.set(userId, {
          status: ageMinutes < 15 ? 'working' : 'offline',
          task: lastAction || null,
          lastActivity: new Date(row.last_activity).toISOString(),
          platform,
        })
      }
    }

    // Build agent statuses
    const agentStatuses = AGENTS.map((agent) => {
      const presence = presenceMap.get(agent.id)
      return {
        id: agent.id,
        name: agent.name,
        emoji: agent.emoji,
        role: agent.role,
        zone: agent.zone,
        status: presence?.status ?? 'offline' as const,
        position: agent.position,
        currentTask: presence?.task ?? null,
        lastActivity: presence?.lastActivity ?? null,
        wakeSchedule: agent.wakeSchedule,
        recentStandup: null,
        isAgent: true as const,
      }
    })

    // Build team member statuses
    const teamMemberStatuses = TEAM_MEMBERS.map((member) => {
      const presence = presenceMap.get(member.id)
      const present = presence?.status === 'working'
      return {
        id: member.id,
        name: member.name,
        emoji: member.emoji,
        role: member.role,
        present,
        position: member.position,
        status: present ? 'working' as const : 'offline' as const,
        lastActivity: presence?.lastActivity ?? null,
        lastPlatform: presence?.platform ?? null,
        lastAction: presence?.task ?? null,
      }
    })

    const result: OfficeStatus = {
      agents: agentStatuses,
      teamMembers: teamMemberStatuses,
      interactions: [],
      timestamp: new Date().toISOString(),
    }

    cachedStatus = result
    cacheTimestamp = now
    return result
  }
}

export const officeService = new OfficeService()
