'use client'

import { cn } from '@/lib/utils'
import { formatDistanceToNow } from 'date-fns'

interface CoolifyApp {
  uuid: string
  name: string
  fqdn: string | null
  status: string
  repository: string | null
  branch: string | null
  lastDeployedAt: string | null
  description: string | null
}

const statusConfig: Record<string, { color: string; bg: string; label: string }> = {
  running: { color: 'text-emerald-400', bg: 'bg-emerald-500/10', label: 'Running' },
  exited: { color: 'text-red-400', bg: 'bg-red-500/10', label: 'Exited' },
  stopped: { color: 'text-slate-400', bg: 'bg-slate-500/10', label: 'Stopped' },
  restarting: { color: 'text-amber-400', bg: 'bg-amber-500/10', label: 'Restarting' },
  building: { color: 'text-blue-400', bg: 'bg-blue-500/10', label: 'Building' },
}

export function AppCard({
  app,
  onRestart,
  onDeploy,
  onToggleHistory,
  isHistoryOpen,
  isActioning,
}: {
  app: CoolifyApp
  onRestart: () => void
  onDeploy: () => void
  onToggleHistory: () => void
  isHistoryOpen: boolean
  isActioning: boolean
}) {
  const cfg = statusConfig[app.status] || {
    color: 'text-slate-400',
    bg: 'bg-slate-500/10',
    label: app.status || 'Unknown',
  }
  const domain = app.fqdn?.replace(/^https?:\/\//, '').replace(/\/$/, '')

  return (
    <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl overflow-hidden">
      <div className="p-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white truncate">{app.name}</h3>
            {domain && (
              <a
                href={app.fqdn!}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-primary hover:underline truncate block"
              >
                {domain}
              </a>
            )}
          </div>
          <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium shrink-0', cfg.bg, cfg.color)}>
            {cfg.label}
          </span>
        </div>

        {/* Meta */}
        <div className="flex flex-col gap-1 mb-3">
          {app.repository && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="material-symbols-outlined text-sm">code</span>
              <span className="truncate">{app.repository}</span>
            </div>
          )}
          {app.branch && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="material-symbols-outlined text-sm">fork_right</span>
              {app.branch}
            </div>
          )}
          {app.lastDeployedAt && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="material-symbols-outlined text-sm">schedule</span>
              Deployed {formatDistanceToNow(new Date(app.lastDeployedAt), { addSuffix: true })}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={onRestart}
            disabled={isActioning}
            className="flex items-center gap-1 px-2.5 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-sm">restart_alt</span>
            Restart
          </button>
          <button
            onClick={onDeploy}
            disabled={isActioning}
            className="flex items-center gap-1 px-2.5 py-1.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-sm">rocket_launch</span>
            Deploy
          </button>
          <button
            onClick={onToggleHistory}
            className={cn(
              'flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ml-auto',
              isHistoryOpen
                ? 'bg-white/10 text-white'
                : 'bg-white/5 hover:bg-white/10 text-slate-400'
            )}
          >
            <span className="material-symbols-outlined text-sm">history</span>
            History
          </button>
        </div>
      </div>
    </div>
  )
}
