import { Router } from 'express'
import fs from 'fs/promises'
import path from 'path'
import { db, playgroundTasks, playgroundProjects, playgroundDocs } from '../db/index.js'
import { eq, and } from 'drizzle-orm'
import { z } from 'zod'

export const playgroundRouter = Router()

// ============================================
// Types
// ============================================

interface AgentConfig {
  id: string
  name: string
  emoji: string
  model: string
  workspace: string
  role: string
}

interface AgentSessionInfo {
  sessionId: string
  updatedAt: number
  label: string
}

interface AgentStatus {
  id: string
  name: string
  emoji: string
  model: string
  role: string
  status: 'idle' | 'thinking' | 'working'
  lastActivity: string | null
  lastActivityTime: string | null
  sessionId: string | null
  memoryExcerpt: string | null
  tokenUsage: { input: number; output: number } | null
}

interface RelayMessage {
  timestamp: string
  from: string
  to: string
  message: string
  status: 'delivered' | 'forbidden' | 'error'
}

interface ActivityEntry {
  timestamp: string
  agent: string
  agentEmoji: string
  type: 'message' | 'tool_use' | 'relay' | 'error'
  summary: string
}

interface SiteHealth {
  url: string
  name: string
  status: 'up' | 'down'
  responseTime: number | null
  lastChecked: string
}

// ============================================
// Constants
// ============================================

const CLAWDBOT_STATE_DIR = process.env.CLAWDBOT_STATE_DIR || '/home/quint/.clawdbot'
const CLAWDBOT_CONFIG = path.join(CLAWDBOT_STATE_DIR, 'clawdbot.json')

const AGENT_ROLES: Record<string, string> = {
  sage: 'Strategist — plans, analyzes, and coordinates',
  bolt: 'Builder — ships fast, writes code, creates things',
  wren: 'Diplomat — networks, communicates, builds relationships',
}

const AGENT_EMOJIS: Record<string, string> = {
  sage: '🧠',
  bolt: '⚡',
  wren: '🕊️',
}

const MONITORED_SITES = [
  { url: 'https://threestack.io', name: 'ThreeStack' },
  { url: 'https://scan.threestack.io', name: 'ThreeStack Scan' },
  { url: 'https://api.threestack.io', name: 'ThreeStack API' },
  { url: 'https://secureapi.threestack.io', name: 'ThreeStack Secure API' },
]

// ============================================
// Helpers
// ============================================

async function readClawdbotConfig(): Promise<any> {
  try {
    const raw = await fs.readFile(CLAWDBOT_CONFIG, 'utf-8')
    return JSON.parse(raw)
  } catch {
    return null
  }
}

async function getAgentConfigs(): Promise<AgentConfig[]> {
  const config = await readClawdbotConfig()
  if (!config?.agents?.list) return []

  return config.agents.list
    .filter((a: any) => a.id !== 'main') // Exclude main (Quint) agent
    .map((a: any) => ({
      id: a.id,
      name: a.name || a.id,
      emoji: AGENT_EMOJIS[a.id] || a.identity?.emoji || '🤖',
      model: a.model || config.agents?.defaults?.model?.primary || 'unknown',
      workspace: a.workspace || `/home/quint/clawd-${a.id}`,
      role: AGENT_ROLES[a.id] || 'Agent',
    }))
}

async function getAgentSessionInfo(agentId: string): Promise<AgentSessionInfo | null> {
  try {
    const sessionsFile = path.join(CLAWDBOT_STATE_DIR, 'agents', agentId, 'sessions', 'sessions.json')
    const raw = await fs.readFile(sessionsFile, 'utf-8')
    const data = JSON.parse(raw)

    // FIX Issue 1: Pick the session with the highest updatedAt
    let mostRecentSession: AgentSessionInfo | null = null
    let maxUpdatedAt = 0

    for (const [key, value] of Object.entries(data)) {
      const sessionData = value as any
      if (sessionData.updatedAt > maxUpdatedAt) {
        maxUpdatedAt = sessionData.updatedAt
        mostRecentSession = {
          sessionId: sessionData.sessionId,
          updatedAt: sessionData.updatedAt,
          label: key,
        }
      }
    }

    return mostRecentSession
  } catch {
    return null
  }
}

