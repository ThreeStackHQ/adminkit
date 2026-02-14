'use client'

import { cn } from '@/lib/utils'

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`
}

function formatUptime(since: string): string {
  const start = new Date(since)
  const diff = Date.now() - start.getTime()
  const days = Math.floor(diff / 86_400_000)
  const hours = Math.floor((diff % 86_400_000) / 3_600_000)
  if (days > 0) return `${days}d ${hours}h`
  const mins = Math.floor((diff % 3_600_000) / 60_000)
  return `${hours}h ${mins}m`
}

interface SystemMetrics {
  cpu: number
  memory: { total: number; used: number; available: number }
  disk: { total: number; used: number; percent: number }
  uptime: string
  loadAvg: number[]
}

export function SystemCards({ metrics }: { metrics: SystemMetrics }) {
  const memPercent = metrics.memory.total > 0
    ? Math.round((metrics.memory.used / metrics.memory.total) * 100)
    : 0

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <MetricCard
        icon="speed"
        label="CPU"
        value={`${metrics.cpu.toFixed(1)}%`}
        bar={metrics.cpu}
        color={metrics.cpu > 80 ? 'red' : metrics.cpu > 50 ? 'amber' : 'emerald'}
        sub={`Load: ${metrics.loadAvg.map((l) => l.toFixed(2)).join(', ')}`}
      />
      <MetricCard
        icon="memory"
        label="Memory"
        value={`${memPercent}%`}
        bar={memPercent}
        color={memPercent > 85 ? 'red' : memPercent > 60 ? 'amber' : 'emerald'}
        sub={`${formatBytes(metrics.memory.used)} / ${formatBytes(metrics.memory.total)}`}
      />
      <MetricCard
        icon="hard_drive"
        label="Disk"
        value={`${metrics.disk.percent}%`}
        bar={metrics.disk.percent}
        color={metrics.disk.percent > 90 ? 'red' : metrics.disk.percent > 70 ? 'amber' : 'emerald'}
        sub={`${formatBytes(metrics.disk.used)} / ${formatBytes(metrics.disk.total)}`}
      />
      <MetricCard
        icon="timer"
        label="Uptime"
        value={formatUptime(metrics.uptime)}
        sub={`Since ${new Date(metrics.uptime).toLocaleDateString()}`}
      />
    </div>
  )
}

function MetricCard({
  icon,
  label,
  value,
  bar,
  color,
  sub,
}: {
  icon: string
  label: string
  value: string
  bar?: number
  color?: 'emerald' | 'amber' | 'red'
  sub?: string
}) {
  const barColor = color === 'red'
    ? 'bg-red-500'
    : color === 'amber'
      ? 'bg-amber-500'
      : 'bg-emerald-500'

  return (
    <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl p-4">
      <div className="flex items-center gap-2 mb-2">
        <span className="material-symbols-outlined text-primary text-lg">{icon}</span>
        <span className="text-xs text-slate-400 font-medium">{label}</span>
      </div>
      <div className="text-2xl font-bold text-white mb-1">{value}</div>
      {bar !== undefined && (
        <div className="h-1.5 bg-white/5 rounded-full overflow-hidden mb-1">
          <div
            className={cn('h-full rounded-full transition-all', barColor)}
            style={{ width: `${Math.min(bar, 100)}%` }}
          />
        </div>
      )}
      {sub && <div className="text-[11px] text-slate-500">{sub}</div>}
    </div>
  )
}
