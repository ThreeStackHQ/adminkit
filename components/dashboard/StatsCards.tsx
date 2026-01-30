'use client'

import { cn } from '@/lib/utils'

interface StatsData {
  activeProjects: number
  openTasks: number
  criticalTasks: number
  activeSessions: number
  pendingReports: number
}

interface StatsCardsProps {
  stats: StatsData | null
}

const cards = [
  {
    key: 'activeProjects' as const,
    title: 'Active Projects',
    icon: 'folder',
    color: '#3c83f6',
    bgColor: 'bg-blue-500/10',
    textColor: 'text-blue-400',
  },
  {
    key: 'openTasks' as const,
    title: 'Open Tasks',
    icon: 'task_alt',
    color: '#a855f7',
    bgColor: 'bg-purple-500/10',
    textColor: 'text-purple-400',
  },
  {
    key: 'criticalTasks' as const,
    title: 'Critical Tasks',
    icon: 'warning',
    color: '#ef4444',
    bgColor: 'bg-red-500/10',
    textColor: 'text-red-400',
    alertWhenPositive: true,
  },
  {
    key: 'activeSessions' as const,
    title: 'Active Sessions',
    icon: 'terminal',
    color: '#22c55e',
    bgColor: 'bg-emerald-500/10',
    textColor: 'text-emerald-400',
  },
  {
    key: 'pendingReports' as const,
    title: 'Pending Reports',
    icon: 'bug_report',
    color: '#f59e0b',
    bgColor: 'bg-amber-500/10',
    textColor: 'text-amber-400',
  },
]

export function StatsCards({ stats }: StatsCardsProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {cards.map((card) => {
        const value = stats?.[card.key] ?? 0
        const isAlert = card.alertWhenPositive && value > 0

        return (
          <div
            key={card.key}
            className={cn(
              'relative overflow-hidden flex flex-col gap-2 p-4 rounded-xl',
              'bg-white/[0.03] backdrop-blur-xl border border-white/[0.06]',
              'hover:bg-white/[0.05] transition-all duration-300',
              isAlert && 'border-red-500/30 bg-red-500/[0.05]'
            )}
          >
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {card.title}
              </p>
              <div className={cn('flex items-center justify-center w-8 h-8 rounded-lg', card.bgColor)}>
                <span className={cn('material-symbols-outlined text-[18px]', card.textColor)}>
                  {card.icon}
                </span>
              </div>
            </div>
            <div className="flex items-end gap-1.5">
              <span
                className={cn(
                  'text-2xl font-bold tracking-tight transition-all duration-500',
                  isAlert ? 'text-red-400' : 'text-white'
                )}
              >
                {stats ? value : '—'}
              </span>
              {isAlert && (
                <span className="text-xs text-red-400 font-medium mb-1 animate-fade-in">
                  ⚠ needs attention
                </span>
              )}
            </div>
            {/* Accent bar */}
            <div
              className="absolute bottom-0 left-0 right-0 h-[2px] opacity-40"
              style={{ background: `linear-gradient(90deg, ${card.color}, transparent)` }}
            />
          </div>
        )
      })}
    </div>
  )
}
