'use client'

import { cn } from '@/lib/utils'

interface ActivityEntry {
  id: string
  action: string
  details: Record<string, any> | null
  createdAt: string
  user: { id: string; name: string; email: string } | null
  project: { id: string; name: string; slug: string } | null
}

interface ActivityFeedProps {
  activities: ActivityEntry[]
  loading: boolean
}

const actionConfig: Record<string, { icon: string; color: string; bg: string; label: string }> = {
  project_created: { icon: 'add_circle', color: 'text-blue-400', bg: 'bg-blue-500/10', label: 'Project Created' },
  task_completed: { icon: 'check_circle', color: 'text-green-400', bg: 'bg-green-500/10', label: 'Task Completed' },
  task_created: { icon: 'add_task', color: 'text-blue-400', bg: 'bg-blue-500/10', label: 'Task Created' },
  epic_created: { icon: 'rocket_launch', color: 'text-purple-400', bg: 'bg-purple-500/10', label: 'Epic Created' },
  settings_updated: { icon: 'settings', color: 'text-orange-400', bg: 'bg-orange-500/10', label: 'Settings Updated' },
  deploy_success: { icon: 'cloud_done', color: 'text-green-400', bg: 'bg-green-500/10', label: 'Deploy Success' },
  deploy_failed: { icon: 'error', color: 'text-red-400', bg: 'bg-red-500/10', label: 'Deploy Failed' },
  'quint.task_assignment.created': { icon: 'assignment', color: 'text-cyan-400', bg: 'bg-cyan-500/10', label: 'Task Assigned' },
  'quint.task_assignment.accepted': { icon: 'play_circle', color: 'text-emerald-400', bg: 'bg-emerald-500/10', label: 'Session Started' },
  'quint.task_assignment.completed': { icon: 'task_alt', color: 'text-green-400', bg: 'bg-green-500/10', label: 'Session Completed' },
  bug_report_created: { icon: 'bug_report', color: 'text-red-400', bg: 'bg-red-500/10', label: 'Bug Report' },
  feature_request_created: { icon: 'lightbulb', color: 'text-amber-400', bg: 'bg-amber-500/10', label: 'Feature Request' },
}

function getActionConfig(action: string) {
  return actionConfig[action] || { icon: 'info', color: 'text-slate-400', bg: 'bg-slate-500/10', label: action.replace(/_/g, ' ') }
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  return `${days}d`
}

function getInitials(name: string | null): string {
  if (!name) return '?'
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

export function ActivityFeed({ activities, loading }: ActivityFeedProps) {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-white/[0.06]">
        <span className="material-symbols-outlined text-[18px] text-slate-400">timeline</span>
        <h3 className="text-sm font-bold text-white uppercase tracking-wider">Activity Feed</h3>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-thin">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <span className="text-xs text-slate-500">Loading...</span>
          </div>
        ) : activities.length === 0 ? (
          <div className="flex items-center justify-center py-12">
            <span className="text-xs text-slate-500">No activity yet</span>
          </div>
        ) : (
          <div className="flex flex-col">
            {activities.map((activity, i) => {
              const config = getActionConfig(activity.action)
              const detailText = activity.details
                ? Object.values(activity.details)
                    .filter((v) => typeof v === 'string')
                    .join(' • ')
                : ''

              return (
                <div
                  key={activity.id}
                  className={cn(
                    'flex items-start gap-3 px-4 py-3',
                    'hover:bg-white/[0.03] transition-colors',
                    i !== activities.length - 1 && 'border-b border-white/[0.04]',
                    i === 0 && 'animate-slide-in'
                  )}
                >
                  {/* Avatar */}
                  <div
                    className={cn(
                      'shrink-0 flex items-center justify-center w-8 h-8 rounded-full ring-1 ring-white/10',
                      config.bg
                    )}
                  >
                    {activity.user ? (
                      <span className="text-[10px] font-bold text-slate-300">
                        {getInitials(activity.user.name)}
                      </span>
                    ) : (
                      <span className={cn('material-symbols-outlined text-[14px]', config.color)}>
                        {config.icon}
                      </span>
                    )}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className={cn('material-symbols-outlined text-[12px]', config.color)}>
                        {config.icon}
                      </span>
                      <span className="text-xs font-medium text-white truncate">
                        {config.label}
                      </span>
                      <span className="text-[10px] text-slate-600 ml-auto shrink-0">
                        {timeAgo(activity.createdAt)}
                      </span>
                    </div>
                    {activity.project && (
                      <p className="text-[10px] text-slate-400 truncate">
                        {activity.project.name}
                      </p>
                    )}
                    {detailText && (
                      <p className="text-[10px] text-slate-500 truncate mt-0.5">
                        {detailText}
                      </p>
                    )}
                    {activity.user && (
                      <p className="text-[10px] text-slate-600 mt-0.5">
                        by {activity.user.name}
                      </p>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
