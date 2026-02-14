'use client'

import { useState, useEffect, useCallback } from 'react'
import { apiFetch } from '@/lib/api'
import { SystemCards } from '@/components/monitoring/SystemCard'
import { ContainerTable } from '@/components/monitoring/ContainerTable'
import { GatewayCards } from '@/components/monitoring/GatewayCard'
import { OAuthStatus } from '@/components/monitoring/OAuthStatus'

interface SystemMetrics {
  cpu: number
  memory: { total: number; used: number; available: number }
  disk: { total: number; used: number; percent: number }
  uptime: string
  loadAvg: number[]
}

interface Container {
  name: string
  image: string
  status: string
  state: string
  ports: string
  created: string
}

interface GatewayStatus {
  name: string
  online: boolean
  pid: number | null
  memory: string | null
  uptime: string | null
}

interface OAuthData {
  status: string
  expiresAt: string | null
  expiresIn: number | null
  lastSync: string | null
}

export default function MonitoringPage() {
  const [system, setSystem] = useState<SystemMetrics | null>(null)
  const [containers, setContainers] = useState<Container[]>([])
  const [gateways, setGateways] = useState<{ quint: GatewayStatus; sonnet: GatewayStatus } | null>(null)
  const [oauth, setOauth] = useState<OAuthData | null>(null)
  const [loading, setLoading] = useState(true)
  const [errors, setErrors] = useState<string[]>([])

  const fetchAll = useCallback(async () => {
    const errs: string[] = []

    const results = await Promise.allSettled([
      apiFetch<SystemMetrics>('/api/monitoring/system'),
      apiFetch<Container[]>('/api/monitoring/containers'),
      apiFetch<{ quint: GatewayStatus; sonnet: GatewayStatus }>('/api/monitoring/gateways'),
      apiFetch<OAuthData>('/api/monitoring/oauth'),
    ])

    if (results[0].status === 'fulfilled') setSystem(results[0].value)
    else errs.push('System metrics unavailable')

    if (results[1].status === 'fulfilled') setContainers(results[1].value)
    else errs.push('Container data unavailable')

    if (results[2].status === 'fulfilled') setGateways(results[2].value)
    else errs.push('Gateway status unavailable')

    if (results[3].status === 'fulfilled') setOauth(results[3].value)
    else errs.push('OAuth status unavailable')

    setErrors(errs)
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchAll()
    const interval = setInterval(fetchAll, 30_000)
    return () => clearInterval(interval)
  }, [fetchAll])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 max-w-[1400px] mx-auto">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-3">
            <span className="material-symbols-outlined text-primary">monitoring</span>
            Infrastructure Monitor
          </h1>
          <p className="text-sm text-slate-400">VPS metrics, containers, gateways, and OAuth status</p>
        </div>
        <button
          onClick={fetchAll}
          className="flex items-center gap-2 h-8 px-3 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-xs font-medium transition-all border border-white/[0.08]"
        >
          <span className="material-symbols-outlined text-[16px]">refresh</span>
          Refresh
        </button>
      </header>

      {/* Errors */}
      {errors.length > 0 && (
        <div className="p-3 bg-amber-500/5 border border-amber-500/10 rounded-xl text-xs text-amber-400 space-y-1">
          {errors.map((e) => (
            <div key={e}>{e}</div>
          ))}
        </div>
      )}

      {/* System Metrics */}
      {system && <SystemCards metrics={system} />}

      {/* Gateways + OAuth */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          {gateways && <GatewayCards gateways={gateways} />}
        </div>
        <div>{oauth && <OAuthStatus data={oauth} />}</div>
      </div>

      {/* Containers */}
      {containers.length > 0 && <ContainerTable containers={containers} />}
    </div>
  )
}