async function getAllAgentSessions(agentId: string): Promise<AgentSessionInfo[]> {
  try {
    const sessionsFile = path.join(CLAWDBOT_STATE_DIR, 'agents', agentId, 'sessions', 'sessions.json')
    const raw = await fs.readFile(sessionsFile, 'utf-8')
    const data = JSON.parse(raw)

    const sessions: AgentSessionInfo[] = []
    for (const [key, value] of Object.entries(data)) {
      const sessionData = value as any
      sessions.push({
        sessionId: sessionData.sessionId,
        updatedAt: sessionData.updatedAt,
        label: key,
      })
    }

    return sessions
  } catch {
    return []
  }
}

async function getAgentMemoryExcerpt(workspace: string, agentId?: string): Promise<string | null> {
  // Try workspace path first, then fallback to synced copy inside .clawdbot
  const paths = [
    path.join(workspace, 'MEMORY.md'),
    ...(agentId ? [path.join(CLAWDBOT_STATE_DIR, 'agents', agentId, 'workspace', 'MEMORY.md')] : []),
  ]
  for (const memoryPath of paths) {
    try {
      const content = await fs.readFile(memoryPath, 'utf-8')
      return content.substring(0, 500)
    } catch {
      continue
    }
  }
  return null
}

async function getAgentMemoryFull(workspace: string, agentId?: string): Promise<string | null> {
  const paths = [
    path.join(workspace, 'MEMORY.md'),
    ...(agentId ? [path.join(CLAWDBOT_STATE_DIR, 'agents', agentId, 'workspace', 'MEMORY.md')] : []),
  ]
  for (const memoryPath of paths) {
    try {
      return await fs.readFile(memoryPath, 'utf-8')
    } catch {
      continue
    }
  }
  return null
}

async function getLastActivityFromSession(agentId: string, sessionId: string): Promise<{
  summary: string
  timestamp: string
  tokenUsage: { input: number; output: number } | null
} | null> {
  try {
    const jsonlPath = path.join(
      CLAWDBOT_STATE_DIR,
      'agents',
      agentId,
      'sessions',
      `${sessionId}.jsonl`
    )
    const content = await fs.readFile(jsonlPath, 'utf-8')
    const lines = content.trim().split('\n').filter(Boolean)

    let lastAssistantMsg = ''
    let lastTimestamp = ''
    let totalInput = 0
    let totalOutput = 0

    // Process all lines for token usage, but only last few for activity
    for (const line of lines) {
      try {
        const entry = JSON.parse(line)
        const msg = entry.message

        // Accumulate token usage
        if (msg?.usage) {
          totalInput += msg.usage.input || 0
          totalOutput += msg.usage.output || 0
        }
        // Also check content items for usage
        if (msg?.content && Array.isArray(msg.content)) {
          for (const c of msg.content) {
            if (c.usage) {
              totalInput += c.usage.input || 0
              totalOutput += c.usage.output || 0
            }
          }
        }

        // Track last assistant message for activity summary
        if (msg?.role === 'assistant' && msg?.content) {
          const ts = entry.timestamp || ''
          const content = msg.content
          if (Array.isArray(content)) {
            for (const c of content) {
              if (c.type === 'text' && c.text) {
                lastAssistantMsg = c.text.substring(0, 2000)
                lastTimestamp = ts
              } else if (c.type === 'toolCall') {
                const args = c.arguments || {}
                lastAssistantMsg = `Used tool: ${c.name}${args.path ? ` (${args.path})` : ''}`
                lastTimestamp = ts
              }
            }
          } else if (typeof content === 'string') {
            lastAssistantMsg = content.substring(0, 2000)
            lastTimestamp = ts
          }
        }
      } catch {
        // Skip malformed lines
      }
    }

    if (!lastAssistantMsg) return null

    return {
      summary: lastAssistantMsg,
      timestamp: lastTimestamp,
      tokenUsage: totalInput > 0 || totalOutput > 0
        ? { input: totalInput, output: totalOutput }
        : null,
    }
  } catch {
    return null
  }
}

