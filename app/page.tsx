'use client'

import { useEffect, useState, useCallback } from 'react'
import { StatCard } from '@/components/dashboard/StatCard'
import { ActivityList } from '@/components/dashboard/ActivityList'
import { apiFetch } from '@/lib/api'
import { usePageContext } from '@/lib/usePageContext'
import { useAutoRefresh } from '@/lib/useAutoRefresh'
import Link from 'next/link'

interface Stats {
  activeProjects: number
  provisioningProjects: number
  totalProjects: number
  openTasks: number
  criticalTasks: number
  completedTasks: number
  totalTasks: number
  inProgressEpics: number
  totalEpics: number
}

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null)

  usePageContext({
    extra: stats ? {
      activeProjects: String(stats.activeProjects),
      openTasks: String(stats.openTasks),
      criticalTasks: String(stats.criticalTasks),
    } : undefined,
  }, [stats])

  const loadStats = useCallback(() => {
    apiFetch<Stats>('/api/stats').then(setStats).catch(console.error)
  }, [])

  useEffect(() => { loadStats() }, [loadStats])
  useAutoRefresh(loadStats)

  return (
    <div className="max-w-[1200px] mx-auto flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          <p className="text-sm text-slate-400">
            Overview of system performance and activities
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/projects"
            className="flex items-center gap-2 h-9 px-4 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-all shadow-[0_0_20px_-5px_rgba(60,131,246,0.5)]"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            New Project
          </Link>
        </div>
      </header>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Active Projects"
          value={stats?.activeProjects?.toString() ?? '...'}
          change={`${stats?.totalProjects ?? 0} total`}
          changeType="neutral"
          icon="folder"
          chartColor="#3c83f6"
          chartPath="M0 35 Q 20 20 40 30 T 100 5"
        />
        <StatCard
          title="Open Tasks"
          value={stats?.openTasks?.toString() ?? '...'}
          change={`${stats?.criticalTasks ?? 0} Critical`}
          changeType={stats?.criticalTasks ? 'warning' : 'neutral'}
          icon="task_alt"
          chartColor="#a855f7"
          chartPath="M0 20 L 15 25 L 30 15 L 45 28 L 60 10 L 75 20 L 90 15 L 100 5"
        />
        <StatCard
          title="In Progress Epics"
          value={stats?.inProgressEpics?.toString() ?? '...'}
          change={`${stats?.totalEpics ?? 0} total`}
          changeType="neutral"
          icon="rocket_launch"
          chartColor="#3c83f6"
          chartPath="M0 30 H 20 V 20 H 50 V 10 H 80 V 5 H 100"
        />
        <StatCard
          title="Completed Tasks"
          value={stats?.completedTasks?.toString() ?? '...'}
          change={stats?.totalTasks ? `${Math.round((stats.completedTasks / stats.totalTasks) * 100)}%` : '0%'}
          changeType="positive"
          icon="check_circle"
          chartColor="#22c55e"
          chartPath="M0 35 C 20 35, 20 10, 40 15 C 60 20, 70 5, 100 10"
        />
      </div>

      {/* Recent Activity */}
      <ActivityList />
    </div>
  )
}
