'use client'

import { useState } from 'react'
import { AgentFamilyTree } from '@/components/agents/AgentFamilyTree'
import { AgentDetailPanel } from '@/components/agents/AgentDetailPanel'
import { useAgentStatuses } from '@/lib/useAgentStatuses'
import type { AgentProfile } from '@/components/agents/agent-data'
import { quint } from '@/components/agents/agent-data'

export default function AgentsPage() {
  const { statuses, loading, refresh } = useAgentStatuses()
  const [selectedAgent, setSelectedAgent] = useState<AgentProfile | typeof quint | null>(null)

  const onlineCount = Object.values(statuses).filter((s) => s.status === 'online').length
  const totalCount = Object.keys(statuses).length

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
          onClick={refresh}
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
    </div>
  )
}
