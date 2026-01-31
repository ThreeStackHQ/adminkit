'use client'

import { cn } from '@/lib/utils'

interface SessionData {
  id: string
  action: string
  message: string | null
  targetUserName: string
  sourcePlatform: string | null
  createdAt: string
}

interface TeamMemberStatus {
  id: string
  userName: string
  status: string
  statusMessage: string | null
  currentTaskTitle: string | null
  currentProjectName: string | null
  lastHeartbeat: string
  updatedAt: string
}

interface ActiveSessionsProps {
  sessions: SessionData[]
  teamStatus?: TeamMemberStatus[]
}

function formatDuration(start: string): string {
  const ms = Date.now() - new Date(start).getTime()
  const mins = Math.floor(ms / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  const remainMins = mins % 60
  return `${hours}h ${remainMins}m`
}

function getStatusIcon(status: string): string {
  switch (status) {
    case 'coding': return '🤖'
    case 'reviewing': return '👀'
    case 'meeting': return '📞'
    case 'online': return '🟢'
    case 'offline': return '⚫'
    default: return '⚪'
  }
}

function getStatusColor(status: string): string {
  switch (status) {
    case 'coding': return 'text-emerald-400'
    case 'reviewing': return 'text-purple-400'
    case 'meeting': return 'text-amber-400'
    case 'online': return 'text-blue-400'
    case 'offline': return 'text-slate-500'
    default: return 'text-slate-400'
  }
}

function isRecent(timestamp: string, minutes: number = 10): boolean {
  return Date.now() - new Date(timestamp).getTime() < minutes * 60 * 1000
}

export function ActiveSessions({ sessions, teamStatus = [] }: ActiveSessionsProps) {
  // Filter team members who are actively coding or recently active
  const activeMembers = teamStatus.filter(
    (m) => m.status === 'coding' || (m.status !== 'offline' && isRecent(m.lastHeartbeat, 30))
  )

  const hasContent = sessions.length > 0 || activeMembers.length > 0

  if (!hasContent) {
    return (
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-bold text-white uppercase tracking-wider px-1">
          Team &amp; Sessions
        </h3>
        <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-6 text-center">
          <span className="material-symbols-outlined text-slate-600 text-3xl mb-2 block">
            terminal
          </span>
          <p className="text-xs text-slate-500">No active sessions or team members</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-bold text-white uppercase tracking-wider px-1">
        Team &amp; Sessions
      </h3>
      <div className="flex flex-col gap-2">
        {/* Team members from QuintCoder heartbeats */}
        {activeMembers.map((member) => (
          <div
            key={member.id}
            className={cn(
              'flex items-center gap-3 p-3 rounded-xl',
              'bg-white/[0.03] border border-white/[0.06]',
              member.status === 'coding' && 'animate-pulse-subtle'
            )}
          >
            <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-emerald-500/10 text-lg">
              {getStatusIcon(member.status)}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className={cn('text-xs font-semibold', getStatusColor(member.status))}>
                  {member.status.charAt(0).toUpperCase() + member.status.slice(1)}
                </span>
                <span className="text-[10px] text-slate-500">•</span>
                <span className="text-[10px] text-slate-400">
                  {member.userName}
                </span>
              </div>
              <p className="text-xs text-slate-300 truncate mt-0.5">
                {member.statusMessage ||
                  (member.currentTaskTitle
                    ? `${member.currentProjectName || ''}: ${member.currentTaskTitle}`
                    : member.currentProjectName || 'Active')}
              </p>
            </div>

            <div className="text-right shrink-0">
              <span className="text-xs text-slate-400 font-mono">
                {formatDuration(member.updatedAt)}
              </span>
              <div className="flex justify-end mt-1">
                <span className={cn(
                  'w-1.5 h-1.5 rounded-full',
                  member.status === 'coding' ? 'bg-emerald-400 animate-pulse-live' : 'bg-slate-500'
                )} />
              </div>
            </div>
          </div>
        ))}

        {/* Task assignments (legacy) */}
        {sessions.map((session) => (
          <div
            key={session.id}
            className={cn(
              'flex items-center gap-3 p-3 rounded-xl',
              'bg-white/[0.03] border border-white/[0.06]',
              'animate-pulse-subtle'
            )}
          >
            <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-emerald-500/10 text-lg">
              🤖
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-emerald-400">
                  Claude Code
                </span>
                <span className="text-[10px] text-slate-500">•</span>
                <span className="text-[10px] text-slate-400">
                  {session.targetUserName}
                </span>
              </div>
              <p className="text-xs text-slate-300 truncate mt-0.5">
                {session.message || session.action}
              </p>
            </div>

            <div className="text-right shrink-0">
              <span className="text-xs text-slate-400 font-mono">
                {formatDuration(session.createdAt)}
              </span>
              <div className="flex justify-end mt-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse-live" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
