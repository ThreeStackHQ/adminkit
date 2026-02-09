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

interface PlaygroundTask {
  id: string
  title: string
  description: string | null
  status: 'todo' | 'in_progress' | 'review' | 'done'
  agentId: string | null
  projectId: string | null
  deadline: string | null
  createdAt: string
  updatedAt: string
  project?: PlaygroundProject
}

interface PlaygroundProject {
  id: string
  name: string
  description: string | null
  status: 'idea' | 'active' | 'completed' | 'archived'
  repoUrl: string | null
  demoUrl: string | null
  previewUrl: string | null
  techStack: string | null
  createdAt: string
  updatedAt: string
  tasks?: PlaygroundTask[]
  docs?: PlaygroundDoc[]
}

interface PlaygroundDoc {
  id: string
  projectId: string
  title: string
  content: string | null
  docType: 'meeting_notes' | 'research' | 'prd' | 'architecture' | 'other'
  createdAt: string
  updatedAt: string
  project?: PlaygroundProject
}

type TabType = 'agents' | 'tasks' | 'projects' | 'docs'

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

const taskStatusLabels: Record<string, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  review: 'Review',
  done: 'Done',
}

const projectStatusLabels: Record<string, string> = {
  idea: 'Idea',
  active: 'Active',
  completed: 'Completed',
  archived: 'Archived',
}

const projectStatusColors: Record<string, string> = {
  idea: 'bg-purple-500/10 border-purple-500/20 text-purple-400',
  active: 'bg-green-500/10 border-green-500/20 text-green-400',
  completed: 'bg-blue-500/10 border-blue-500/20 text-blue-400',
  archived: 'bg-slate-500/10 border-slate-500/20 text-slate-400',
}

const docTypeLabels: Record<string, string> = {
  meeting_notes: 'Meeting Notes',
  research: 'Research',
  prd: 'PRD',
  architecture: 'Architecture',
  other: 'Other',
}

const docTypeIcons: Record<string, string> = {
  meeting_notes: 'event_note',
  research: 'science',
  prd: 'description',
  architecture: 'architecture',
  other: 'article',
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

function formatDeadline(deadline: string | null): string {
  if (!deadline) return ''
  const date = new Date(deadline)
  const now = new Date()
  const diffMs = date.getTime() - now.getTime()
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))
  
  if (diffDays < 0) return 'Overdue'
  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Tomorrow'
  if (diffDays < 7) return `${diffDays}d`
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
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
// Component: Task Detail Panel
// ============================================

