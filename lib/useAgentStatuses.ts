import { useState, useEffect, useCallback } from 'react'
import { apiFetch } from '@/lib/api'
import type { AgentStatusType } from '@/components/agents/AgentTreeNode'

interface AgentTreeEntry {
  id: string
  status: AgentStatusType
  lastSeen: string | null
}

export interface AgentStatusMap {
  [agentId: string]: { status: AgentStatusType; lastSeen: string | null }
}

export function useAgentStatuses(pollInterval = 30_000) {
  const [statuses, setStatuses] = useState<AgentStatusMap>({})
  const [loading, setLoading] = useState(true)

  const load = useCallback(() => {
    apiFetch<AgentTreeEntry[]>('/api/agents/tree')
      .then((entries) => {
        const map: AgentStatusMap = {}
        for (const entry of entries) {
          map[entry.id] = { status: entry.status, lastSeen: entry.lastSeen }
        }
        setStatuses(map)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
    const interval = setInterval(load, pollInterval)
    return () => clearInterval(interval)
  }, [load, pollInterval])

  return { statuses, loading, refresh: load }
}