async function getRelayMessages(agentId: string, sessionId: string): Promise<RelayMessage[]> {
  const relayMsgs: RelayMessage[] = []

  try {
    const jsonlPath = path.join(
      CLAWDBOT_STATE_DIR,
      'agents',
      agentId,
      'sessions',
      `${sessionId}.jsonl`
    )
    const content = await fs.readFile(jsonlPath, 'utf-8')
    const lines = content.trim().split('\n').filter(Boolean)

    for (const line of lines) {
      try {
        const entry = JSON.parse(line)
        const msg = entry.message

        // Look for sessions_send tool calls in assistant messages
        if (msg?.role === 'assistant' && msg?.content && Array.isArray(msg.content)) {
          for (const c of msg.content) {
            if (c.type === 'toolCall' && c.name === 'sessions_send') {
              const args = c.arguments || {}
              const target = args.label || args.agentId || args.sessionKey || 'unknown'
              const message = args.message || ''
              relayMsgs.push({
                timestamp: entry.timestamp || '',
                from: agentId,
                to: target,
                message: typeof message === 'string' ? message.substring(0, 2000) : JSON.stringify(message).substring(0, 300),
                status: 'delivered', // Will be overwritten if we find the result
              })
            }
          }
        }

        // Look for tool results from sessions_send
        if (msg?.role === 'toolResult' && msg?.toolName === 'sessions_send') {
          const resultText = Array.isArray(msg.content)
            ? msg.content.map((r: any) => r.text || '').join('')
            : typeof msg.content === 'string' ? msg.content : ''

          // Update status of the last relay message
          if (relayMsgs.length > 0) {
            const last = relayMsgs[relayMsgs.length - 1]
            if (resultText.includes('forbidden')) {
              last.status = 'forbidden'
            } else if (resultText.includes('error')) {
              last.status = 'error'
            } else {
              last.status = 'delivered'
            }
          }
        }
      } catch {
        // Skip malformed lines
      }
    }
  } catch {
    // No session file
  }

  return relayMsgs
}

function determineAgentStatus(sessionInfo: AgentSessionInfo | null): 'idle' | 'thinking' | 'working' {
  if (!sessionInfo) return 'idle'

  const now = Date.now()
  const lastUpdate = sessionInfo.updatedAt
  const diffMs = now - lastUpdate

  // If updated within last 60 seconds, agent is likely working
  if (diffMs < 60_000) return 'working'
  // If updated within last 5 minutes, might be thinking
  if (diffMs < 300_000) return 'thinking'
  // Otherwise idle
  return 'idle'
}

// FIX Issue 2: Helper to aggregate token usage across all sessions
async function getAggregatedTokenUsage(agentId: string): Promise<{
  tokenUsage: { input: number; output: number } | null
  lastActivity: string | null
  lastActivityTime: string | null
}> {
  const sessions = await getAllAgentSessions(agentId)
  
  let totalInput = 0
  let totalOutput = 0
  let mostRecentActivity: { summary: string; timestamp: string } | null = null
  let mostRecentTimestamp = 0

  for (const session of sessions) {
    const activity = await getLastActivityFromSession(agentId, session.sessionId)
    if (activity) {
      // Aggregate token usage
      if (activity.tokenUsage) {
        totalInput += activity.tokenUsage.input
        totalOutput += activity.tokenUsage.output
      }

      // Track most recent activity
      const activityTime = new Date(activity.timestamp).getTime()
      if (activityTime > mostRecentTimestamp) {
        mostRecentTimestamp = activityTime
        mostRecentActivity = {
          summary: activity.summary,
          timestamp: activity.timestamp,
        }
      }
    }
  }

  return {
    tokenUsage: totalInput > 0 || totalOutput > 0
      ? { input: totalInput, output: totalOutput }
      : null,
    lastActivity: mostRecentActivity?.summary || null,
    lastActivityTime: mostRecentActivity?.timestamp || null,
  }
}

