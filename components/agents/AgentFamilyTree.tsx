'use client'

import { cn } from '@/lib/utils'
import { agents, quint, branches } from './agent-data'
import type { AgentProfile } from './agent-data'
import { FounderNode } from './FounderNode'
import { BranchLabel } from './BranchLabel'
import { AgentTreeNode } from './AgentTreeNode'
import type { AgentStatusType } from './AgentTreeNode'

interface AgentStatusMap {
  [agentId: string]: { status: AgentStatusType; lastSeen?: string | null }
}

interface AgentFamilyTreeProps {
  statuses: AgentStatusMap
  onSelectAgent: (agent: AgentProfile | typeof quint) => void
}

export function AgentFamilyTree({ statuses, onSelectAgent }: AgentFamilyTreeProps) {
  const getStatus = (id: string) => statuses[id]?.status ?? 'offline'
  const getLastSeen = (id: string) => statuses[id]?.lastSeen ?? null

  return (
    <div className="flex flex-col items-center gap-0">
      {/* Founders (root) */}
      <FounderNode />

      {/* Quint (main agent) */}
      <div className="w-full max-w-sm">
        <button
          onClick={() => onSelectAgent(quint)}
          className={cn(
            'w-full bg-[#141414] border border-white/[0.08] rounded-xl p-4 transition-all duration-300',
            'hover:border-primary/30 hover:shadow-glow-blue cursor-pointer',
            'flex items-center gap-3 text-left group',
          )}
        >
          <div className="relative shrink-0">
            <span className="text-2xl">{quint.emoji}</span>
            <div className="absolute -bottom-0.5 -right-1">
              <span className={cn(
                'block size-2.5 rounded-full border-2 border-[#141414]',
                getStatus('quint') === 'online' ? 'bg-green-500' : getStatus('quint') === 'busy' ? 'bg-amber-500' : 'bg-slate-500',
              )} />
              {getStatus('quint') !== 'offline' && (
                <span className={cn(
                  'absolute inset-0 rounded-full animate-ping opacity-40',
                  getStatus('quint') === 'online' ? 'bg-green-500' : 'bg-amber-500',
                )} />
              )}
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white">{quint.name}</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-primary/10 text-primary border border-primary/20">
                Opus
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{quint.role}</p>
          </div>
          <span className="material-symbols-outlined text-[16px] text-slate-600 group-hover:text-primary transition-colors shrink-0">
            chevron_right
          </span>
        </button>
      </div>

      {/* Connector from Quint to branches */}
      <div className="w-px h-6 bg-white/[0.08]" />

      {/* Horizontal connector bar */}
      <div className="relative w-full max-w-5xl px-4">
        <div className="h-px bg-white/[0.08]" />
        {/* Three vertical drops */}
        <div className="flex justify-between px-[16.5%]">
          <div className="w-px h-6 bg-white/[0.08]" />
          <div className="w-px h-6 bg-white/[0.08]" />
          <div className="w-px h-6 bg-white/[0.08]" />
        </div>
      </div>

      {/* Three branches side by side */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full max-w-5xl">
        {branches.map((branch) => {
          const branchAgents = agents.filter((a) => a.branch === branch.id)
          return (
            <div key={branch.id} className="flex flex-col items-center">
              <BranchLabel name={branch.name} icon={branch.icon} description={branch.description} />
              <div className="w-full flex flex-col gap-2">
                {branchAgents.map((agent) => (
                  <AgentTreeNode
                    key={agent.id}
                    agent={agent}
                    status={getStatus(agent.id)}
                    lastSeen={getLastSeen(agent.id)}
                    onClick={() => onSelectAgent(agent)}
                  />
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
