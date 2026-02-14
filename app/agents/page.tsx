'use client'

import { useState, useEffect, useCallback } from 'react'
import { AgentFamilyTree } from '@/components/agents/AgentFamilyTree'
import { AgentDetailPanel } from '@/components/agents/AgentDetailPanel'
import { useAgentStatuses } from '@/lib/useAgentStatuses'
import type { AgentProfile } from '@/components/agents/agent-data'
import { quint } from '@/components/agents/agent-data'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'
import { formatDistanceToNow } from 'date-fns'

interface AgentActivity {
  id: string
  action: string
  details: Record<string, any> | null
  userName: string | null
  projectName: string | null
  createdAt: string
}

interface QueueStatus {
  current: {
    taskId: string
    displayId: string | null
    title: string | null
    projectName: string | null
    startedAt: string
  } | null
  pending: number
  recent: {
    taskId: string
    displayId: string | null
    title: string | null
    status: string
    finishedAt: string | null
    error: string | null
  }[]
}

export default function AgentsPage() {
  const { statuses, loading, refresh } = useAgentStatuses()
  const [selectedAgent, setSelectedAgent] = useState<AgentProfile | typeof quint | null>(null)
  const [activities, setActivities] = useState<AgentActivity[]>([])
  const [queue, setQueue] = useState<QueueStatus | null>(null)

  const onlineCount = Object.values(statuses).filter((s) => s.status === 'online').length
  const totalCount = Object.keys(statuses).length

  const fetchExtras = useCallback(async () => {
    try {
      const [act, q] = await Promise.all([
        apiFetch<AgentActivity[]>('/api/agents/activity?limit=15'),
        apiFetch<QueueStatus>('/api/agents/queue'),
      ])
      setActivities(act)
      setQueue(q)
    } catch {}
  }, [])

  useEffect(() => {
    fetchExtras()
    const interval = setInterval(fetchExtras, 15_000)
    return () => clearInterval(interval)
  }, [fetchExtras])

  const actionLabel = (action: string) => {
    const parts = action.split('.')
    return parts[parts.length - 1]?.replace(/_/g, ' ') || action
  }

  return (
    <div className="flex flex-col gap-5 max-w-[1400px] mx-auto">
      {/* Page Header */}
      <header className="flex flex-wrap justify-between items-center gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-3">
            <span className="material-symbols-outlined text-primary">account_tree</span>
            Agent Family Tree
          </h1>
          <p className="text-sm text-slate-400">
            CodeVier&apos;s AI agent hierarchy
            {!loading && totalCount > 0 && (
              <span className="ml-2 text-slate-500">
                &mdash; {onlineCount}/{totalCount} online
              </span>
            )}
          </p>
        </div>
        <button
          onClick={() => { refresh(); fetchExtras() }}
          className="flex items-center gap-2 h-8 px-3 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-xs font-medium transition-all border border-white/[0.08]"
        >
          <span className="material-symbols-outlined text-[16px]">refresh</span>
          Refresh
        </button>
      </header>

      {/* Tree */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <AgentFamilyTree statuses={statuses} onSelectAgent={setSelectedAgent} />
      )}

      {/* Detail Panel */}
      {selectedAgent && (
        <AgentDetailPanel
          agent={selectedAgent}
          status={statuses[selectedAgent.id]?.status ?? 'offline'}
          onClose={() => setSelectedAgent(null)}
        />
      )}

      {/* Agent Activity + Queue Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Coding Queue Widget */}
        <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-white/[0.06] flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-lg">queue</span>
            <h2 className="text-sm font-semibold text-white">Coding Queue</h2>
          </div>
          <div className="p-4 space-y-3">
            {queue?.current ? (
              <div className="p-3 bg-blue-500/5 border border-blue-500/10 rounded-lg">
                <div className="text-xs text-blue-400 font-medium mb-1">Now coding</div>
                <div className="text-sm text-white">
                  {queue.current.displayId && (
                    <span className="text-slate-400 mr-1">{queue.current.displayId}</span>
                  )}
                  {queue.current.title || 'Task'}
                </div>
                {queue.current.projectName && (
                  <div className="text-xs text-slate-500 mt-1">{queue.current.projectName}</div>
                )}
              </div>
            ) : (
              <div className="text-xs text-slate-500 text-center py-2">Queue idle</div>
            )}

            {queue && queue.pending > 0 && (
              <div className="text-xs text-amber-400">
                {queue.pending} task{queue.pending !== 1 ? 's' : ''} pending
              </div>
            )}

            {queue?.recent && queue.recent.length > 0 && (
              <div className="space-y-1">
                <div className="text-xs text-slate-500 font-medium">Recent</div>
                {queue.recent.map((r) => (
                  <div key={r.taskId} className="flex items-center gap-2 text-xs">
                    <div
                      className={cn(
                        'size-1.5 rounded-full shrink-0',
                        r.status === 'done' ? 'bg-emerald-500' : 'bg-red-500'
                      )}
                    />
                    <span className="text-slate-300 truncate">
                      {r.displayId || r.taskId.substring(0, 8)}
                    </span>
                    {r.finishedAt && (
                      <span className="text-slate-600 ml-auto shrink-0">
                        {formatDistanceToNow(new Date(r.finishedAt), { addSuffix: true })}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Live Activity Feed */}
        <div className="lg:col-span-2 bg-white/[0.03] border border-white/[0.08] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-white/[0.06] flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-lg">monitoring</span>
            <h2 className="text-sm font-semibold text-white">Agent Activity</h2>
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-white/[0.04]">
            {activities.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">
                No agent activity recorded yet
              </div>
            ) : (
              activities.map((act) => (
                <div key={act.id} className="flex items-start gap-3 px-4 py-2.5">
                  <div className="size-6 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                    <span className="material-symbols-outlined text-primary text-xs">
                      smart_toy
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-white">
                      <span className="font-medium capitalize">{actionLabel(act.action)}</span>
                      {act.details?.taskDisplayId && (
                        <span className="text-slate-400 ml-1">{act.details.taskDisplayId}</span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {act.details?.taskTitle || act.details?.responsePreview?.substring(0, 80) || act.projectName || ''}
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-600 shrink-0">
                    {formatDistanceToNow(new Date(act.createdAt), { addSuffix: true })}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
