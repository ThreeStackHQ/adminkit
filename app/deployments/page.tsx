'use client'

import { useState, useEffect, useCallback } from 'react'
import { apiFetch } from '@/lib/api'
import { AppCard } from '@/components/deployments/AppCard'
import { DeployHistory } from '@/components/deployments/DeployHistory'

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

interface Deployment {
  id: string
  deploymentUuid: string
  status: string
  commitSha: string | null
  commitMessage: string | null
  createdAt: string
  updatedAt: string | null
}

export default function DeploymentsPage() {
  const [apps, setApps] = useState<CoolifyApp[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [historyApp, setHistoryApp] = useState<string | null>(null)
  const [history, setHistory] = useState<Deployment[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [actioning, setActioning] = useState<string | null>(null)

  const fetchApps = useCallback(async () => {
    try {
      const data = await apiFetch<CoolifyApp[]>('/api/deployments/apps')
      setApps(data)
      setError(null)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchApps()
    const interval = setInterval(fetchApps, 30_000)
    return () => clearInterval(interval)
  }, [fetchApps])

  const toggleHistory = async (uuid: string) => {
    if (historyApp === uuid) {
      setHistoryApp(null)
      setHistory([])
      return
    }
    setHistoryApp(uuid)
    setHistoryLoading(true)
    try {
      const data = await apiFetch<Deployment[]>(`/api/deployments/apps/${uuid}/history`)
      setHistory(data)
    } catch {
      setHistory([])
    } finally {
      setHistoryLoading(false)
    }
  }

  const restartApp = async (uuid: string) => {
    setActioning(uuid)
    try {
      await apiFetch(`/api/deployments/apps/${uuid}/restart`, { method: 'POST' })
      setTimeout(fetchApps, 3000)
    } catch (err: any) {
      console.error('Restart failed:', err.message)
    } finally {
      setActioning(null)
    }
  }

  const deployApp = async (uuid: string) => {
    setActioning(uuid)
    try {
      await apiFetch(`/api/deployments/apps/${uuid}/deploy`, { method: 'POST' })
      setTimeout(fetchApps, 3000)
    } catch (err: any) {
      console.error('Deploy failed:', err.message)
    } finally {
      setActioning(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 max-w-[1200px] mx-auto">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-3">
            <span className="material-symbols-outlined text-primary">deployed_code</span>
            Deployments
          </h1>
          <p className="text-sm text-slate-400">
            Coolify applications &mdash; {apps.length} apps
          </p>
        </div>
        <button
          onClick={fetchApps}
          className="flex items-center gap-2 h-8 px-3 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-xs font-medium transition-all border border-white/[0.08]"
        >
          <span className="material-symbols-outlined text-[16px]">refresh</span>
          Refresh
        </button>
      </header>

      {/* Error */}
      {error && (
        <div className="p-4 bg-red-500/5 border border-red-500/10 rounded-xl text-sm text-red-400">
          Failed to connect to Coolify: {error}
        </div>
      )}

      {/* App Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {apps.map((app) => (
          <div key={app.uuid}>
            <AppCard
              app={app}
              onRestart={() => restartApp(app.uuid)}
              onDeploy={() => deployApp(app.uuid)}
              onToggleHistory={() => toggleHistory(app.uuid)}
              isHistoryOpen={historyApp === app.uuid}
              isActioning={actioning === app.uuid}
            />
            {historyApp === app.uuid && (
              <div className="mt-1 bg-white/[0.02] border border-white/[0.06] rounded-xl overflow-hidden">
                <DeployHistory deployments={history} loading={historyLoading} />
              </div>
            )}
          </div>
        ))}
      </div>

      {apps.length === 0 && !error && (
        <div className="py-20 text-center text-sm text-slate-500">
          No applications found in Coolify
        </div>
      )}
    </div>
  )
}
