'use client'

import { cn } from '@/lib/utils'
import { formatDistanceToNow } from 'date-fns'

interface Deployment {
  id: string
  deploymentUuid: string
  status: string
  commitSha: string | null
  commitMessage: string | null
  createdAt: string
  updatedAt: string | null
}

const deployStatusConfig: Record<string, { color: string; bg: string }> = {
  finished: { color: 'text-emerald-400', bg: 'bg-emerald-500' },
  running: { color: 'text-emerald-400', bg: 'bg-emerald-500' },
  failed: { color: 'text-red-400', bg: 'bg-red-500' },
  error: { color: 'text-red-400', bg: 'bg-red-500' },
  cancelled: { color: 'text-slate-400', bg: 'bg-slate-500' },
  queued: { color: 'text-amber-400', bg: 'bg-amber-500' },
  in_progress: { color: 'text-blue-400', bg: 'bg-blue-500' },
}

export function DeployHistory({
  deployments,
  loading,
}: {
  deployments: Deployment[]
  loading: boolean
}) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-6">
        <div className="size-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (deployments.length === 0) {
    return <div className="py-4 text-center text-xs text-slate-500">No deployment history</div>
  }

  return (
    <div className="divide-y divide-white/[0.04]">
      {deployments.map((d) => {
        const cfg = deployStatusConfig[d.status] || {
          color: 'text-slate-400',
          bg: 'bg-slate-500',
        }
        return (
          <div key={d.id} className="flex items-center gap-3 px-4 py-2.5">
            <div className={cn('size-2 rounded-full shrink-0', cfg.bg)} />
            <div className="flex-1 min-w-0">
              <div className="text-xs text-white">
                <span className={cn('font-medium', cfg.color)}>{d.status}</span>
                {d.commitSha && (
                  <span className="text-slate-500 ml-2 font-mono">{d.commitSha}</span>
                )}
              </div>
              {d.commitMessage && (
                <div className="text-[11px] text-slate-500 truncate">{d.commitMessage}</div>
              )}
            </div>
            <span className="text-[11px] text-slate-600 shrink-0">
              {formatDistanceToNow(new Date(d.createdAt), { addSuffix: true })}
            </span>
          </div>
        )
      })}
    </div>
  )
}
