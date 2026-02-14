'use client'

import { cn } from '@/lib/utils'

interface GatewayStatus {
  name: string
  online: boolean
  pid: number | null
  memory: string | null
  uptime: string | null
}

export function GatewayCards({
  gateways,
}: {
  gateways: { quint: GatewayStatus; sonnet: GatewayStatus }
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <GatewayCard gateway={gateways.quint} label="Quint Gateway" port={41937} emoji="🔥" />
      <GatewayCard gateway={gateways.sonnet} label="Sonnet Gateway" port={41960} emoji="🎵" />
    </div>
  )
}

function GatewayCard({
  gateway,
  label,
  port,
  emoji,
}: {
  gateway: GatewayStatus
  label: string
  port: number
  emoji: string
}) {
  return (
    <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-lg">{emoji}</span>
          <h3 className="text-sm font-semibold text-white">{label}</h3>
        </div>
        <span
          className={cn(
            'text-xs px-2 py-0.5 rounded-full font-medium',
            gateway.online
              ? 'bg-emerald-500/10 text-emerald-400'
              : 'bg-red-500/10 text-red-400'
          )}
        >
          {gateway.online ? 'Online' : 'Offline'}
        </span>
      </div>
      <div className="space-y-1 text-xs text-slate-400">
        <div className="flex justify-between">
          <span>Port</span>
          <span className="text-white">{port}</span>
        </div>
        {gateway.pid && (
          <div className="flex justify-between">
            <span>PID</span>
            <span className="text-white">{gateway.pid}</span>
          </div>
        )}
        {gateway.memory && (
          <div className="flex justify-between">
            <span>Memory</span>
            <span className="text-white">{gateway.memory}</span>
          </div>
        )}
        {gateway.uptime && (
          <div className="flex justify-between">
            <span>Uptime</span>
            <span className="text-white">{gateway.uptime}</span>
          </div>
        )}
      </div>
    </div>
  )
}
