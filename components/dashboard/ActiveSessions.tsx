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

interface ActiveSessionsProps {
  sessions: SessionData[]
}

function formatDuration(start: string): string {
  const ms = Date.now() - new Date(start).getTime()
  const mins = Math.floor(ms / 60000)
  if (mins < 1) return 'just started'
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  const remainMins = mins % 60
  return `${hours}h ${remainMins}m`
}

function getAgentIcon(action: string): string {
  if (action.toLowerCase().includes('codex')) return '🧠'
  return '🤖'
}

function getAgentLabel(action: string): string {
  if (action.toLowerCase().includes('codex')) return 'Codex'
  return 'Claude Code'
}

export function ActiveSessions({ sessions }: ActiveSessionsProps) {
  if (sessions.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-bold text-white uppercase tracking-wider px-1">
          Active Sessions
        </h3>
        <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-6 text-center">
          <span className="material-symbols-outlined text-slate-600 text-3xl mb-2 block">
            terminal
          </span>
          <p className="text-xs text-slate-500">No active agent sessions</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-bold text-white uppercase tracking-wider px-1">
        Active Sessions
      </h3>
      <div className="flex flex-col gap-2">
        {sessions.map((session) => (
          <div
            key={session.id}
            className={cn(
              'flex items-center gap-3 p-3 rounded-xl',
              'bg-white/[0.03] border border-white/[0.06]',
              'animate-pulse-subtle'
            )}
          >
            {/* Agent icon */}
            <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-emerald-500/10 text-lg">
              {getAgentIcon(session.action)}
            </div>

            {/* Info */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-emerald-400">
                  {getAgentLabel(session.action)}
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

            {/* Duration */}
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