async function checkSiteHealth(site: { url: string; name: string }): Promise<SiteHealth> {
  const start = Date.now()
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000) // 10s timeout
    
    const response = await fetch(site.url, {
      method: 'HEAD',
      signal: controller.signal,
    })
    clearTimeout(timeout)
    
    const responseTime = Date.now() - start
    
    return {
      url: site.url,
      name: site.name,
      status: response.ok ? 'up' : 'down',
      responseTime,
      lastChecked: new Date().toISOString(),
    }
  } catch {
    return {
      url: site.url,
      name: site.name,
      status: 'down',
      responseTime: null,
      lastChecked: new Date().toISOString(),
    }
  }
}

// ============================================
// Routes
// ============================================

// GET /api/playground/agents — All agent statuses
playgroundRouter.get('/agents', async (_req, res) => {
  try {
    const configs = await getAgentConfigs()
    const agents: AgentStatus[] = []

    for (const config of configs) {
      const sessionInfo = await getAgentSessionInfo(config.id)
      const memoryExcerpt = await getAgentMemoryExcerpt(config.workspace, config.id)
      const status = determineAgentStatus(sessionInfo)

      // FIX Issue 2: Use aggregated token usage across all sessions
      const aggregated = await getAggregatedTokenUsage(config.id)

      agents.push({
        id: config.id,
        name: config.name,
        emoji: config.emoji,
        model: config.model,
        role: config.role,
        status,
        lastActivity: aggregated.lastActivity,
        lastActivityTime: aggregated.lastActivityTime,
        sessionId: sessionInfo?.sessionId || null,
        memoryExcerpt,
        tokenUsage: aggregated.tokenUsage,
      })
    }

    res.json(agents)
  } catch (err) {
    console.error('Error fetching agents:', err)
    res.status(500).json({ error: 'Failed to fetch agent data' })
  }
})

// GET /api/playground/agents/:id — Single agent details
playgroundRouter.get('/agents/:id', async (req, res) => {
  try {
    const configs = await getAgentConfigs()
    const config = configs.find(c => c.id === req.params.id)

    if (!config) {
      return res.status(404).json({ error: 'Agent not found' })
    }

    const sessionInfo = await getAgentSessionInfo(config.id)
    const memoryExcerpt = await getAgentMemoryExcerpt(config.workspace, config.id)
    const status = determineAgentStatus(sessionInfo)

    // FIX Issue 2: Use aggregated token usage across all sessions
    const aggregated = await getAggregatedTokenUsage(config.id)

    res.json({
      id: config.id,
      name: config.name,
      emoji: config.emoji,
      model: config.model,
      role: config.role,
      status,
      lastActivity: aggregated.lastActivity,
      lastActivityTime: aggregated.lastActivityTime,
      sessionId: sessionInfo?.sessionId || null,
      memoryExcerpt,
      tokenUsage: aggregated.tokenUsage,
    })
  } catch (err) {
    console.error('Error fetching agent:', err)
    res.status(500).json({ error: 'Failed to fetch agent data' })
  }
})

