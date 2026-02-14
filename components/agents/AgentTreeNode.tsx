'use client'

import { cn } from '@/lib/utils'
import type { AgentProfile } from './agent-data'

export type AgentStatusType = 'online' | 'busy' | 'offline'

interface AgentTreeNodeProps {
  agent: AgentProfile
  status: AgentStatusType
  lastSeen?: string | null
  onClick: () => void
}

const statusConfig: Record<AgentStatusType, { color: string; pulse: boolean; label: string }> = {
  online: { color: 'bg-green-500', pulse: true, label: 'Online' },
  busy: { color: 'bg-amber-500', pulse: true, label: 'Busy' },
  offline: { color: 'bg-slate-500', pulse: false, label: 'Offline' },
}

function timeAgo(isoString: string): string {
  const diff = Date.now() - new Date(isoString).getTime()
  const seconds = Math.floor(diff / 1000)
  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

export function AgentTreeNode({ agent, status, lastSeen, onClick }: AgentTreeNodeProps) {
  const { color, pulse, label } = statusConfig[status]

  return (
    <button
      onClick={onClick}
      className={cn(
        'w-full bg-[#141414] border border-white/[0.08] rounded-xl p-4 transition-all duration-300',
        'hover:border-white/[0.15] hover:shadow-lg hover:bg-[#1a1a1a] cursor-pointer',
        'flex items-center gap-3 text-left group',
      )}
    >
      {/* Emoji */}
      <div className="relative shrink-0">
        <span className="text-2xl">{agent.emoji}</span>
        {/* Status dot */}
        <div className="absolute -bottom-0.5 -right-1">
          <span
            className={cn('block size-2.5 rounded-full border-2 border-[#141414]', color)}
          />
          {pulse && (
            <span
              className={cn('absolute inset-0 rounded-full animate-ping opacity-40', color)}
            />
          )}
        </div>
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-white truncate">{agent.name}</span>
          <span className={cn(
            'shrink-0 px-1.5 py-0.5 rounded text-[10px] font-medium border',
            agent.model === 'opus'
              ? 'bg-primary/10 text-primary border-primary/20'
              : 'bg-purple-500/10 text-purple-400 border-purple-500/20',
          )}>
            {agent.model === 'opus' ? 'Opus' : 'Sonnet'}
          </span>
        </div>
        <p className="text-xs text-slate-500 truncate mt-0.5">{agent.role}</p>
      </div>

      {/* Last seen */}
      <div className="shrink-0 text-right hidden sm:block">
        <span className="text-[10px] text-slate-600">
          {lastSeen ? timeAgo(lastSeen) : label}
        </span>
      </div>

      {/* Chevron */}
      <span className="material-symbols-outlined text-[16px] text-slate-600 group-hover:text-slate-400 transition-colors shrink-0">
        chevron_right
      </span>
    </button>
  )
}
