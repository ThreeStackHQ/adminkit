'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { StatsCards } from '@/components/dashboard/StatsCards'
import { TaskBoard } from '@/components/dashboard/TaskBoard'
import { ActiveSessions } from '@/components/dashboard/ActiveSessions'
import { RecentDeploys } from '@/components/dashboard/RecentDeploys'
import { ActivityFeed } from '@/components/dashboard/ActivityFeed'
import { LiveIndicator } from '@/components/dashboard/LiveIndicator'
import { useWebSocket } from '@/lib/useWebSocket'
import { apiFetch } from '@/lib/api'
import { usePageContext } from '@/lib/usePageContext'
import Link from 'next/link'

interface TeamMemberStatus {
  id: string
  userName: string
  status: string
  statusMessage: string | null
  currentTaskTitle: string | null
  currentProjectName: string | null
  lastHeartbeat: string
  updatedAt: string
}

interface LiveStats {
  activeProjects: number
  totalProjects: number
  openTasks: number
  criticalTasks: number
  activeSessions: number
  pendingReports: number
  boardTasks: BoardTask[]
  sessionsData: SessionData[]
  teamStatusData: TeamMemberStatus[]
}

interface BoardTask {
  id: string
  title: string
  status: string
  priority: string
  displayId: string | null
  projectName: string | null
  projectSlug: string | null
  assigneeName: string | null
  hasBlockers?: boolean
}

interface SessionData {
  id: string
  action: string
  message: string | null
  targetUserName: string
  sourcePlatform: string | null
  createdAt: string
}

interface ActivityEntry {
  id: string
  action: string
  details: Record<string, any> | null
  createdAt: string
  user: { id: string; name: string; email: string } | null
  project: { id: string; name: string; slug: string } | null
}

interface DeployEvent {
  app: string
  status: 'started' | 'success' | 'failed'
  commit?: string
  projectName?: string
  timestamp: string
}

export default function DashboardPage() {
  const [stats, setStats] = useState<LiveStats | null>(null)
  const [activities, setActivities] = useState<ActivityEntry[]>([])
  const [deploys, setDeploys] = useState<DeployEvent[]>([])
  const [activitiesLoading, setActivitiesLoading] = useState(true)

  // WebSocket for live updates
  const { lastMessage, connected } = useWebSocket([
    'tasks',
    'activity',
    'deploys',
    'sessions',
    'notifications',
  ])

  usePageContext(
    {
      extra: stats
        ? {
            activeProjects: String(stats.activeProjects),
            openTasks: String(stats.openTasks),
            criticalTasks: String(stats.criticalTasks),
          }
        : undefined,
    },
    [stats]
  )

  // Initial data load
  const loadStats = useCallback(() => {
    apiFetch<LiveStats>('/api/stats/live').then(setStats).catch(console.error)
  }, [])

  const loadActivities = useCallback(() => {
    apiFetch<ActivityEntry[]>('/api/activity?limit=30')
      .then(setActivities)
      .catch(console.error)
      .finally(() => setActivitiesLoading(false))
  }, [])

  useEffect(() => {
    loadStats()
    loadActivities()
  }, [loadStats, loadActivities])

  // Poll every 30s as fallback
  useEffect(() => {
    const interval = setInterval(() => {
      loadStats()
      loadActivities()
    }, 30000)
    return () => clearInterval(interval)
  }, [loadStats, loadActivities])

  // Process WebSocket messages
  const prevMessageRef = useRef(lastMessage)
  useEffect(() => {
    if (!lastMessage || lastMessage === prevMessageRef.current) return
    prevMessageRef.current = lastMessage

    const { channel, data } = lastMessage

    if (channel === 'tasks') {
      // Refresh stats and board on task changes
      loadStats()
    }

    if (channel === 'activity' && data?.activity) {
      setActivities((prev) => {
        const entry: ActivityEntry = {
          id: data.activity.id,
          action: data.activity.action,
          details: data.activity.details,
          createdAt: data.activity.createdAt,
          user: null,
          project: null,
        }
        return [entry, ...prev].slice(0, 50)
      })
    }

    if (channel === 'deploys' && data?.deploy) {
      setDeploys((prev) => [data.deploy, ...prev].slice(0, 10))
    }

    if (channel === 'sessions') {
      // Refresh stats to get updated sessions
      loadStats()
    }
  }, [lastMessage, loadStats])

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <header className="shrink-0 flex flex-wrap justify-between items-center gap-3 sm:gap-4 px-4 py-3 sm:px-6 sm:py-4">
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="flex flex-col gap-0.5">
            <h1 className="text-lg sm:text-xl font-bold text-white">Live Dashboard</h1>
            <p className="text-xs text-slate-400 hidden sm:block">
              Real-time overview of operations and team activity
            </p>
          </div>
          <LiveIndicator connected={connected} />
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/projects"
            className="flex items-center gap-2 h-8 px-2.5 sm:px-3 bg-primary hover:bg-blue-600 text-white rounded-lg text-xs font-medium transition-all shadow-[0_0_20px_-5px_rgba(60,131,246,0.5)]"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            <span className="hidden sm:inline">New Project</span>
          </Link>
        </div>
      </header>

      {/* Main Layout */}
      <div className="flex-1 overflow-hidden flex flex-col lg:flex-row">
        {/* Left content area */}
        <div className="flex-1 overflow-y-auto px-4 pb-4 sm:px-6 sm:pb-6 space-y-4 sm:space-y-5">
          {/* Stats Cards */}
          <StatsCards stats={stats} />

          {/* Task Board */}
          <TaskBoard tasks={stats?.boardTasks || []} />

          {/* Active Sessions */}
          <ActiveSessions
            sessions={stats?.sessionsData || []}
            teamStatus={stats?.teamStatusData || []}
          />

          {/* Recent Deploys */}
          <RecentDeploys deploys={deploys} />
        </div>

        {/* Right sidebar — Activity Feed */}
        <div className="hidden lg:flex w-[320px] xl:w-[360px] shrink-0 border-l border-white/[0.06] bg-white/[0.01] backdrop-blur-xl flex-col overflow-hidden">
          <ActivityFeed activities={activities} loading={activitiesLoading} />
        </div>
      </div>
    </div>
  )
}