// GET /api/playground/agents/:id/memory — Full memory content
playgroundRouter.get('/agents/:id/memory', async (req, res) => {
  try {
    const configs = await getAgentConfigs()
    const config = configs.find(c => c.id === req.params.id)

    if (!config) {
      return res.status(404).json({ error: 'Agent not found' })
    }

    const memory = await getAgentMemoryFull(config.workspace, config.id)
    res.json({ memory: memory || 'No memory file found.' })
  } catch (err) {
    console.error('Error fetching memory:', err)
    res.status(500).json({ error: 'Failed to fetch memory' })
  }
})

// GET /api/playground/activity — Combined team activity feed
playgroundRouter.get('/activity', async (_req, res) => {
  try {
    const configs = await getAgentConfigs()
    const allActivities: ActivityEntry[] = []

    for (const config of configs) {
      const sessionInfo = await getAgentSessionInfo(config.id)
      if (!sessionInfo) continue

      try {
        const jsonlPath = path.join(
          CLAWDBOT_STATE_DIR,
          'agents',
          config.id,
          'sessions',
          `${sessionInfo.sessionId}.jsonl`
        )
        const content = await fs.readFile(jsonlPath, 'utf-8')
        const lines = content.trim().split('\n').filter(Boolean)

        // Only process last 50 lines for performance
        const recentLines = lines.slice(-50)

        for (const line of recentLines) {
          try {
            const entry = JSON.parse(line)
            const msg = entry.message
            const timestamp = entry.timestamp || ''

            if (msg?.role === 'assistant' && msg?.content && Array.isArray(msg.content)) {
              for (const c of msg.content) {
                if (c.type === 'text' && c.text) {
                  allActivities.push({
                    timestamp,
                    agent: config.name,
                    agentEmoji: config.emoji,
                    type: 'message',
                    summary: c.text.substring(0, 1000),
                  })
                } else if (c.type === 'toolCall') {
                  const args = c.arguments || {}
                  const toolSummary = c.name === 'sessions_send'
                    ? `Relay → ${args.label || args.agentId || 'unknown'}`
                    : `${c.name}${args.path ? ` (${path.basename(args.path)})` : args.command ? ` (${args.command.substring(0, 50)})` : ''}`

                  allActivities.push({
                    timestamp,
                    agent: config.name,
                    agentEmoji: config.emoji,
                    type: c.name === 'sessions_send' ? 'relay' : 'tool_use',
                    summary: toolSummary,
                  })
                }
              }
            }
          } catch {
            // Skip malformed lines
          }
        }
      } catch {
        // No session file for this agent
      }
    }

    // Sort by timestamp descending
    allActivities.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())

    // Return most recent 100
    res.json(allActivities.slice(0, 100))
  } catch (err) {
    console.error('Error fetching activity:', err)
    res.status(500).json({ error: 'Failed to fetch activity feed' })
  }
})

// GET /api/playground/relay — Inter-agent communication log
playgroundRouter.get('/relay', async (_req, res) => {
  try {
    const configs = await getAgentConfigs()
    const allRelay: RelayMessage[] = []

    for (const config of configs) {
      const sessionInfo = await getAgentSessionInfo(config.id)
      if (!sessionInfo) continue

      const messages = await getRelayMessages(config.id, sessionInfo.sessionId)
      allRelay.push(...messages)
    }

    // Sort by timestamp descending
    allRelay.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())

    res.json(allRelay)
  } catch (err) {
    console.error('Error fetching relay messages:', err)
    res.status(500).json({ error: 'Failed to fetch relay messages' })
  }
})

// GET /api/playground/sites — Health status for monitored sites
playgroundRouter.get('/sites', async (_req, res) => {
  try {
    const healthChecks = await Promise.all(
      MONITORED_SITES.map(site => checkSiteHealth(site))
    )
    res.json(healthChecks)
  } catch (err) {
    console.error('Error checking sites health:', err)
    res.status(500).json({ error: 'Failed to check sites health' })
  }
})

// ============================================
// Validation Schemas (CV-T153)
// ============================================

