import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import { presenceService } from './presenceService.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Agent metadata
const AGENTS = [
  {
    id: 'quint',
    name: 'Quint',
    emoji: '🔥',
    role: 'AI Assistant',
    zone: 'codevierHQ',
    position: { x: 5, y: 3 },
    wakeSchedule: '24/7',
    sessionPath: '/home/quint/.openclaw/agents/main/sessions',
  },
  {
    id: 'corey',
    name: 'Corey',
    emoji: '🧠',
    role: 'Backend Developer',
    zone: 'codevierHQ',
    position: { x: 8, y: 3 },
    wakeSchedule: 'On-demand',
    sessionPath: '/home/quint/sonnet-agents/.openclaw/agents/corey/sessions',
  },
  {
    id: 'pixie',
    name: 'Pixie',
    emoji: '🎨',
    role: 'Frontend Developer',
    zone: 'codevierHQ',
    position: { x: 11, y: 3 },
    wakeSchedule: 'On-demand',
    sessionPath: '/home/quint/sonnet-agents/.openclaw/agents/pixie/sessions',
  },
  {
    id: 'wally',
    name: 'Wally',
    emoji: '🛡️',
    role: 'DevOps Engineer',
    zone: 'codevierHQ',
    position: { x: 5, y: 8 },
    wakeSchedule: 'On-demand',
    sessionPath: '/home/quint/sonnet-agents/.openclaw/agents/wally/sessions',
  },
  {
    id: 'sage',
    name: 'Sage',
    emoji: '🧠',
    role: 'ThreeStack Architect',
    zone: 'threestack',
    position: { x: 8, y: 12 },
    wakeSchedule: 'On-demand',
    sessionPath: '/home/quint/.openclaw/agents/sage/sessions',
  },
  {
    id: 'bolt',
    name: 'Bolt',
    emoji: '⚡',
    role: 'ThreeStack Backend',
    zone: 'threestack',
    position: { x: 11, y: 12 },
    wakeSchedule: 'On-demand',
    sessionPath: '/home/quint/.openclaw/agents/bolt/sessions',
  },
  {
    id: 'wren',
    name: 'Wren',
    emoji: '🕊️',
    role: 'ThreeStack Frontend',
    zone: 'threestack',
    position: { x: 14, y: 12 },
    wakeSchedule: 'On-demand',
    sessionPath: '/home/quint/.openclaw/agents/wren/sessions',
  },
]

const TEAM_MEMBERS = [
  {
    id: 'ruud',
    name: 'Ruud',
    emoji: '👨‍💻',
    role: 'Co-founder',
    position: { x: 8, y: 5 },
  },
  {
    id: 'roland',
    name: 'Roland',
    emoji: '👨‍💼',
    role: 'Co-founder',
    position: { x: 11, y: 5 },
  },
  {
    id: 'marijn',
    name: 'Marijn',
    emoji: '👨‍🔧',
    role: 'Co-founder',
    position: { x: 14, y: 5 },
  },
  {
    id: 'bas',
    name: 'Bas',
    emoji: '👨‍🎨',
    role: 'Team Member',
    position: { x: 5, y: 5 },
  },
]

interface AgentStatus {
  id: string
  name: string
  emoji: string
  role: string
  zone: string
  status: 'working' | 'idle' | 'offline'
  position: { x: number; y: number }
  currentTask: string | null
  lastActivity: string | null
  wakeSchedule: string
  recentStandup: string | null
}

interface TeamMemberStatus {
  id: string
  name: string
  emoji: string
  role: string
  present: boolean
  position: { x: number; y: number }
  status: 'offline'
  lastActivity: string | null
  lastPlatform: string | null
  lastAction: string | null
}

interface OfficeStatus {
  agents: AgentStatus[]
  teamMembers: TeamMemberStatus[]
  interactions: any[]
  timestamp: string
}

// Simple in-memory cache
let cachedStatus: OfficeStatus | null = null
let cacheTimestamp = 0
const CACHE_TTL = 5000 // 5 seconds

class OfficeService {
  /**
   * Get the newest session file in a directory
   */
  private async getNewestSessionFile(sessionPath: string): Promise<string | null> {
    try {
      const files = await fs.readdir(sessionPath)
      const jsonlFiles = files.filter((f) => f.endsWith('.jsonl'))

      if (jsonlFiles.length === 0) return null

      // Get file stats and find the newest by mtime
      const fileStats = await Promise.all(
        jsonlFiles.map(async (file) => {
          const filePath = path.join(sessionPath, file)
          const stats = await fs.stat(filePath)
          return { file: filePath, mtime: stats.mtime }
        })
      )

      fileStats.sort((a, b) => b.mtime.getTime() - a.mtime.getTime())
      return fileStats[0].file
    } catch (error) {
      // Directory doesn't exist or permission error
      return null
    }
  }

