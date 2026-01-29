'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'

interface ActivityEntry {
  id: string
  action: string
  details: Record<string, any> | null
  createdAt: string
  user: { id: string; name: string; email: string } | null
  project: { id: string; name: string; slug: string } | null
}

const actionConfig: Record<string, { icon: string; color: string; bg: string; label: string }> = {
  project_created: { icon: 'add_circle', color: 'text-blue-400', bg: 'bg-blue-500/10', label: 'Project Created' },
  task_completed: { icon: 'check_circle', color: 'text-green-400', bg: 'bg-green-500/10', label: 'Task Completed' },
  epic_created: { icon: 'rocket_launch', color: 'text-purple-400', bg: 'bg-purple-500/10', label: 'Epic Created' },
  settings_updated: { icon: 'settings', color: 'text-orange-400', bg: 'bg-orange-500/10', label: 'Settings Updated' },
  deploy_success: { icon: 'cloud_done', color: 'text-green-400', bg: 'bg-green-500/10', label: 'Deployed' },
  deploy_failed: { icon: 'error', color: 'text-red-400', bg: 'bg-red-500/10', label: 'Deploy Failed' },
}

function getActionConfig(action: string) {
  return actionConfig[action] || { icon: 'info', color: 'text-slate-400', bg: 'bg-slate-500/10', label: action }
}

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export function ActivityList() {
  const [activities, setActivities] = useState<ActivityEntry[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiFetch<ActivityEntry[]>('/api/activity?limit=5')
      .then(setActivities)
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-lg font-bold text-white drop-shadow-md">Recent Activity</h3>
      </div>

      <div className="flex flex-col rounded-xl overflow-hidden border border-white/[0.08] bg-glass-dark backdrop-blur-md shadow-glass">
        {loading ? (
          <div className="p-8 text-center text-slate-500 text-sm">Loading activity...</div>
        ) : activities.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">No recent activity</div>
        ) : (
          activities.map((activity, index) => {
            const config = getActionConfig(activity.action)
            const detailText = activity.details
              ? Object.values(activity.details).join(' - ')
              : ''

            return (
              <div
                key={activity.id}
                className={cn(
                  'flex items-center gap-4 p-4 hover:bg-white/5 transition-colors',
                  index !== activities.length - 1 && 'border-b border-white/[0.08]'
                )}
              >
                <div
                  className={cn(
                    'shrink-0 flex items-center justify-center size-10 rounded-full ring-1 ring-white/10',
                    config.bg
                  )}
                >
                  <span className={cn('material-symbols-outlined text-[20px]', config.color)}>
                    {config.icon}
                  </span>
                </div>

                <div className="flex flex-col flex-1 min-w-0">
                  <div className="flex justify-between items-center mb-1">
                    <p className="text-white text-sm font-medium truncate">
                      {config.label}
                      {activity.project && (
                        <span className="text-slate-500"> - {activity.project.name}</span>
                      )}
                    </p>
                    <span className="text-xs text-slate-400 shrink-0 ml-2">
                      {timeAgo(activity.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 truncate">
                    {detailText}
                    {activity.user && (
                      <span className="text-slate-500"> by {activity.user.name}</span>
                    )}
                  </p>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