const createPlaygroundTaskSchema = z.object({
  title: z.string().min(1).max(500),
  description: z.string().optional(),
  status: z.enum(['todo', 'in_progress', 'review', 'done']).optional(),
  agentId: z.string().max(50).optional(),
  projectId: z.string().uuid().optional(),
  deadline: z.string().datetime().optional(),
})

const updatePlaygroundTaskSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  description: z.string().nullable().optional(),
  status: z.enum(['todo', 'in_progress', 'review', 'done']).optional(),
  agentId: z.string().max(50).nullable().optional(),
  projectId: z.string().uuid().nullable().optional(),
  deadline: z.string().datetime().nullable().optional(),
})

const createPlaygroundProjectSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  status: z.enum(['idea', 'active', 'completed', 'archived']).optional(),
  repoUrl: z.string().max(500).optional(),
  demoUrl: z.string().max(500).optional(),
  previewUrl: z.string().max(500).optional(),
  techStack: z.string().optional(),
})

const updatePlaygroundProjectSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().nullable().optional(),
  status: z.enum(['idea', 'active', 'completed', 'archived']).optional(),
  repoUrl: z.string().max(500).nullable().optional(),
  demoUrl: z.string().max(500).nullable().optional(),
  previewUrl: z.string().max(500).nullable().optional(),
  techStack: z.string().nullable().optional(),
})

// Validation Schemas for Docs (CV-T154)
const createPlaygroundDocSchema = z.object({
  title: z.string().min(1).max(500),
  content: z.string().optional(),
  docType: z.enum(['meeting_notes', 'research', 'prd', 'architecture', 'other']).optional(),
})

const updatePlaygroundDocSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  content: z.string().nullable().optional(),
  docType: z.enum(['meeting_notes', 'research', 'prd', 'architecture', 'other']).optional(),
})

// ============================================
// Playground Task Routes (CV-T153)
// ============================================

// GET /api/playground/tasks — List tasks (filter by agentId, status, projectId)
playgroundRouter.get('/tasks', async (req, res) => {
  try {
    const { agentId, status, projectId } = req.query

    const result = await db.query.playgroundTasks.findMany({
      with: {
        project: true,
      },
      orderBy: (tasks, { desc }) => [desc(tasks.createdAt)],
    })

    // Filter based on query params
    let filtered = result
    if (agentId) {
      filtered = filtered.filter(t => t.agentId === agentId)
    }
    if (status) {
      filtered = filtered.filter(t => t.status === status)
    }
    if (projectId) {
      filtered = filtered.filter(t => t.projectId === projectId)
    }

    res.json(filtered)
  } catch (error) {
    console.error('Error fetching playground tasks:', error)
    res.status(500).json({ error: 'Failed to fetch playground tasks' })
  }
})

// GET /api/playground/tasks/:id — Get single task with project
playgroundRouter.get('/tasks/:id', async (req, res) => {
  try {
    const { id } = req.params

    const task = await db.query.playgroundTasks.findFirst({
      where: eq(playgroundTasks.id, id),
      with: {
        project: true,
      },
    })

    if (!task) {
      return res.status(404).json({ error: 'Task not found' })
    }

    res.json(task)
  } catch (error) {
    console.error('Error fetching playground task:', error)
    res.status(500).json({ error: 'Failed to fetch playground task' })
  }
})

// POST /api/playground/tasks — Create new task
playgroundRouter.post('/tasks', async (req, res) => {
  try {
    const data = createPlaygroundTaskSchema.parse(req.body)

    const newTask = await db
      .insert(playgroundTasks)
      .values({
        ...data,
        deadline: data.deadline ? new Date(data.deadline) : null,
      })
      .returning()

    res.status(201).json(newTask[0])
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors })
    }
    console.error('Error creating playground task:', error)
    res.status(500).json({ error: 'Failed to create playground task' })
  }
})

