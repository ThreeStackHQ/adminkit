'use client'

import { cn } from '@/lib/utils'

interface DeployEvent {
  app: string
  status: 'started' | 'success' | 'failed'
  commit?: string
  projectName?: string
  timestamp: string
}

interface RecentDeploysProps {
  deploys: DeployEvent[]
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

const statusConfig = {
  success: { icon: 'check_circle', color: 'text-emerald-400', bg: 'bg-emerald-500/10', label: 'Success' },
  failed: { icon: 'cancel', color: 'text-red-400', bg: 'bg-red-500/10', label: 'Failed' },
  started: { icon: 'sync', color: 'text-blue-400', bg: 'bg-blue-500/10', label: 'Deploying' },
}

export function RecentDeploys({ deploys }: RecentDeploysProps) {
  if (deploys.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-bold text-white uppercase tracking-wider px-1">
          Recent Deploys
        </h3>
        <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-6 text-center">
          <span className="material-symbols-outlined text-slate-600 text-3xl mb-2 block">
            cloud_upload
          </span>
          <p className="text-xs text-slate-500">No recent deploys</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-bold text-white uppercase tracking-wider px-1">
        Recent Deploys
      </h3>
      <div className="rounded-xl overflow-hidden border border-white/[0.06] bg-white/[0.03] backdrop-blur-xl">
        {deploys.slice(0, 5).map((deploy, i) => {
          const config = statusConfig[deploy.status] || statusConfig.started
          return (
            <div
              key={`${deploy.app}-${deploy.timestamp}-${i}`}
              className={cn(
                'flex items-center gap-3 px-4 py-3',
                'hover:bg-white/[0.03] transition-colors',
                i !== Math.min(deploys.length, 5) - 1 && 'border-b border-white/[0.06]',
                'animate-card-in'
              )}
              style={{ animationDelay: `${i * 50}ms` }}
            >
              <div className={cn('flex items-center justify-center w-8 h-8 rounded-lg', config.bg)}>
                <span className={cn('material-symbols-outlined text-[16px]', config.color)}>
                  {config.icon}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-white truncate">{deploy.app}</p>
                <p className="text-[10px] text-slate-500">
                  {config.label}
                  {deploy.commit && ` • ${deploy.commit}`}
                </p>
              </div>
              <span className="text-[10px] text-slate-500 shrink-0">
                {timeAgo(deploy.timestamp)}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