  /**
   * Determine agent status based on session file mtime
   */
  private async getAgentStatus(sessionPath: string): Promise<{
    status: 'working' | 'idle' | 'offline'
    lastActivity: string | null
    currentTask: string | null
  }> {
    const sessionFile = await this.getNewestSessionFile(sessionPath)

    if (!sessionFile) {
      return { status: 'offline', lastActivity: null, currentTask: null }
    }

    try {
      const stats = await fs.stat(sessionFile)
      const now = Date.now()
      const ageMs = now - stats.mtime.getTime()
      const ageMinutes = ageMs / 1000 / 60

      let status: 'working' | 'idle' | 'offline'
      if (ageMinutes < 5) {
        status = 'working'
      } else if (ageMinutes < 15) {
        status = 'idle'
      } else {
        status = 'offline'
      }

      // Try to extract current task from session file
      let currentTask: string | null = null
      try {
        const content = await fs.readFile(sessionFile, 'utf-8')
        const lines = content.trim().split('\n')
        
        // Look for recent tool calls in the last few lines
        for (let i = lines.length - 1; i >= Math.max(0, lines.length - 20); i--) {
          try {
            const event = JSON.parse(lines[i])
            
            // Look for exec, browser, or other work-related tools
            if (event.type === 'tool_call' && event.data?.name) {
              const toolName = event.data.name
              const params = event.data.params || {}
              
              if (toolName === 'exec' && params.command) {
                currentTask = `Running: ${params.command.slice(0, 50)}${params.command.length > 50 ? '...' : ''}`
                break
              } else if (toolName === 'browser') {
                currentTask = 'Browser automation'
                break
              } else if (toolName === 'message') {
                currentTask = 'Sending messages'
                break
              } else if (toolName === 'Write' || toolName === 'Edit') {
                currentTask = 'Editing files'
                break
              }
            }
          } catch {
            // Skip malformed lines
            continue
          }
        }
      } catch {
        // Can't read file content, no task info
      }

      return {
        status,
        lastActivity: stats.mtime.toISOString(),
        currentTask,
      }
    } catch (error) {
      return { status: 'offline', lastActivity: null, currentTask: null }
    }
  }

  /**
   * Get aggregated office status
   */
  async getStatus(): Promise<OfficeStatus> {
    // Check cache
    const now = Date.now()
    if (cachedStatus && now - cacheTimestamp < CACHE_TTL) {
      return cachedStatus
    }

    // Aggregate agent statuses
    const agentStatuses = await Promise.all(
      AGENTS.map(async (agent) => {
        const { status, lastActivity, currentTask } = await this.getAgentStatus(agent.sessionPath)

        return {
          id: agent.id,
          name: agent.name,
          emoji: agent.emoji,
          role: agent.role,
          zone: agent.zone,
          status,
          position: agent.position,
          currentTask,
          lastActivity,
          wakeSchedule: agent.wakeSchedule,
          recentStandup: null, // TODO: fetch from memory/standup logs
          isAgent: true as const,
        }
      })
    )

    // Team members: check presence from DB
    let presentMembers: Array<{
      userId: string
      present: boolean
      lastPlatform: string
      lastActivity: string
      lastAction: string | null
    }> = []
    try {
      presentMembers = await presenceService.getPresent()
    } catch {
      // DB not available — all offline
    }

    const presenceMap = new Map(presentMembers.map((p) => [p.userId, p]))

    const teamMemberStatuses = TEAM_MEMBERS.map((member) => {
      const presence = presenceMap.get(member.id)
      return {
        id: member.id,
        name: member.name,
        emoji: member.emoji,
        role: member.role,
        present: !!presence,
        position: member.position,
        status: presence ? ('working' as const) : ('offline' as const),
        lastActivity: presence?.lastActivity ?? null,
        lastPlatform: presence?.lastPlatform ?? null,
        lastAction: presence?.lastAction ?? null,
      }
    })

    const result: OfficeStatus = {
      agents: agentStatuses,
      teamMembers: teamMemberStatuses,
      interactions: [], // TODO: detect active briefings/meetings
      timestamp: new Date().toISOString(),
    }

    // Update cache
    cachedStatus = result
    cacheTimestamp = now

    return result
  }
}

export const officeService = new OfficeService()