// PATCH /api/playground/tasks/:id — Update task
playgroundRouter.patch('/tasks/:id', async (req, res) => {
  try {
    const { id } = req.params
    const data = updatePlaygroundTaskSchema.parse(req.body)

    const updated = await db
      .update(playgroundTasks)
      .set({
        ...data,
        deadline: data.deadline ? new Date(data.deadline) : undefined,
        updatedAt: new Date(),
      })
      .where(eq(playgroundTasks.id, id))
      .returning()

    if (updated.length === 0) {
      return res.status(404).json({ error: 'Task not found' })
    }

    res.json(updated[0])
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors })
    }
    console.error('Error updating playground task:', error)
    res.status(500).json({ error: 'Failed to update playground task' })
  }
})

// DELETE /api/playground/tasks/:id — Delete task
playgroundRouter.delete('/tasks/:id', async (req, res) => {
  try {
    const { id } = req.params

    const deleted = await db
      .delete(playgroundTasks)
      .where(eq(playgroundTasks.id, id))
      .returning()

    if (deleted.length === 0) {
      return res.status(404).json({ error: 'Task not found' })
    }

    res.status(204).send()
  } catch (error) {
    console.error('Error deleting playground task:', error)
    res.status(500).json({ error: 'Failed to delete playground task' })
  }
})

// ============================================
// Playground Project Routes (CV-T153)
// ============================================

// GET /api/playground/projects — List projects (filter by status)
playgroundRouter.get('/projects', async (req, res) => {
  try {
    const { status } = req.query

    const result = await db.query.playgroundProjects.findMany({
      with: {
        tasks: true,
      },
      orderBy: (projects, { desc }) => [desc(projects.createdAt)],
    })

    // Filter by status if provided
    const filtered = status
      ? result.filter(p => p.status === status)
      : result

    res.json(filtered)
  } catch (error) {
    console.error('Error fetching playground projects:', error)
    res.status(500).json({ error: 'Failed to fetch playground projects' })
  }
})

// GET /api/playground/projects/:id — Get single project with tasks and docs
playgroundRouter.get('/projects/:id', async (req, res) => {
  try {
    const { id } = req.params

    const project = await db.query.playgroundProjects.findFirst({
      where: eq(playgroundProjects.id, id),
      with: {
        tasks: true,
        docs: true,
      },
    })

    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    res.json(project)
  } catch (error) {
    console.error('Error fetching playground project:', error)
    res.status(500).json({ error: 'Failed to fetch playground project' })
  }
})

// POST /api/playground/projects — Create new project
playgroundRouter.post('/projects', async (req, res) => {
  try {
    const data = createPlaygroundProjectSchema.parse(req.body)

    // Auto-generate previewUrl if not provided
    if (!data.previewUrl && data.name) {
      const slug = data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      data.previewUrl = `https://${slug}-dev.codevier.com`
    }

    const newProject = await db
      .insert(playgroundProjects)
      .values(data)
      .returning()

    res.status(201).json(newProject[0])
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors })
    }
    console.error('Error creating playground project:', error)
    res.status(500).json({ error: 'Failed to create playground project' })
  }
})

// PATCH /api/playground/projects/:id — Update project
playgroundRouter.patch('/projects/:id', async (req, res) => {
  try {
    const { id } = req.params
    const data = updatePlaygroundProjectSchema.parse(req.body)

    const updated = await db
      .update(playgroundProjects)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(playgroundProjects.id, id))
      .returning()

    if (updated.length === 0) {
      return res.status(404).json({ error: 'Project not found' })
    }

    res.json(updated[0])
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors })
    }
    console.error('Error updating playground project:', error)
    res.status(500).json({ error: 'Failed to update playground project' })
  }
})

// ============================================
// Playground Docs Routes (CV-T154)
// ============================================

