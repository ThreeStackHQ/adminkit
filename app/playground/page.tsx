'use client'

import { useEffect, useState, useCallback } from 'react'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

// ============================================
// Types
// ============================================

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

interface ActivityEntry {
  timestamp: string
  agent: string
  agentEmoji: string
  type: 'message' | 'tool_use' | 'relay' | 'error'
  summary: string
}

interface RelayMessage {
  timestamp: string
  from: string
  to: string
  message: string
  status: 'delivered' | 'forbidden' | 'error'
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

const statusLabels: Record<string, string> = {
  idle: 'Idle',
  thinking: 'Thinking...',
  working: 'Working',
}

const statusColors: Record<string, string> = {
  idle: 'bg-slate-500',
  thinking: 'bg-purple-500',
  working: 'bg-green-500',
}

const statusGlowColors: Record<string, string> = {
  idle: 'shadow-slate-500/20',
  thinking: 'shadow-purple-500/30',
  working: 'shadow-green-500/30',
}

const activityTypeIcons: Record<string, { icon: string; color: string }> = {
  message: { icon: 'chat', color: 'text-blue-400' },
  tool_use: { icon: 'build', color: 'text-amber-400' },
  relay: { icon: 'swap_horiz', color: 'text-purple-400' },
  error: { icon: 'error', color: 'text-red-400' },
}

const relayStatusConfig: Record<string, { color: string; label: string }> = {
  delivered: { color: 'text-green-400', label: 'Delivered' },
  forbidden: { color: 'text-red-400', label: 'Blocked' },
  error: { color: 'text-orange-400', label: 'Error' },
}

// ============================================
// Utility Functions
// ============================================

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

function formatTokens(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`
  return String(count)
}

function estimateCost(usage: { input: number; output: number }, model: string): string {
  // Rough pricing for Claude models (per 1M tokens)
  const modelStr = typeof model === 'object' ? (model as any).primary || JSON.stringify(model) : String(model || '')
  const isOpus = modelStr.includes('opus')
  const inputRate = isOpus ? 15 : 3 // $/1M tokens
  const outputRate = isOpus ? 75 : 15

  const cost = (usage.input * inputRate + usage.output * outputRate) / 1_000_000
  return `$${cost.toFixed(2)}`
}

// ============================================
// Component: Agent Avatar Orb
// ============================================

const agentAvatars: Record<string, string> = {
  sage: '/avatars/sage.png',
  bolt: '/avatars/bolt.png',
  wren: '/avatars/wren.png',
}

function AgentOrb({ agent }: { agent: AgentStatus }) {
  const isActive = agent.status !== 'idle'
  const avatarUrl = agentAvatars[agent.id]

  return (
    <>
      {/* Keyframe animations */}
      <style jsx global>{`
        @keyframes orb-breathe {
          0%, 100% { transform: scale(1); filter: brightness(0.85) saturate(0.9); }
          50% { transform: scale(1.03); filter: brightness(1) saturate(1); }
        }
        @keyframes orb-think {
          0%, 100% { transform: scale(1); filter: brightness(0.9) saturate(1.1) hue-rotate(0deg); box-shadow: 0 0 15px rgba(168,85,247,0.3); }
          50% { transform: scale(1.06); filter: brightness(1.15) saturate(1.3) hue-rotate(10deg); box-shadow: 0 0 35px rgba(168,85,247,0.6); }
        }
        @keyframes orb-work {
          0%, 100% { transform: scale(1.02); filter: brightness(1.05) saturate(1.2); box-shadow: 0 0 20px rgba(34,197,94,0.3); }
          50% { transform: scale(1.08); filter: brightness(1.2) saturate(1.4); box-shadow: 0 0 40px rgba(34,197,94,0.6); }
        }
        @keyframes orb-ripple {
          0% { transform: scale(1); opacity: 0.6; }
          100% { transform: scale(2.5); opacity: 0; }
        }
        @keyframes orb-ring-spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes orb-dot-pulse {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.5); opacity: 0.6; }
        }
        @keyframes orb-glow-idle {
          0%, 100% { opacity: 0.15; }
          50% { opacity: 0.3; }
        }
      `}</style>
      <div className="relative flex items-center justify-center">
        {/* Ambient glow behind avatar */}
        <div
          className={cn(
            'absolute -inset-2 rounded-full blur-md transition-all duration-1000',
            agent.status === 'idle' && 'bg-slate-500/10',
            agent.status === 'thinking' && 'bg-purple-500/30',
            agent.status === 'working' && 'bg-green-500/30',
          )}
          style={{
            animation: agent.status === 'idle' ? 'orb-glow-idle 4s ease-in-out infinite' : undefined,
          }}
        />
        {/* Ripple effect for thinking */}
        {agent.status === 'thinking' && (
          <>
            <div
              className="absolute -inset-1 rounded-full border-2 border-purple-400/40"
              style={{ animation: 'orb-ripple 2s ease-out infinite' }}
            />
            <div
              className="absolute -inset-1 rounded-full border border-purple-400/25"
              style={{ animation: 'orb-ripple 2s ease-out infinite 0.8s' }}
            />
          </>
        )}
        {/* Rotating ring for working */}
        {agent.status === 'working' && (
          <div
            className="absolute -inset-2 rounded-full"
            style={{
              animation: 'orb-ring-spin 2.5s linear infinite',
              background: 'conic-gradient(from 0deg, transparent 50%, rgba(34,197,94,0.5) 75%, transparent 100%)',
            }}
          />
        )}
        {/* Main orb with avatar image */}
        <div
          className={cn(
            'relative size-16 rounded-full overflow-hidden',
            'border-2 transition-all duration-500',
            agent.status === 'idle' && 'border-white/10',
            agent.status === 'thinking' && 'border-purple-400/40',
            agent.status === 'working' && 'border-green-400/40',
          )}
          style={{
            animation: agent.status === 'idle'
              ? 'orb-breathe 4s ease-in-out infinite'
              : agent.status === 'thinking'
                ? 'orb-think 2s ease-in-out infinite'
                : agent.status === 'working'
                  ? 'orb-work 1.5s ease-in-out infinite'
                  : undefined,
          }}
        >
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={agent.name}
              className="size-full object-cover"
            />
          ) : (
            <div className="size-full flex items-center justify-center text-3xl bg-gradient-to-br from-white/10 to-white/5">
              {agent.emoji}
            </div>
          )}
        </div>
        {/* Status dot */}
        <div
          className={cn(
            'absolute -bottom-0.5 -right-0.5 size-4 rounded-full border-2 border-[#141414]',
            statusColors[agent.status],
          )}
          style={{
            animation: isActive ? 'orb-dot-pulse 1.5s ease-in-out infinite' : undefined,
          }}
        />
      </div>
    </>
  )
}

// ============================================
// Component: Agent Card
// ============================================

const markdownClasses = '[&_p]:m-0 [&_h1]:text-sm [&_h2]:text-sm [&_h3]:text-sm [&_h4]:text-sm [&_code]:text-xs [&_code]:bg-white/10 [&_code]:px-1 [&_code]:rounded [&_pre]:text-xs [&_pre]:bg-white/5 [&_pre]:p-1.5 [&_pre]:rounded [&_pre]:my-1 [&_hr]:my-1 [&_hr]:border-white/10 [&_strong]:text-slate-200 [&_a]:text-blue-400 [&_ul]:ml-3 [&_ol]:ml-3 [&_li]:text-sm'

function ExpandableText({ text, className, markdown = false }: { text: string; className?: string; markdown?: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const lineCount = text.split('\n').length
  const isLong = text.length > 80 || lineCount > 3

  return (
    <div
      className={cn(
        'relative',
        isLong && 'cursor-pointer group',
        className,
      )}
      onClick={() => isLong && setExpanded(prev => !prev)}
    >
      <div className={cn(
        expanded ? 'whitespace-pre-wrap' : 'line-clamp-2',
        markdown && markdownClasses,
      )}>
        {markdown ? (
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
        ) : (
          text
        )}
      </div>
      {isLong && (
        <span className={cn(
          'inline-flex items-center gap-0.5 text-[10px] mt-1 transition-colors',
          expanded ? 'text-slate-400' : 'text-slate-500 group-hover:text-slate-400',
        )}>
          <span className="material-symbols-outlined text-[12px]" style={{ transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}>
            expand_more
          </span>
          {expanded ? 'collapse' : 'show more'}
        </span>
      )}
    </div>
  )
}

function AgentCard({
  agent,
  onViewMemory,
}: {
  agent: AgentStatus
  onViewMemory: (agent: AgentStatus) => void
}) {
  return (
    <div className={cn(
      'bg-[#141414] border border-white/[0.08] rounded-xl p-5 transition-all duration-300',
      'hover:border-white/[0.15] hover:shadow-lg',
      'flex flex-col',
      agent.status === 'working' && 'border-green-500/20 shadow-[0_0_15px_rgba(34,197,94,0.05)]',
      agent.status === 'thinking' && 'border-purple-500/20 shadow-[0_0_15px_rgba(168,85,247,0.05)]',
    )}>
      {/* Header */}
      <div className="flex items-start gap-4 mb-4">
        <AgentOrb agent={agent} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="text-lg font-bold text-white">{agent.name}</h3>
            <div className={cn(
              'flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium',
              agent.status === 'idle' ? 'bg-white/5 text-slate-400' : 'bg-white/10 text-white',
            )}>
              <span className={cn('size-1.5 rounded-full', statusColors[agent.status])} />
              {statusLabels[agent.status]}
            </div>
          </div>
          <p className="text-xs text-slate-500">{agent.role}</p>
          <p className="text-[10px] text-slate-600 font-mono mt-1">{typeof agent.model === 'object' ? (agent.model as any).primary || JSON.stringify(agent.model) : agent.model}</p>
        </div>
      </div>

      {/* Last Activity */}
      <div className="mb-4">
        <div className="flex items-center gap-2 mb-1.5">
          <span className="material-symbols-outlined text-[14px] text-slate-500">history</span>
          <span className="text-xs font-medium text-slate-400">Last Activity</span>
          {agent.lastActivityTime && (
            <span className="text-[10px] text-slate-600 ml-auto">
              {timeAgo(agent.lastActivityTime)}
            </span>
          )}
        </div>
        {agent.lastActivity ? (
          <ExpandableText text={agent.lastActivity} markdown className="text-sm text-slate-300 leading-relaxed" />
        ) : (
          <p className="text-sm text-slate-300">No activity yet</p>
        )}
      </div>

      {/* Token Usage */}
      {agent.tokenUsage && (
        <div className="mb-4 grid grid-cols-3 gap-2">
          <div className="bg-white/[0.03] rounded-lg p-2.5">
            <span className="text-[10px] text-slate-500 block">Input</span>
            <span className="text-sm font-mono text-slate-200">
              {formatTokens(agent.tokenUsage.input)}
            </span>
          </div>
          <div className="bg-white/[0.03] rounded-lg p-2.5">
            <span className="text-[10px] text-slate-500 block">Output</span>
            <span className="text-sm font-mono text-slate-200">
              {formatTokens(agent.tokenUsage.output)}
            </span>
          </div>
          <div className="bg-white/[0.03] rounded-lg p-2.5">
            <span className="text-[10px] text-slate-500 block">Est. Cost</span>
            <span className="text-sm font-mono text-green-400">
              {estimateCost(agent.tokenUsage, agent.model)}
            </span>
          </div>
        </div>
      )}

      {/* Memory Excerpt */}
      {agent.memoryExcerpt && (
        <div className="mb-3">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="material-symbols-outlined text-[14px] text-slate-500">psychology</span>
            <span className="text-xs font-medium text-slate-400">Memory</span>
          </div>
          <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed font-mono bg-white/[0.02] rounded p-2">
            {agent.memoryExcerpt.substring(0, 120)}...
          </p>
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-2 pt-2 border-t border-white/[0.06] mt-auto">
        <button
          onClick={() => onViewMemory(agent)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-xs font-medium transition-all border border-white/[0.08]"
        >
          <span className="material-symbols-outlined text-[14px]">description</span>
          MEMORY.md
        </button>
        {agent.sessionId && (
          <span className="text-[10px] text-slate-600 font-mono ml-auto truncate max-w-[120px]">
            {agent.sessionId.substring(0, 8)}...
          </span>
        )}
      </div>
    </div>
  )
}

// ============================================
// Component: Team Activity Feed
// ============================================

function ActivityItem({ entry }: { entry: ActivityEntry }) {
  const [expanded, setExpanded] = useState(false)
  const config = activityTypeIcons[entry.type] || activityTypeIcons.message
  const isLong = entry.summary.length > 80 || entry.summary.split('\n').length > 3

  return (
    <div
      className={cn(
        'flex items-start gap-3 px-4 py-3 hover:bg-white/[0.02] transition-colors',
        isLong && 'cursor-pointer',
      )}
      onClick={() => isLong && setExpanded(prev => !prev)}
    >
      <span className="text-base mt-0.5 shrink-0">{entry.agentEmoji}</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-xs font-semibold text-slate-300">{entry.agent}</span>
          <span className={cn(
            'flex items-center gap-1 text-[10px]',
            config.color,
          )}>
            <span className="material-symbols-outlined text-[12px]">{config.icon}</span>
            {entry.type}
          </span>
          {isLong && (
            <span className="material-symbols-outlined text-[12px] text-slate-600 ml-auto transition-transform duration-200"
              style={{ transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)' }}>
              expand_more
            </span>
          )}
        </div>
        <div className={cn(
          'text-sm text-slate-400 [&_p]:m-0 [&_h1]:text-sm [&_h2]:text-sm [&_h3]:text-sm [&_h4]:text-sm [&_code]:text-xs [&_code]:bg-white/10 [&_code]:px-1 [&_code]:rounded [&_pre]:text-xs [&_pre]:bg-white/5 [&_pre]:p-1 [&_pre]:rounded [&_pre]:my-1 [&_hr]:my-0.5 [&_hr]:border-white/10 [&_strong]:text-slate-300 [&_a]:text-blue-400 [&_ul]:ml-3 [&_ol]:ml-3 [&_li]:text-sm',
          expanded ? 'whitespace-pre-wrap' : 'line-clamp-2',
        )}>
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{entry.summary}</ReactMarkdown>
        </div>
      </div>
      <span className="text-[10px] text-slate-600 shrink-0 mt-0.5">
        {entry.timestamp ? timeAgo(entry.timestamp) : ''}
      </span>
    </div>
  )
}

// ============================================
// Component: Team Activity Feed
// ============================================

function TeamActivityFeed({
  activities,
  loading,
}: {
  activities: ActivityEntry[]
  loading: boolean
}) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-2">
        <div className="size-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span className="text-xs text-slate-500">Loading activity...</span>
      </div>
    )
  }

  if (activities.length === 0) {
    return (
      <div className="text-center py-8 text-slate-500 text-sm">
        No recent activity
      </div>
    )
  }

  return (
    <div className="divide-y divide-white/[0.06]">
      {activities.map((entry, idx) => (
        <ActivityItem key={idx} entry={entry} />
      ))}
    </div>
  )
}

// ============================================
// Component: Relay Log
// ============================================

function RelayLog({
  messages,
  loading,
}: {
  messages: RelayMessage[]
  loading: boolean
}) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-2">
        <div className="size-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span className="text-xs text-slate-500">Loading relay log...</span>
      </div>
    )
  }

  if (messages.length === 0) {
    return (
      <div className="text-center py-8 text-slate-500 text-sm">
        No inter-agent messages yet
      </div>
    )
  }

  return (
    <div className="divide-y divide-white/[0.06]">
      {messages.map((msg, idx) => {
        const statusConfig = relayStatusConfig[msg.status] || relayStatusConfig.error
        return (
          <div key={idx} className="px-4 py-3 hover:bg-white/[0.02] transition-colors">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-semibold text-slate-300 capitalize">{msg.from}</span>
              <span className="material-symbols-outlined text-[14px] text-slate-500">arrow_forward</span>
              <span className="text-xs font-semibold text-slate-300 capitalize">{msg.to}</span>
              <span className={cn('text-[10px] px-1.5 py-0.5 rounded border font-medium ml-auto', {
                'bg-green-500/10 border-green-500/20 text-green-400': msg.status === 'delivered',
                'bg-red-500/10 border-red-500/20 text-red-400': msg.status === 'forbidden',
                'bg-orange-500/10 border-orange-500/20 text-orange-400': msg.status === 'error',
              })}>
                {statusConfig.label}
              </span>
            </div>
            <ExpandableText text={msg.message || '(empty message)'} markdown className="text-sm text-slate-400" />
            <span className="text-[10px] text-slate-600 mt-1 block">
              {msg.timestamp ? timeAgo(msg.timestamp) : ''}
            </span>
          </div>
        )
      })}
    </div>
  )
}

// ============================================
// Component: Memory Modal
// ============================================

function MemoryModal({
  agent,
  onClose,
}: {
  agent: AgentStatus
  onClose: () => void
}) {
  const [memory, setMemory] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiFetch<{ memory: string }>(`/api/playground/agents/${agent.id}/memory`)
      .then(data => setMemory(data.memory))
      .catch(() => setMemory('Failed to load memory.'))
      .finally(() => setLoading(false))
  }, [agent.id])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-[#1a1a1a] border border-white/[0.1] rounded-2xl w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center gap-3 px-6 py-4 border-b border-white/[0.08]">
          <span className="text-2xl">{agent.emoji}</span>
          <div className="flex-1">
            <h2 className="text-lg font-bold text-white">{agent.name}&apos;s Memory</h2>
            <p className="text-xs text-slate-500">MEMORY.md</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="size-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <pre className="text-sm text-slate-300 whitespace-pre-wrap font-mono leading-relaxed">
              {memory}
            </pre>
          )}
        </div>
      </div>
    </div>
  )
}

// ============================================
// Component: Team Stats Banner
// ============================================

function TeamStats({ agents }: { agents: AgentStatus[] }) {
  const working = agents.filter(a => a.status === 'working').length
  const thinking = agents.filter(a => a.status === 'thinking').length
  const idle = agents.filter(a => a.status === 'idle').length

  const totalInput = agents.reduce((sum, a) => sum + (a.tokenUsage?.input || 0), 0)
  const totalOutput = agents.reduce((sum, a) => sum + (a.tokenUsage?.output || 0), 0)

  const totalCost = agents.reduce((sum, a) => {
    if (!a.tokenUsage) return sum
    const modelStr = typeof a.model === 'object' ? (a.model as any).primary || JSON.stringify(a.model) : String(a.model || '')
    const isOpus = modelStr.includes('opus')
    const inputRate = isOpus ? 15 : 3
    const outputRate = isOpus ? 75 : 15
    return sum + (a.tokenUsage.input * inputRate + a.tokenUsage.output * outputRate) / 1_000_000
  }, 0)

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <div className="bg-[#141414] border border-white/[0.08] rounded-xl p-4 flex flex-col justify-center">
        <span className="text-2xl font-bold text-green-400">{working}</span>
        <span className="text-xs text-slate-400 mt-1">Working</span>
      </div>
      <div className="bg-[#141414] border border-white/[0.08] rounded-xl p-4 flex flex-col justify-center">
        <span className="text-2xl font-bold text-purple-400">{thinking}</span>
        <span className="text-xs text-slate-400 mt-1">Thinking</span>
      </div>
      <div className="bg-[#141414] border border-white/[0.08] rounded-xl p-4 flex flex-col justify-center">
        <span className="text-2xl font-bold text-slate-400">{idle}</span>
        <span className="text-xs text-slate-400 mt-1">Idle</span>
      </div>
      <div className="bg-[#141414] border border-white/[0.08] rounded-xl p-4 flex flex-col justify-center">
        <span className="text-2xl font-bold text-emerald-400">${totalCost.toFixed(2)}</span>
        <span className="text-xs text-slate-400 mt-1">Total Cost</span>
      </div>
    </div>
  )
}

// ============================================
// Component: Sites Panel
// ============================================

function SiteCard({ site }: { site: SiteHealth }) {
  const isUp = site.status === 'up'

  return (
    <div className={cn(
      'bg-[#141414] border rounded-xl p-4 transition-all duration-300',
      isUp ? 'border-white/[0.08] hover:border-white/[0.15]' : 'border-red-500/30 hover:border-red-500/50',
    )}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-semibold text-white truncate">{site.name}</h4>
          <a
            href={site.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-slate-500 hover:text-blue-400 transition-colors truncate block"
          >
            {site.url.replace('https://', '')}
          </a>
        </div>
        <div className={cn(
          'flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium shrink-0',
          isUp ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400',
        )}>
          <span className={cn('size-1.5 rounded-full', isUp ? 'bg-green-500' : 'bg-red-500')} />
          {isUp ? 'Up' : 'Down'}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="bg-white/[0.03] rounded-lg p-2">
          <span className="text-[10px] text-slate-500 block">Response</span>
          <span className={cn(
            'text-sm font-mono',
            site.responseTime === null ? 'text-slate-500' :
            site.responseTime < 200 ? 'text-green-400' :
            site.responseTime < 500 ? 'text-amber-400' : 'text-red-400'
          )}>
            {site.responseTime !== null ? `${site.responseTime}ms` : '—'}
          </span>
        </div>
        <div className="bg-white/[0.03] rounded-lg p-2">
          <span className="text-[10px] text-slate-500 block">Checked</span>
          <span className="text-sm font-mono text-slate-300">
            {site.lastChecked ? timeAgo(site.lastChecked) : '—'}
          </span>
        </div>
      </div>
    </div>
  )
}

function SitesPanel({
  sites,
  loading,
  onRefresh,
}: {
  sites: SiteHealth[]
  loading: boolean
  onRefresh: () => void
}) {
  const upCount = sites.filter(s => s.status === 'up').length
  const downCount = sites.filter(s => s.status === 'down').length

  return (
    <div className="bg-[#141414] border border-white/[0.08] rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-white/[0.08] flex items-center gap-3">
        <span className="material-symbols-outlined text-cyan-400 text-[20px]">dns</span>
        <h3 className="text-sm font-semibold text-white">Sites</h3>
        <div className="flex items-center gap-2 ml-auto">
          {!loading && (
            <>
              <span className="bg-green-500/10 text-green-400 px-1.5 py-0.5 rounded text-xs border border-green-500/20">
                {upCount} up
              </span>
              {downCount > 0 && (
                <span className="bg-red-500/10 text-red-400 px-1.5 py-0.5 rounded text-xs border border-red-500/20">
                  {downCount} down
                </span>
              )}
            </>
          )}
          <button
            onClick={onRefresh}
            disabled={loading}
            className={cn(
              'flex items-center gap-1 px-2 py-1 bg-white/5 hover:bg-white/10 text-slate-400 rounded text-xs transition-all border border-white/[0.08]',
              loading && 'opacity-50 cursor-not-allowed',
            )}
          >
            <span className={cn('material-symbols-outlined text-[14px]', loading && 'animate-spin')}>
              {loading ? 'progress_activity' : 'refresh'}
            </span>
          </button>
        </div>
      </div>
      <div className="p-4">
        {loading && sites.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 gap-2">
            <div className="size-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <span className="text-xs text-slate-500">Checking sites...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {sites.map((site) => (
              <SiteCard key={site.url} site={site} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ============================================
// Main Page
// ============================================

export default function PlaygroundDashboard() {
  const [agents, setAgents] = useState<AgentStatus[]>([])
  const [activities, setActivities] = useState<ActivityEntry[]>([])
  const [relayMessages, setRelayMessages] = useState<RelayMessage[]>([])
  const [sites, setSites] = useState<SiteHealth[]>([])
  const [agentsLoading, setAgentsLoading] = useState(true)
  const [activitiesLoading, setActivitiesLoading] = useState(true)
  const [relayLoading, setRelayLoading] = useState(true)
  const [sitesLoading, setSitesLoading] = useState(true)
  const [selectedAgent, setSelectedAgent] = useState<AgentStatus | null>(null)

  // Load data
  const loadAgents = useCallback(() => {
    apiFetch<AgentStatus[]>('/api/playground/agents')
      .then(setAgents)
      .catch(console.error)
      .finally(() => setAgentsLoading(false))
  }, [])

  const loadActivities = useCallback(() => {
    apiFetch<ActivityEntry[]>('/api/playground/activity')
      .then(setActivities)
      .catch(console.error)
      .finally(() => setActivitiesLoading(false))
  }, [])

  const loadRelay = useCallback(() => {
    apiFetch<RelayMessage[]>('/api/playground/relay')
      .then(setRelayMessages)
      .catch(console.error)
      .finally(() => setRelayLoading(false))
  }, [])

  const loadSites = useCallback(() => {
    setSitesLoading(true)
    apiFetch<SiteHealth[]>('/api/playground/sites')
      .then(setSites)
      .catch(console.error)
      .finally(() => setSitesLoading(false))
  }, [])

  useEffect(() => {
    loadAgents()
    loadActivities()
    loadRelay()
    loadSites()
  }, [loadAgents, loadActivities, loadRelay, loadSites])

  // Auto-refresh every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      loadAgents()
      loadActivities()
      loadRelay()
    }, 30_000)
    return () => clearInterval(interval)
  }, [loadAgents, loadActivities, loadRelay])

  // Auto-refresh sites every 60 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      loadSites()
    }, 60_000)
    return () => clearInterval(interval)
  }, [loadSites])

  return (
    <div className="flex flex-col gap-5 max-w-[1400px] mx-auto">
      {/* Page Header */}
      <header className="flex flex-wrap justify-between items-center gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-3">
            <span className="material-symbols-outlined text-primary">groups</span>
            Agent Playground
          </h1>
          <p className="text-sm text-slate-400">
            Autonomous agent team — Sage, Bolt &amp; Wren
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { loadAgents(); loadActivities(); loadRelay(); loadSites() }}
            className="flex items-center gap-2 h-8 px-3 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-xs font-medium transition-all border border-white/[0.08]"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            Refresh
          </button>
        </div>
      </header>

      {/* Team Stats */}
      {!agentsLoading && <TeamStats agents={agents} />}

      {/* Agent Cards */}
      {agentsLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {agents.map(agent => (
            <AgentCard
              key={agent.id}
              agent={agent}
              onViewMemory={setSelectedAgent}
            />
          ))}
        </div>
      )}

      {/* Sites Panel */}
      <SitesPanel sites={sites} loading={sitesLoading} onRefresh={loadSites} />

      {/* Activity Feed + Relay Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Team Activity Feed */}
        <div className="bg-[#141414] border border-white/[0.08] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-white/[0.08] flex items-center gap-3">
            <span className="material-symbols-outlined text-blue-400 text-[20px]">timeline</span>
            <h3 className="text-sm font-semibold text-white">Team Activity Feed</h3>
            <span className="bg-white/5 text-slate-400 px-1.5 py-0.5 rounded text-xs border border-white/[0.08]">
              {activities.length}
            </span>
          </div>
          <div className="max-h-[500px] overflow-y-auto">
            <TeamActivityFeed activities={activities} loading={activitiesLoading} />
          </div>
        </div>

        {/* Inter-Agent Relay Log */}
        <div className="bg-[#141414] border border-white/[0.08] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-white/[0.08] flex items-center gap-3">
            <span className="material-symbols-outlined text-purple-400 text-[20px]">swap_horiz</span>
            <h3 className="text-sm font-semibold text-white">Inter-Agent Relay</h3>
            <span className="bg-white/5 text-slate-400 px-1.5 py-0.5 rounded text-xs border border-white/[0.08]">
              {relayMessages.length}
            </span>
          </div>
          <div className="max-h-[500px] overflow-y-auto">
            <RelayLog messages={relayMessages} loading={relayLoading} />
          </div>
        </div>
      </div>

      {/* Memory Modal */}
      {selectedAgent && (
        <MemoryModal
          agent={selectedAgent}
          onClose={() => setSelectedAgent(null)}
        />
      )}
    </div>
  )
}
