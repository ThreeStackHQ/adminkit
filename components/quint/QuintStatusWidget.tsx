'use client'

import { useQuintStatus, type QuintState } from '@/lib/useQuintStatus'
import { QuintAvatar } from './QuintAvatar'
import { useEffect, useState } from 'react'

const statusEmojis: Record<QuintState['status'], string> = {
  idle: '🟢',
  thinking: '🧠',
  chatting: '💬',
  reviewing: '🔍',
  coding: '💻',
  assigning: '📋',
  sleeping: '😴',
}

const statusLabels: Record<QuintState['status'], string> = {
  idle: 'Online — beschikbaar',
  thinking: 'Denkt na...',
  chatting: 'In gesprek',
  reviewing: 'Code review',
  coding: 'Aan het coderen',
  assigning: 'Taak toewijzen',
  sleeping: 'Slaapt',
}

const platformLabels: Record<string, string> = {
  discord: 'Discord',
  telegram: 'Telegram',
  opshub: 'OpsHub',
  vscode: 'VS Code',
}

function timeAgo(isoString: string): string {
  const diff = Date.now() - new Date(isoString).getTime()
  const seconds = Math.floor(diff / 1000)
  if (seconds < 60) return 'zojuist'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m geleden`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}u geleden`
  return `${Math.floor(hours / 24)}d geleden`
}

interface QuintStatusWidgetProps {
  size?: 'sm' | 'md' | 'lg'
  compact?: boolean
}

export function QuintStatusWidget({ size = 'md', compact = false }: QuintStatusWidgetProps) {
  const { state, connected } = useQuintStatus()
  const [elapsed, setElapsed] = useState('')

  // Update elapsed time every 10s
  useEffect(() => {
    const update = () => setElapsed(timeAgo(state.startedAt))
    update()
    const interval = setInterval(update, 10_000)
    return () => clearInterval(interval)
  }, [state.startedAt])

  if (compact) {
    // Sidebar variant: avatar + one-line status
    return (
      <div className="flex items-center gap-3 px-2 py-2">
        <QuintAvatar state={state} size="sm" />
        <div className="flex flex-col min-w-0">
          <p className="text-xs font-semibold text-white truncate">Quint</p>
          <p className="text-[10px] text-slate-400 truncate">
            {statusEmojis[state.status]} {state.activity || statusLabels[state.status]}
          </p>
        </div>
      </div>
    )
  }

  // Full widget
  return (
    <div className="bg-white/[0.03] border border-white/[0.06] backdrop-blur-xl rounded-2xl p-5 flex flex-col items-center gap-4 transition-all duration-500"
      style={{
        boxShadow: state.status !== 'idle' && state.status !== 'sleeping'
          ? `0 0 30px -10px rgba(${glowRgb(state.status)}, 0.15)`
          : undefined,
      }}
    >
      <QuintAvatar state={state} size={size} />

      <div className="flex flex-col items-center gap-1 text-center">
        <div className="flex items-center gap-2">
          <span className="text-white text-sm font-semibold">Quint</span>
          {!connected && (
            <span className="text-[10px] text-red-400/70 bg-red-400/10 px-1.5 rounded">
              offline
            </span>
          )}
        </div>

        <p className="text-white text-sm font-medium">
          {statusEmojis[state.status]}{' '}
          {state.activity || statusLabels[state.status]}
        </p>

        {state.platform && (
          <div className="flex items-center gap-1 text-slate-400">
            <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
              {platformIcon(state.platform)}
            </span>
            <span className="text-xs">
              {platformLabels[state.platform] || state.platform}
            </span>
          </div>
        )}

        <p className="text-slate-500 text-[11px]">{elapsed}</p>
      </div>
    </div>
  )
}

function glowRgb(status: QuintState['status']): string {
  const map: Record<string, string> = {
    idle: '60, 131, 246',
    thinking: '168, 85, 247',
    chatting: '34, 197, 94',
    reviewing: '245, 158, 11',
    coding: '6, 182, 212',
    assigning: '59, 130, 246',
    sleeping: '30, 58, 138',
  }
  return map[status] || '60, 131, 246'
}

function platformIcon(platform: string): string {
  const map: Record<string, string> = {
    discord: 'forum',
    telegram: 'send',
    opshub: 'dashboard',
    vscode: 'terminal',
  }
  return map[platform] || 'public'
}