// GET /api/playground/projects/:id/docs — List docs for a project
playgroundRouter.get('/projects/:id/docs', async (req, res) => {
  try {
    const { id } = req.params

    const docs = await db.query.playgroundDocs.findMany({
      where: eq(playgroundDocs.projectId, id),
      orderBy: (docs, { desc }) => [desc(docs.createdAt)],
    })

    res.json(docs)
  } catch (error) {
    console.error('Error fetching playground docs:', error)
    res.status(500).json({ error: 'Failed to fetch playground docs' })
  }
})

// POST /api/playground/projects/:id/docs — Create new doc
playgroundRouter.post('/projects/:id/docs', async (req, res) => {
  try {
    const { id } = req.params
    const data = createPlaygroundDocSchema.parse(req.body)

    const newDoc = await db
      .insert(playgroundDocs)
      .values({
        projectId: id,
        ...data,
      })
      .returning()

    res.status(201).json(newDoc[0])
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors })
    }
    console.error('Error creating playground doc:', error)
    res.status(500).json({ error: 'Failed to create playground doc' })
  }
})

// GET /api/playground/docs/:id — Get single doc
playgroundRouter.get('/docs/:id', async (req, res) => {
  try {
    const { id } = req.params

    const doc = await db.query.playgroundDocs.findFirst({
      where: eq(playgroundDocs.id, id),
      with: {
        project: true,
      },
    })

    if (!doc) {
      return res.status(404).json({ error: 'Doc not found' })
    }

    res.json(doc)
  } catch (error) {
    console.error('Error fetching playground doc:', error)
    res.status(500).json({ error: 'Failed to fetch playground doc' })
  }
})

// PATCH /api/playground/docs/:id — Update doc
playgroundRouter.patch('/docs/:id', async (req, res) => {
  try {
    const { id } = req.params
    const data = updatePlaygroundDocSchema.parse(req.body)

    const updated = await db
      .update(playgroundDocs)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(playgroundDocs.id, id))
      .returning()

    if (updated.length === 0) {
      return res.status(404).json({ error: 'Doc not found' })
    }

    res.json(updated[0])
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.errors })
    }
    console.error('Error updating playground doc:', error)
    res.status(500).json({ error: 'Failed to update playground doc' })
  }
})

// DELETE /api/playground/docs/:id — Delete doc
playgroundRouter.delete('/docs/:id', async (req, res) => {
  try {
    const { id } = req.params

    const deleted = await db
      .delete(playgroundDocs)
      .where(eq(playgroundDocs.id, id))
      .returning()

    if (deleted.length === 0) {
      return res.status(404).json({ error: 'Doc not found' })
    }

    res.status(204).send()
  } catch (error) {
    console.error('Error deleting playground doc:', error)
    res.status(500).json({ error: 'Failed to delete playground doc' })
  }
})

// ============================================
// Metrics Route (CV-T153)
// ============================================

// GET /api/playground/metrics — Aggregated metrics
playgroundRouter.get('/metrics', async (_req, res) => {
  try {
    const tasks = await db.query.playgroundTasks.findMany()
    const projects = await db.query.playgroundProjects.findMany()

    // Tasks per status
    const tasksByStatus = tasks.reduce((acc, task) => {
      acc[task.status] = (acc[task.status] || 0) + 1
      return acc
    }, {} as Record<string, number>)

    // Tasks per agent
    const tasksByAgent = tasks.reduce((acc, task) => {
      if (task.agentId) {
        acc[task.agentId] = (acc[task.agentId] || 0) + 1
      }
      return acc
    }, {} as Record<string, number>)

    // Projects per status
    const projectsByStatus = projects.reduce((acc, project) => {
      acc[project.status] = (acc[project.status] || 0) + 1
      return acc
    }, {} as Record<string, number>)

    res.json({
      tasksByStatus,
      tasksByAgent,
      projectsByStatus,
      totalTasks: tasks.length,
      totalProjects: projects.length,
    })
  } catch (error) {
    console.error('Error fetching playground metrics:', error)
    res.status(500).json({ error: 'Failed to fetch playground metrics' })
  }
})
