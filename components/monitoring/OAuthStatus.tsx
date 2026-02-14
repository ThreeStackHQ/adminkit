'use client'

import { cn } from '@/lib/utils'

interface OAuthData {
  status: string
  expiresAt: string | null
  expiresIn: number | null
  lastSync: string | null
}

function formatMs(ms: number): string {
  if (ms <= 0) return 'Expired'
  const hours = Math.floor(ms / 3_600_000)
  const mins = Math.floor((ms % 3_600_000) / 60_000)
  if (hours > 24) return `${Math.floor(hours / 24)}d ${hours % 24}h`
  if (hours > 0) return `${hours}h ${mins}m`
  return `${mins}m`
}

export function OAuthStatus({ data }: { data: OAuthData }) {
  const isValid = data.status === 'valid'

  return (
    <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl p-4">
      <div className="flex items-center gap-2 mb-3">
        <span className="material-symbols-outlined text-primary text-lg">key</span>
        <h3 className="text-sm font-semibold text-white">OAuth Token</h3>
        <span
          className={cn(
            'text-xs px-2 py-0.5 rounded-full font-medium ml-auto',
            isValid
              ? 'bg-emerald-500/10 text-emerald-400'
              : data.status === 'unknown'
                ? 'bg-slate-500/10 text-slate-400'
                : 'bg-red-500/10 text-red-400'
          )}
        >
          {isValid ? 'Valid' : data.status === 'unknown' ? 'Unknown' : 'Expired'}
        </span>
      </div>
      <div className="space-y-1 text-xs text-slate-400">
        {data.expiresIn !== null && (
          <div className="flex justify-between">
            <span>Expires in</span>
            <span
              className={cn(
                'font-medium',
                data.expiresIn > 3_600_000 ? 'text-emerald-400' : 'text-amber-400'
              )}
            >
              {formatMs(data.expiresIn)}
            </span>
          </div>
        )}
        {data.expiresAt && (
          <div className="flex justify-between">
            <span>Expires at</span>
            <span className="text-white">
              {new Date(data.expiresAt).toLocaleString('nl-NL', {
                hour: '2-digit',
                minute: '2-digit',
                day: 'numeric',
                month: 'short',
              })}
            </span>
          </div>
        )}
        {data.lastSync && (
          <div className="flex justify-between">
            <span>Last sync</span>
            <span className="text-white">
              {new Date(data.lastSync).toLocaleString('nl-NL', {
                hour: '2-digit',
                minute: '2-digit',
                day: 'numeric',
                month: 'short',
              })}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
