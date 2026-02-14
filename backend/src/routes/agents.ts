import { Router } from 'express'

export const agentsRouter = Router()

interface AgentTreeEntry {
  id: string
  name: string
  emoji: string
  role: string
  model: string
  branch: string | null
  status: 'online' | 'busy' | 'offline'
  lastSeen: string | null
}

// Static agent definitions (matches frontend agent-data.ts)
const agentDefs = [
  { id: 'quint', name: 'Quint', emoji: '🔥', role: 'Lead Agent', model: 'opus', branch: null, gateway: 41937 },
  { id: 'knox', name: 'Knox', emoji: '🛡️', role: 'Security Officer', model: 'sonnet', branch: 'operations', gateway: 41937 },
  { id: 'pulse', name: 'Pulse', emoji: '📡', role: 'SRE Monitor', model: 'sonnet', branch: 'operations', gateway: 41937 },
  { id: 'recon', name: 'Recon', emoji: '🔎', role: 'Research Analyst', model: 'sonnet', branch: 'operations', gateway: 41937 },
  { id: 'corey', name: 'Corey', emoji: '⚙️', role: 'Backend Engineer', model: 'sonnet', branch: 'dev-squad', gateway: 41960 },
  { id: 'pixie', name: 'Pixie', emoji: '✨', role: 'Frontend Engineer', model: 'sonnet', branch: 'dev-squad', gateway: 41960 },
  { id: 'wally', name: 'Wally', emoji: '🚀', role: 'DevOps Engineer', model: 'sonnet', branch: 'dev-squad', gateway: 41960 },
  { id: 'wren', name: 'Wren', emoji: '🐦', role: 'Creative Explorer', model: 'sonnet', branch: 'playground', gateway: 41937 },
  { id: 'sage', name: 'Sage', emoji: '🦉', role: 'Knowledge Keeper', model: 'sonnet', branch: 'playground', gateway: 41937 },
  { id: 'bolt', name: 'Bolt', emoji: '⚡', role: 'Speed Runner', model: 'sonnet', branch: 'playground', gateway: 41937 },
]

// Cache gateway status to avoid hammering on every request
let gatewayCache: { main: boolean; sonnet: boolean; checkedAt: number } = {
  main: false,
  sonnet: false,
  checkedAt: 0,
}

const CACHE_TTL = 15_000 // 15 seconds

async function checkGateway(port: number): Promise<boolean> {
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 3000)
    const res = await fetch(`http://localhost:${port}/health`, { signal: controller.signal })
    clearTimeout(timeout)
    return res.ok
  } catch {
    return false
  }
}

async function getGatewayStatuses(): Promise<{ main: boolean; sonnet: boolean }> {
  const now = Date.now()
  if (now - gatewayCache.checkedAt < CACHE_TTL) {
    return { main: gatewayCache.main, sonnet: gatewayCache.sonnet }
  }

  const [main, sonnet] = await Promise.all([
    checkGateway(41937),
    checkGateway(41960),
  ])

  gatewayCache = { main, sonnet, checkedAt: now }
  return { main, sonnet }
}

// GET /api/agents/tree — Returns agent tree with live status
agentsRouter.get('/tree', async (_req, res) => {
  try {
    const gateways = await getGatewayStatuses()

    const tree: AgentTreeEntry[] = agentDefs.map((def) => {
      const gatewayOnline = def.gateway === 41937 ? gateways.main : gateways.sonnet
      return {
        id: def.id,
        name: def.name,
        emoji: def.emoji,
        role: def.role,
        model: def.model,
        branch: def.branch,
        status: gatewayOnline ? 'online' : 'offline',
        lastSeen: gatewayOnline ? new Date().toISOString() : null,
      }
    })

    res.json(tree)
  } catch (err) {
    console.error('Error fetching agent tree:', err)
    res.status(500).json({ error: 'Failed to fetch agent statuses' })
  }
})