function TaskDetailPanel({
  taskId,
  onClose,
  onUpdate,
}: {
  taskId: string
  onClose: () => void
  onUpdate: () => void
}) {
  const [task, setTask] = useState<PlaygroundTask | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [formData, setFormData] = useState<Partial<PlaygroundTask>>({})

  useEffect(() => {
    apiFetch<PlaygroundTask>(`/api/playground/tasks/${taskId}`)
      .then(data => {
        setTask(data)
        setFormData(data)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [taskId])

  const handleSave = useCallback(() => {
    if (!task) return
    apiFetch(`/api/playground/tasks/${task.id}`, {
      method: 'PATCH',
      body: JSON.stringify(formData),
    })
      .then(() => {
        setEditing(false)
        onUpdate()
        // Refresh task data
        return apiFetch<PlaygroundTask>(`/api/playground/tasks/${taskId}`)
      })
      .then(setTask)
      .catch(console.error)
  }, [task, formData, onUpdate, taskId])

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
        <div className="flex flex-col items-center gap-2">
          <div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-slate-400">Loading task...</span>
        </div>
      </div>
    )
  }

  if (!task) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
        <div className="text-center text-slate-400">Task not found</div>
      </div>
    )
  }

  const deadlineText = formatDeadline(task.deadline)
  const isOverdue = task.deadline && new Date(task.deadline) < new Date() && task.status !== 'done'

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      
      <div className="relative bg-[#1a1a1a] border border-white/[0.1] rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <span className="material-symbols-outlined text-primary text-[24px]">task_alt</span>
            {editing ? (
              <input
                type="text"
                value={formData.title || ''}
                onChange={e => setFormData({ ...formData, title: e.target.value })}
                className="flex-1 px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-lg font-bold focus:outline-none focus:border-primary"
              />
            ) : (
              <h2 className="text-lg font-bold text-white truncate">{task.title}</h2>
            )}
          </div>
          <div className="flex items-center gap-2">
            {editing ? (
              <>
                <button
                  onClick={() => {
                    setEditing(false)
                    setFormData(task)
                  }}
                  className="px-3 py-1.5 text-sm bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  className="px-3 py-1.5 text-sm bg-primary hover:bg-primary/90 text-white rounded-lg transition-all"
                >
                  Save
                </button>
              </>
            ) : (
              <button
                onClick={() => setEditing(true)}
                className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
              >
                <span className="material-symbols-outlined">edit</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Status */}
          <div>
            <label className="block text-sm font-medium text-slate-400 mb-2">Status</label>
            {editing ? (
              <select
                value={formData.status || ''}
                onChange={e => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
              >
                {Object.entries(taskStatusLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            ) : (
              <span className={cn('inline-flex px-3 py-1.5 rounded-lg text-sm font-medium border', {
                'bg-slate-500/10 border-slate-500/20 text-slate-400': task.status === 'todo',
                'bg-blue-500/10 border-blue-500/20 text-blue-400': task.status === 'in_progress',
                'bg-amber-500/10 border-amber-500/20 text-amber-400': task.status === 'review',
                'bg-green-500/10 border-green-500/20 text-green-400': task.status === 'done',
              })}>
                {taskStatusLabels[task.status]}
              </span>
            )}
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-slate-400 mb-2">Description</label>
            {editing ? (
              <textarea
                value={formData.description || ''}
                onChange={e => setFormData({ ...formData, description: e.target.value })}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary min-h-[120px]"
                placeholder="Describe what needs to be done..."
              />
            ) : task.description ? (
              <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{task.description}</p>
            ) : (
              <p className="text-sm text-slate-500 italic">No description</p>
            )}
          </div>

          {/* Agent & Deadline */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-400 mb-2">Assigned Agent</label>
              {editing ? (
                <select
                  value={formData.agentId || ''}
                  onChange={e => setFormData({ ...formData, agentId: e.target.value })}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
                >
                  <option value="">None</option>
                  <option value="sage">🧠 Sage</option>
                  <option value="bolt">⚡ Bolt</option>
                  <option value="wren">🕊️ Wren</option>
                </select>
              ) : task.agentId ? (
                <span className={cn('inline-flex px-3 py-1.5 rounded-lg text-sm font-medium border capitalize', {
                  'bg-violet-500/10 border-violet-500/20 text-violet-400': task.agentId === 'sage',
                  'bg-amber-500/10 border-amber-500/20 text-amber-400': task.agentId === 'bolt',
                  'bg-sky-500/10 border-sky-500/20 text-sky-400': task.agentId === 'wren',
                  'bg-purple-500/10 border-purple-500/20 text-purple-400': !['sage', 'bolt', 'wren'].includes(task.agentId),
                })}>
                  {task.agentId === 'sage' ? '🧠 Sage' : task.agentId === 'bolt' ? '⚡ Bolt' : task.agentId === 'wren' ? '🕊️ Wren' : task.agentId}
                </span>
              ) : (
                <p className="text-sm text-slate-500 italic">Not assigned</p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-400 mb-2">Deadline</label>
              {editing ? (
                <input
                  type="datetime-local"
                  value={formData.deadline ? new Date(formData.deadline).toISOString().slice(0, 16) : ''}
                  onChange={e => setFormData({ ...formData, deadline: e.target.value || null })}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
                />
              ) : task.deadline ? (
                <span className={cn('inline-flex px-3 py-1.5 rounded-lg text-sm font-medium border', {
                  'bg-red-500/10 border-red-500/20 text-red-400': isOverdue,
                  'bg-blue-500/10 border-blue-500/20 text-blue-400': !isOverdue,
                })}>
                  {deadlineText}
                  {isOverdue && ' (Overdue)'}
                </span>
              ) : (
                <p className="text-sm text-slate-500 italic">No deadline</p>
              )}
            </div>
          </div>

          {/* Project */}
          {task.project && (
            <div>
              <label className="block text-sm font-medium text-slate-400 mb-2">Project</label>
              <div className="flex items-center gap-2 px-3 py-2 bg-white/[0.03] rounded-lg">
                <span className="material-symbols-outlined text-[18px] text-slate-400">folder</span>
                <span className="text-sm text-slate-300">{task.project.name}</span>
                <span className={cn('ml-auto px-2 py-0.5 rounded text-xs border', projectStatusColors[task.project.status])}>
                  {projectStatusLabels[task.project.status]}
                </span>
              </div>
            </div>
          )}

          {/* Metadata */}
          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/[0.08]">
            <div>
              <span className="block text-xs text-slate-500 mb-1">Created</span>
              <span className="text-sm text-slate-300">{new Date(task.createdAt).toLocaleDateString()}</span>
            </div>
            <div>
              <span className="block text-xs text-slate-500 mb-1">Updated</span>
              <span className="text-sm text-slate-300">{new Date(task.updatedAt).toLocaleDateString()}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ============================================
// Component: Task Card (for Kanban)
// ============================================

function TaskCard({ task, onUpdate, onDelete, onOpenDetail }: { 
  task: PlaygroundTask
  onUpdate: (id: string, updates: Partial<PlaygroundTask>) => void
  onDelete: (id: string) => void
  onOpenDetail: (id: string) => void
}) {
  const deadlineText = formatDeadline(task.deadline)
  const isOverdue = task.deadline && new Date(task.deadline) < new Date() && task.status !== 'done'

  return (
    <div 
      className="bg-white/[0.03] border border-white/[0.08] rounded-lg p-3 hover:bg-white/[0.05] hover:border-white/[0.15] transition-all group cursor-pointer"
      onClick={() => onOpenDetail(task.id)}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <h4 className="text-sm font-semibold text-white flex-1 line-clamp-2">
          {task.title}
        </h4>
        <button
          onClick={(e) => {
            e.stopPropagation()
            onDelete(task.id)
          }}
          className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-500 hover:text-red-400"
        >
          <span className="material-symbols-outlined text-[16px]">delete</span>
        </button>
      </div>

      {task.description && (
        <p className="text-xs text-slate-400 mb-2 line-clamp-2">{task.description}</p>
      )}

      <div className="flex items-center gap-2 flex-wrap text-xs">
        {task.agentId && (
          <span className={cn(
            'px-1.5 py-0.5 rounded capitalize border',
            task.agentId === 'sage' && 'bg-violet-500/10 border-violet-500/20 text-violet-400',
            task.agentId === 'bolt' && 'bg-amber-500/10 border-amber-500/20 text-amber-400',
            task.agentId === 'wren' && 'bg-sky-500/10 border-sky-500/20 text-sky-400',
            !['sage', 'bolt', 'wren'].includes(task.agentId) && 'bg-purple-500/10 border-purple-500/20 text-purple-400'
          )}>
            {task.agentId === 'sage' ? '🧠 Sage' : task.agentId === 'bolt' ? '⚡ Bolt' : task.agentId === 'wren' ? '🕊️ Wren' : task.agentId}
          </span>
        )}
        {task.deadline && (
          <span className={cn(
            'px-1.5 py-0.5 rounded border',
            isOverdue ? 'bg-red-500/10 border-red-500/20 text-red-400' : 'bg-blue-500/10 border-blue-500/20 text-blue-400'
          )}>
            {deadlineText}
          </span>
        )}
      </div>
    </div>
  )
}

// ============================================
// Component: Kanban Column
// ============================================

function KanbanColumn({ 
  status, 
  tasks, 
  onUpdate,
  onDelete,
  onOpenDetail,
}: { 
  status: 'todo' | 'in_progress' | 'review' | 'done'
  tasks: PlaygroundTask[]
  onUpdate: (id: string, updates: Partial<PlaygroundTask>) => void
  onDelete: (id: string) => void
  onOpenDetail: (id: string) => void
}) {
  return (
    <div className="flex flex-col min-w-[280px]">
      <div className="flex items-center gap-2 mb-3 px-2">
        <h3 className="text-sm font-semibold text-white">{taskStatusLabels[status]}</h3>
        <span className="bg-white/10 text-slate-400 px-1.5 py-0.5 rounded text-xs">
          {tasks.length}
        </span>
      </div>
      <div className="flex flex-col gap-2 flex-1">
        {tasks.map(task => (
          <TaskCard 
            key={task.id} 
            task={task} 
            onUpdate={onUpdate}
            onDelete={onDelete}
            onOpenDetail={onOpenDetail}
          />
        ))}
        {tasks.length === 0 && (
          <div className="text-center py-8 text-slate-600 text-xs border border-dashed border-white/[0.08] rounded-lg">
            No tasks
          </div>
        )}
      </div>
    </div>
  )
}

// ============================================
// Component: New Task Modal
// ============================================

function NewTaskModal({ onClose, onCreate }: {
  onClose: () => void
  onCreate: (task: Omit<PlaygroundTask, 'id' | 'createdAt' | 'updatedAt'>) => void
}) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<'todo' | 'in_progress' | 'review' | 'done'>('todo')
  const [agentId, setAgentId] = useState('')
  const [deadline, setDeadline] = useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onCreate({
      title,
      description: description || null,
      status,
      agentId: agentId || null,
      projectId: null,
      deadline: deadline || null,
    })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-[#1a1a1a] border border-white/[0.1] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
          <h2 className="text-lg font-bold text-white">New Task</h2>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/10 text-slate-400">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Title</label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Description</label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary min-h-[80px]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Status</label>
            <select
              value={status}
              onChange={e => setStatus(e.target.value as any)}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
            >
              {Object.entries(taskStatusLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Agent</label>
            <select
              value={agentId}
              onChange={e => setAgentId(e.target.value)}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
            >
              <option value="">None</option>
              <option value="sage">Sage</option>
              <option value="bolt">Bolt</option>
              <option value="wren">Wren</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Deadline</label>
            <input
              type="datetime-local"
              value={deadline}
              onChange={e => setDeadline(e.target.value)}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
            />
          </div>
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-sm font-medium transition-all border border-white/[0.08]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2 bg-primary hover:bg-primary/90 text-white rounded-lg text-sm font-medium transition-all"
            >
              Create
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ============================================
// Component: Project Detail Panel
// ============================================

function ProjectDetailPanel({
  projectId,
  onClose,
  onUpdate,
}: {
  projectId: string
  onClose: () => void
  onUpdate: () => void
}) {
  const [project, setProject] = useState<PlaygroundProject | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [formData, setFormData] = useState<Partial<PlaygroundProject>>({})

  useEffect(() => {
    apiFetch<PlaygroundProject>(`/api/playground/projects/${projectId}`)
      .then(data => {
        setProject(data)
        setFormData(data)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [projectId])

  const handleSave = useCallback(() => {
    if (!project) return
    apiFetch(`/api/playground/projects/${project.id}`, {
      method: 'PATCH',
      body: JSON.stringify(formData),
    })
      .then(() => {
        setEditing(false)
        onUpdate()
        // Refresh project data
        return apiFetch<PlaygroundProject>(`/api/playground/projects/${projectId}`)
      })
      .then(setProject)
      .catch(console.error)
  }, [project, formData, onUpdate, projectId])

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
        <div className="flex flex-col items-center gap-2">
          <div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-slate-400">Loading project...</span>
        </div>
      </div>
    )
  }

  if (!project) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
        <div className="text-center text-slate-400">Project not found</div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      
      <div className="relative bg-[#1a1a1a] border border-white/[0.1] rounded-t-2xl sm:rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <span className="material-symbols-outlined text-primary text-[24px]">folder</span>
            {editing ? (
              <input
                type="text"
                value={formData.name || ''}
                onChange={e => setFormData({ ...formData, name: e.target.value })}
                className="flex-1 px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-lg font-bold focus:outline-none focus:border-primary"
              />
            ) : (
              <h2 className="text-lg font-bold text-white truncate">{project.name}</h2>
            )}
          </div>
          <div className="flex items-center gap-2">
            {editing ? (
              <>
                <button
                  onClick={() => {
                    setEditing(false)
                    setFormData(project)
                  }}
                  className="px-3 py-1.5 text-sm bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  className="px-3 py-1.5 text-sm bg-primary hover:bg-primary/90 text-white rounded-lg transition-all"
                >
                  Save
                </button>
              </>
            ) : (
              <button
                onClick={() => setEditing(true)}
                className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
              >
                <span className="material-symbols-outlined">edit</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Status */}
          <div>
            <label className="block text-sm font-medium text-slate-400 mb-2">Status</label>
            {editing ? (
              <select
                value={formData.status || ''}
                onChange={e => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
              >
                {Object.entries(projectStatusLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            ) : (
              <span className={cn('inline-flex px-3 py-1.5 rounded-lg text-sm font-medium border', projectStatusColors[project.status])}>
                {projectStatusLabels[project.status]}
              </span>
            )}
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-slate-400 mb-2">Description</label>
            {editing ? (
              <textarea
                value={formData.description || ''}
                onChange={e => setFormData({ ...formData, description: e.target.value })}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary min-h-[120px]"
                placeholder="Describe the project, target audience, what problem it solves, and why you're building it..."
              />
            ) : project.description ? (
              <div className={cn('text-sm text-slate-300 leading-relaxed whitespace-pre-wrap', markdownClasses)}>
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{project.description}</ReactMarkdown>
              </div>
            ) : (
              <p className="text-sm text-slate-500 italic">No description</p>
            )}
          </div>

          {/* Tech Stack */}
          <div>
            <label className="block text-sm font-medium text-slate-400 mb-2">Tech Stack</label>
            {editing ? (
              <input
                type="text"
                value={formData.techStack || ''}
                onChange={e => setFormData({ ...formData, techStack: e.target.value })}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
                placeholder="e.g., Next.js, TypeScript, PostgreSQL, Tailwind"
              />
            ) : project.techStack ? (
              <p className="text-sm text-slate-300">{project.techStack}</p>
            ) : (
              <p className="text-sm text-slate-500 italic">No tech stack specified</p>
            )}
          </div>

          {/* Links */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-400 mb-2">Repository URL</label>
              {editing ? (
                <input
                  type="url"
                  value={formData.repoUrl || ''}
                  onChange={e => setFormData({ ...formData, repoUrl: e.target.value })}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
                  placeholder="https://github.com/..."
                />
              ) : project.repoUrl ? (
                <a
                  href={project.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-sm text-blue-400 hover:text-blue-300 transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">code</span>
                  <span className="truncate">{project.repoUrl}</span>
                </a>
              ) : (
                <p className="text-sm text-slate-500 italic">No repository</p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-400 mb-2">Demo URL</label>
              {editing ? (
                <input
                  type="url"
                  value={formData.demoUrl || ''}
                  onChange={e => setFormData({ ...formData, demoUrl: e.target.value })}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
                  placeholder="https://..."
                />
              ) : project.demoUrl ? (
                <a
                  href={project.demoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-sm text-blue-400 hover:text-blue-300 transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">open_in_new</span>
                  <span className="truncate">{project.demoUrl}</span>
                </a>
              ) : (
                <p className="text-sm text-slate-500 italic">No demo</p>
              )}
            </div>
          </div>

          {/* Preview URL */}
          <div>
            <label className="block text-sm font-medium text-slate-400 mb-2">Preview URL</label>
            {editing ? (
              <input
                type="url"
                value={formData.previewUrl || ''}
                onChange={e => setFormData({ ...formData, previewUrl: e.target.value })}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
                placeholder="https://my-project-dev.codevier.com"
              />
            ) : project.previewUrl ? (
              <a
                href={project.previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 hover:text-emerald-300 rounded-lg text-sm font-medium transition-all border border-emerald-500/20"
              >
                <span className="material-symbols-outlined text-[16px]">launch</span>
                Open Preview
              </a>
            ) : (
              <p className="text-sm text-slate-500 italic">No preview URL</p>
            )}
          </div>

          {/* Tasks */}
          {project.tasks && project.tasks.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-slate-400 mb-2">Tasks ({project.tasks.length})</label>
              <div className="space-y-2">
                {project.tasks.map(task => (
                  <div key={task.id} className="flex items-center gap-2 px-3 py-2 bg-white/[0.03] rounded-lg text-sm">
                    <span className={cn('px-1.5 py-0.5 rounded text-xs border', {
                      'bg-slate-500/10 border-slate-500/20 text-slate-400': task.status === 'todo',
                      'bg-blue-500/10 border-blue-500/20 text-blue-400': task.status === 'in_progress',
                      'bg-amber-500/10 border-amber-500/20 text-amber-400': task.status === 'review',
                      'bg-green-500/10 border-green-500/20 text-green-400': task.status === 'done',
                    })}>
                      {taskStatusLabels[task.status]}
                    </span>
                    <span className="flex-1 text-slate-300 truncate">{task.title}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Metadata */}
          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/[0.08]">
            <div>
              <span className="block text-xs text-slate-500 mb-1">Created</span>
              <span className="text-sm text-slate-300">{new Date(project.createdAt).toLocaleDateString()}</span>
            </div>
            <div>
              <span className="block text-xs text-slate-500 mb-1">Updated</span>
              <span className="text-sm text-slate-300">{new Date(project.updatedAt).toLocaleDateString()}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ============================================
// Component: Project Card
// ============================================

function ProjectCard({ project, onUpdate, onDelete, onOpenDetail }: {
  project: PlaygroundProject
  onUpdate: (id: string, updates: Partial<PlaygroundProject>) => void
  onDelete: (id: string) => void
  onOpenDetail: (id: string) => void
}) {
  const taskCount = project.tasks?.length || 0

  return (
    <div 
      className="bg-[#141414] border border-white/[0.08] rounded-xl p-4 hover:border-white/[0.15] transition-all group cursor-pointer"
      onClick={() => onOpenDetail(project.id)}
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <h3 className="text-base font-bold text-white flex-1">{project.name}</h3>
        <button
          onClick={(e) => {
            e.stopPropagation()
            onDelete(project.id)
          }}
          className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-500 hover:text-red-400"
        >
          <span className="material-symbols-outlined text-[18px]">delete</span>
        </button>
      </div>

      {project.description && (
        <p className="text-sm text-slate-400 mb-3 line-clamp-2">{project.description}</p>
      )}

      <div className="flex items-center gap-2 mb-3">
        <span className={cn('px-2 py-1 rounded text-xs font-medium border', projectStatusColors[project.status])}>
          {projectStatusLabels[project.status]}
        </span>
        {taskCount > 0 && (
          <span className="bg-white/5 text-slate-400 px-2 py-1 rounded text-xs border border-white/[0.08]">
            {taskCount} task{taskCount !== 1 ? 's' : ''}
          </span>
        )}
      </div>

      {project.techStack && (
        <p className="text-xs text-slate-500 mb-3 line-clamp-1">
          <span className="font-medium">Tech:</span> {project.techStack}
        </p>
      )}

      <div className="flex gap-2">
        {project.repoUrl && (
          <a
            href={project.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1 px-2 py-1 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded text-xs transition-all border border-white/[0.08]"
          >
            <span className="material-symbols-outlined text-[14px]">code</span>
            Repo
          </a>
        )}
        {project.demoUrl && (
          <a
            href={project.demoUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1 px-2 py-1 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded text-xs transition-all border border-white/[0.08]"
          >
            <span className="material-symbols-outlined text-[14px]">open_in_new</span>
            Demo
          </a>
        )}
        {project.previewUrl && (
          <a
            href={project.previewUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1 px-2 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 hover:text-emerald-300 rounded text-xs transition-all border border-emerald-500/20"
          >
            <span className="material-symbols-outlined text-[14px]">launch</span>
            Preview
          </a>
        )}
      </div>
    </div>
  )
}

// ============================================
// Component: New Project Modal
// ============================================

function NewProjectModal({ onClose, onCreate }: {
  onClose: () => void
  onCreate: (project: Omit<PlaygroundProject, 'id' | 'createdAt' | 'updatedAt' | 'tasks' | 'docs'>) => void
}) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<'idea' | 'active' | 'completed' | 'archived'>('idea')
  const [repoUrl, setRepoUrl] = useState('')
  const [demoUrl, setDemoUrl] = useState('')
  const [previewUrl, setPreviewUrl] = useState('')
  const [techStack, setTechStack] = useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onCreate({
      name,
      description: description || null,
      status,
      repoUrl: repoUrl || null,
      demoUrl: demoUrl || null,
      previewUrl: previewUrl || null,
      techStack: techStack || null,
    })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-[#1a1a1a] border border-white/[0.1] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
          <h2 className="text-lg font-bold text-white">New Project</h2>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/10 text-slate-400">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Name</label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Description</label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary min-h-[80px]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Status</label>
            <select
              value={status}
              onChange={e => setStatus(e.target.value as any)}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
            >
              {Object.entries(projectStatusLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Repo URL</label>
            <input
              type="url"
              value={repoUrl}
              onChange={e => setRepoUrl(e.target.value)}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Demo URL</label>
            <input
              type="url"
              value={demoUrl}
              onChange={e => setDemoUrl(e.target.value)}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Preview URL</label>
            <input
              type="url"
              value={previewUrl}
              onChange={e => setPreviewUrl(e.target.value)}
              placeholder="Auto-generated if empty"
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Tech Stack</label>
            <input
              type="text"
              value={techStack}
              onChange={e => setTechStack(e.target.value)}
              placeholder="e.g., Next.js, TypeScript, PostgreSQL"
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
            />
          </div>
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-sm font-medium transition-all border border-white/[0.08]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2 bg-primary hover:bg-primary/90 text-white rounded-lg text-sm font-medium transition-all"
            >
              Create
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ============================================
// Component: Tasks Tab
// ============================================

function TasksTab() {
  const [tasks, setTasks] = useState<PlaygroundTask[]>([])
  const [projects, setProjects] = useState<PlaygroundProject[]>([])
  const [loading, setLoading] = useState(true)
  const [showNewTask, setShowNewTask] = useState(false)
  const [filterAgent, setFilterAgent] = useState<string>('')
  const [filterProject, setFilterProject] = useState<string>('')
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)

  const loadTasks = useCallback(() => {
    setLoading(true)
    apiFetch<PlaygroundTask[]>('/api/playground/tasks')
      .then(setTasks)
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  const loadProjects = useCallback(() => {
    apiFetch<PlaygroundProject[]>('/api/playground/projects')
      .then(setProjects)
      .catch(console.error)
  }, [])

  useEffect(() => {
    loadTasks()
    loadProjects()
  }, [loadTasks, loadProjects])

  const handleCreate = useCallback((taskData: Omit<PlaygroundTask, 'id' | 'createdAt' | 'updatedAt'>) => {
    apiFetch<PlaygroundTask>('/api/playground/tasks', {
      method: 'POST',
      body: JSON.stringify(taskData),
    })
      .then(() => loadTasks())
      .catch(console.error)
  }, [loadTasks])

  const handleUpdate = useCallback((id: string, updates: Partial<PlaygroundTask>) => {
    apiFetch<PlaygroundTask>(`/api/playground/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    })
      .then(() => loadTasks())
      .catch(console.error)
  }, [loadTasks])

  const handleDelete = useCallback((id: string) => {
    if (!confirm('Delete this task?')) return
    apiFetch(`/api/playground/tasks/${id}`, { method: 'DELETE' })
      .then(() => loadTasks())
      .catch(console.error)
  }, [loadTasks])

  const filteredTasks = tasks.filter(t => {
    if (filterAgent && t.agentId !== filterAgent) return false
    if (filterProject && t.projectId !== filterProject) return false
    return true
  })

  const tasksByStatus = {
    todo: filteredTasks.filter(t => t.status === 'todo'),
    in_progress: filteredTasks.filter(t => t.status === 'in_progress'),
    review: filteredTasks.filter(t => t.status === 'review'),
    done: filteredTasks.filter(t => t.status === 'done'),
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-2">
        <div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span className="text-sm text-slate-500">Loading tasks...</span>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <label className="text-sm text-slate-400">Project:</label>
            <select
              value={filterProject}
              onChange={e => setFilterProject(e.target.value)}
              className="px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
            >
              <option value="">All Projects</option>
              {projects.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-sm text-slate-400">Agent:</label>
            <select
              value={filterAgent}
              onChange={e => setFilterAgent(e.target.value)}
              className="px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
            >
              <option value="">All</option>
              <option value="sage">Sage</option>
              <option value="bolt">Bolt</option>
              <option value="wren">Wren</option>
            </select>
          </div>
        </div>
        <button
          onClick={() => setShowNewTask(true)}
          className="flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary/90 text-white rounded-lg text-sm font-medium transition-all"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          New Task
        </button>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-4">
        <KanbanColumn status="todo" tasks={tasksByStatus.todo} onUpdate={handleUpdate} onDelete={handleDelete} onOpenDetail={setSelectedTaskId} />
        <KanbanColumn status="in_progress" tasks={tasksByStatus.in_progress} onUpdate={handleUpdate} onDelete={handleDelete} onOpenDetail={setSelectedTaskId} />
        <KanbanColumn status="review" tasks={tasksByStatus.review} onUpdate={handleUpdate} onDelete={handleDelete} onOpenDetail={setSelectedTaskId} />
        <KanbanColumn status="done" tasks={tasksByStatus.done} onUpdate={handleUpdate} onDelete={handleDelete} onOpenDetail={setSelectedTaskId} />
      </div>

      {showNewTask && (
        <NewTaskModal
          onClose={() => setShowNewTask(false)}
          onCreate={handleCreate}
        />
      )}

      {selectedTaskId && (
        <TaskDetailPanel
          taskId={selectedTaskId}
          onClose={() => setSelectedTaskId(null)}
          onUpdate={loadTasks}
        />
      )}
    </div>
  )
}

// ============================================
// Component: Projects Tab
// ============================================

function ProjectsTab() {
  const [projects, setProjects] = useState<PlaygroundProject[]>([])
  const [loading, setLoading] = useState(true)
  const [showNewProject, setShowNewProject] = useState(false)
  const [filterStatus, setFilterStatus] = useState<string>('')
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)

  const loadProjects = useCallback(() => {
    setLoading(true)
    apiFetch<PlaygroundProject[]>('/api/playground/projects')
      .then(setProjects)
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    loadProjects()
  }, [loadProjects])

  const handleCreate = useCallback((projectData: Omit<PlaygroundProject, 'id' | 'createdAt' | 'updatedAt' | 'tasks' | 'docs'>) => {
    apiFetch<PlaygroundProject>('/api/playground/projects', {
      method: 'POST',
      body: JSON.stringify(projectData),
    })
      .then(() => loadProjects())
      .catch(console.error)
  }, [loadProjects])

  const handleUpdate = useCallback((id: string, updates: Partial<PlaygroundProject>) => {
    apiFetch<PlaygroundProject>(`/api/playground/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    })
      .then(() => loadProjects())
      .catch(console.error)
  }, [loadProjects])

  const handleDelete = useCallback((id: string) => {
    if (!confirm('Delete this project?')) return
    apiFetch(`/api/playground/projects/${id}`, { method: 'DELETE' })
      .then(() => loadProjects())
      .catch(console.error)
  }, [loadProjects])

  const filteredProjects = filterStatus
    ? projects.filter(p => p.status === filterStatus)
    : projects

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-2">
        <div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span className="text-sm text-slate-500">Loading projects...</span>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <label className="text-sm text-slate-400">Filter by status:</label>
          <select
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value)}
            className="px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
          >
            <option value="">All</option>
            {Object.entries(projectStatusLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
        <button
          onClick={() => setShowNewProject(true)}
          className="flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary/90 text-white rounded-lg text-sm font-medium transition-all"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          New Project
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredProjects.map(project => (
          <ProjectCard
            key={project.id}
            project={project}
            onUpdate={handleUpdate}
            onDelete={handleDelete}
            onOpenDetail={setSelectedProjectId}
          />
        ))}
        {filteredProjects.length === 0 && (
          <div className="col-span-full text-center py-12 text-slate-500 text-sm">
            No projects found
          </div>
        )}
      </div>

      {showNewProject && (
        <NewProjectModal
          onClose={() => setShowNewProject(false)}
          onCreate={handleCreate}
        />
      )}

      {selectedProjectId && (
        <ProjectDetailPanel
          projectId={selectedProjectId}
          onClose={() => setSelectedProjectId(null)}
          onUpdate={loadProjects}
        />
      )}
    </div>
  )
}

// ============================================
// Component: Docs Tab
// ============================================

function DocsTab() {
  const [projects, setProjects] = useState<PlaygroundProject[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedDoc, setSelectedDoc] = useState<PlaygroundDoc | null>(null)
  const [editingDoc, setEditingDoc] = useState(false)
  const [showNewDoc, setShowNewDoc] = useState<string | null>(null) // projectId
  const [docFormData, setDocFormData] = useState<Partial<PlaygroundDoc>>({})

  useEffect(() => {
    loadData()
  }, [])

  const loadData = () => {
    setLoading(true)
    apiFetch<PlaygroundProject[]>('/api/playground/projects')
      .then(async (projectsData) => {
        // Load docs for each project
        const projectsWithDocs = await Promise.all(
          projectsData.map(async (project) => {
            try {
              const docs = await apiFetch<PlaygroundDoc[]>(`/api/playground/projects/${project.id}/docs`)
              return { ...project, docs }
            } catch {
              return { ...project, docs: [] }
            }
          })
        )
        setProjects(projectsWithDocs)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }

  const handleCreateDoc = (projectId: string, docData: Omit<PlaygroundDoc, 'id' | 'projectId' | 'createdAt' | 'updatedAt'>) => {
    apiFetch(`/api/playground/projects/${projectId}/docs`, {
      method: 'POST',
      body: JSON.stringify(docData),
    })
      .then(() => {
        loadData()
        setShowNewDoc(null)
      })
      .catch(console.error)
  }

  const handleUpdateDoc = (docId: string, updates: Partial<PlaygroundDoc>) => {
    apiFetch(`/api/playground/docs/${docId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    })
      .then(() => {
        loadData()
        setEditingDoc(false)
        if (selectedDoc) {
          return apiFetch<PlaygroundDoc>(`/api/playground/docs/${docId}`)
        }
      })
      .then((doc) => {
        if (doc) setSelectedDoc(doc)
      })
      .catch(console.error)
  }

  const handleDeleteDoc = (docId: string) => {
    if (!confirm('Delete this document?')) return
    apiFetch(`/api/playground/docs/${docId}`, { method: 'DELETE' })
      .then(() => {
        loadData()
        if (selectedDoc?.id === docId) {
          setSelectedDoc(null)
        }
      })
      .catch(console.error)
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-2">
        <div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span className="text-sm text-slate-500">Loading docs...</span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {projects.map(project => {
        const docs = project.docs || []
        return (
          <div key={project.id} className="bg-[#141414] border border-white/[0.08] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center gap-3">
              <span className="material-symbols-outlined text-primary text-[20px]">folder</span>
              <h3 className="text-sm font-semibold text-white flex-1">{project.name}</h3>
              <span className={cn('px-2 py-0.5 rounded text-xs font-medium border', projectStatusColors[project.status])}>
                {projectStatusLabels[project.status]}
              </span>
              <button
                onClick={() => setShowNewDoc(project.id)}
                className="flex items-center gap-1 px-2 py-1 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded text-xs transition-all border border-white/[0.08]"
              >
                <span className="material-symbols-outlined text-[14px]">add</span>
                New Doc
              </button>
            </div>
            <div className="p-4">
              {docs.length === 0 ? (
                <div className="text-center py-6 text-slate-500 text-sm">
                  No documentation yet
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {docs.map(doc => (
                    <div
                      key={doc.id}
                      onClick={() => {
                        setSelectedDoc(doc)
                        setDocFormData(doc)
                      }}
                      className="bg-white/[0.03] border border-white/[0.08] rounded-lg p-3 hover:bg-white/[0.05] hover:border-white/[0.15] transition-all cursor-pointer group"
                    >
                      <div className="flex items-start gap-2 mb-2">
                        <span className="material-symbols-outlined text-[18px] text-slate-400 mt-0.5">
                          {docTypeIcons[doc.docType]}
                        </span>
                        <div className="flex-1 min-w-0">
                          <h4 className="text-sm font-semibold text-white truncate">{doc.title}</h4>
                          <span className="text-xs text-slate-500">{docTypeLabels[doc.docType]}</span>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            handleDeleteDoc(doc.id)
                          }}
                          className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-500 hover:text-red-400"
                        >
                          <span className="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      </div>
                      {doc.content && (
                        <p className="text-xs text-slate-400 line-clamp-2">{doc.content.substring(0, 100)}</p>
                      )}
                      <span className="text-[10px] text-slate-600 mt-2 block">
                        {new Date(doc.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )
      })}

      {projects.length === 0 && (
        <div className="text-center py-12 text-slate-500 text-sm">
          No projects found. Create a project first to add documentation.
        </div>
      )}

      {/* Doc Detail Modal */}
      {selectedDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setSelectedDoc(null)} />
          <div className="relative bg-[#1a1a1a] border border-white/[0.1] rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <span className="material-symbols-outlined text-primary text-[24px]">
                  {docTypeIcons[selectedDoc.docType]}
                </span>
                {editingDoc ? (
                  <input
                    type="text"
                    value={docFormData.title || ''}
                    onChange={e => setDocFormData({ ...docFormData, title: e.target.value })}
                    className="flex-1 px-2 py-1 bg-white/5 border border-white/10 rounded text-white text-lg font-bold focus:outline-none focus:border-primary"
                  />
                ) : (
                  <h2 className="text-lg font-bold text-white truncate">{selectedDoc.title}</h2>
                )}
              </div>
              <div className="flex items-center gap-2">
                {editingDoc ? (
                  <>
                    <button
                      onClick={() => {
                        setEditingDoc(false)
                        setDocFormData(selectedDoc)
                      }}
                      className="px-3 py-1.5 text-sm bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg transition-all"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => handleUpdateDoc(selectedDoc.id, docFormData)}
                      className="px-3 py-1.5 text-sm bg-primary hover:bg-primary/90 text-white rounded-lg transition-all"
                    >
                      Save
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => setEditingDoc(true)}
                    className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
                  >
                    <span className="material-symbols-outlined">edit</span>
                  </button>
                )}
                <button
                  onClick={() => setSelectedDoc(null)}
                  className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div>
                <label className="block text-sm font-medium text-slate-400 mb-2">Type</label>
                {editingDoc ? (
                  <select
                    value={docFormData.docType || ''}
                    onChange={e => setDocFormData({ ...docFormData, docType: e.target.value as any })}
                    className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
                  >
                    {Object.entries(docTypeLabels).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                ) : (
                  <span className="inline-flex items-center gap-2 px-3 py-1.5 bg-white/5 rounded-lg text-sm text-slate-300">
                    <span className="material-symbols-outlined text-[16px]">{docTypeIcons[selectedDoc.docType]}</span>
                    {docTypeLabels[selectedDoc.docType]}
                  </span>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-400 mb-2">Content</label>
                {editingDoc ? (
                  <textarea
                    value={docFormData.content || ''}
                    onChange={e => setDocFormData({ ...docFormData, content: e.target.value })}
                    className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary min-h-[300px] font-mono"
                    placeholder="Write your documentation in markdown..."
                  />
                ) : selectedDoc.content ? (
                  <div className={cn('text-sm text-slate-300 leading-relaxed', markdownClasses)}>
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{selectedDoc.content}</ReactMarkdown>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500 italic">No content</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/[0.08]">
                <div>
                  <span className="block text-xs text-slate-500 mb-1">Created</span>
                  <span className="text-sm text-slate-300">{new Date(selectedDoc.createdAt).toLocaleDateString()}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500 mb-1">Updated</span>
                  <span className="text-sm text-slate-300">{new Date(selectedDoc.updatedAt).toLocaleDateString()}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Doc Modal */}
      {showNewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setShowNewDoc(null)} />
          <div className="relative bg-[#1a1a1a] border border-white/[0.1] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
              <h2 className="text-lg font-bold text-white">New Document</h2>
              <button onClick={() => setShowNewDoc(null)} className="p-2 rounded-lg hover:bg-white/10 text-slate-400">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                handleCreateDoc(showNewDoc, docFormData as Omit<PlaygroundDoc, 'id' | 'projectId' | 'createdAt' | 'updatedAt'>)
              }}
              className="p-6 space-y-4"
            >
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">Title</label>
                <input
                  type="text"
                  value={docFormData.title || ''}
                  onChange={e => setDocFormData({ ...docFormData, title: e.target.value })}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">Type</label>
                <select
                  value={docFormData.docType || 'other'}
                  onChange={e => setDocFormData({ ...docFormData, docType: e.target.value as any })}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary"
                >
                  {Object.entries(docTypeLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">Content (Markdown)</label>
                <textarea
                  value={docFormData.content || ''}
                  onChange={e => setDocFormData({ ...docFormData, content: e.target.value })}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-primary min-h-[200px] font-mono"
                  placeholder="# Document Title

Write your content here..."
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewDoc(null)}
                  className="flex-1 px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-sm font-medium transition-all border border-white/[0.08]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-primary hover:bg-primary/90 text-white rounded-lg text-sm font-medium transition-all"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

// ============================================
// Component: Agents Tab
// ============================================

function AgentsTab() {
  const [agents, setAgents] = useState<AgentStatus[]>([])
  const [activities, setActivities] = useState<ActivityEntry[]>([])
  const [relayMessages, setRelayMessages] = useState<RelayMessage[]>([])
  const [sites, setSites] = useState<SiteHealth[]>([])
  const [agentsLoading, setAgentsLoading] = useState(true)
  const [activitiesLoading, setActivitiesLoading] = useState(true)
  const [relayLoading, setRelayLoading] = useState(true)
  const [sitesLoading, setSitesLoading] = useState(true)
  const [selectedAgent, setSelectedAgent] = useState<AgentStatus | null>(null)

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
    <div className="space-y-5">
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

// ============================================
// Main Page with Tabs
// ============================================

export default function PlaygroundDashboard() {
  const [activeTab, setActiveTab] = useState<TabType>('agents')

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
      </header>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-white/[0.08]">
        <button
          onClick={() => setActiveTab('agents')}
          className={cn(
            'px-4 py-2 text-sm font-medium transition-all border-b-2',
            activeTab === 'agents'
              ? 'border-primary text-primary'
              : 'border-transparent text-slate-400 hover:text-white'
          )}
        >
          Agents
        </button>
        <button
          onClick={() => setActiveTab('tasks')}
          className={cn(
            'px-4 py-2 text-sm font-medium transition-all border-b-2',
            activeTab === 'tasks'
              ? 'border-primary text-primary'
              : 'border-transparent text-slate-400 hover:text-white'
          )}
        >
          Tasks
        </button>
        <button
          onClick={() => setActiveTab('projects')}
          className={cn(
            'px-4 py-2 text-sm font-medium transition-all border-b-2',
            activeTab === 'projects'
              ? 'border-primary text-primary'
              : 'border-transparent text-slate-400 hover:text-white'
          )}
        >
          Projects
        </button>
        <button
          onClick={() => setActiveTab('docs')}
          className={cn(
            'px-4 py-2 text-sm font-medium transition-all border-b-2',
            activeTab === 'docs'
              ? 'border-primary text-primary'
              : 'border-transparent text-slate-400 hover:text-white'
          )}
        >
          Docs
        </button>
      </div>

      {/* Tab Content */}
      <div className="min-h-[400px]">
        {activeTab === 'agents' && <AgentsTab />}
        {activeTab === 'tasks' && <TasksTab />}
        {activeTab === 'projects' && <ProjectsTab />}
        {activeTab === 'docs' && <DocsTab />}
      </div>
    </div>
  )
}
