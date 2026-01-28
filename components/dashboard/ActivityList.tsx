'use client'

import Link from 'next/link'
import { cn } from '@/lib/utils'

interface Activity {
  id: string
  type: 'commit' | 'deploy_success' | 'deploy_failed' | 'service_created' | 'pr_merged'
  title: string
  description: string
  time: string
  user?: {
    name: string
    avatar: string
  }
}

const mockActivities: Activity[] = [
  {
    id: '1',
    type: 'commit',
    title: 'Main Branch updated',
    description: 'Merged pull request #402: Fix auth service timeout issues',
    time: '2m ago',
    user: {
      name: 'Sarah J',
      avatar: 'https://ui-avatars.com/api/?name=Sarah+J&background=6366f1&color=fff',
    },
  },
  {
    id: '2',
    type: 'deploy_failed',
    title: 'Production Deployment Failed',
    description: 'Deployment #402 failed at build stage. Check logs.',
    time: '15m ago',
  },
  {
    id: '3',
    type: 'service_created',
    title: 'New Service Created',
    description: "Mike R. initialized 'Auth-v2' microservice repository.",
    time: '1h ago',
    user: {
      name: 'Mike R',
      avatar: 'https://ui-avatars.com/api/?name=Mike+R&background=8b5cf6&color=fff',
    },
  },
]

export function ActivityList() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-lg font-bold text-white drop-shadow-md">Recent Activity</h3>
        <Link
          href="/activity"
          className="text-sm text-primary hover:text-blue-400 font-medium transition-colors hover:underline"
        >
          View all
        </Link>
      </div>

      <div className="flex flex-col rounded-xl overflow-hidden border border-white/[0.08] bg-glass-dark backdrop-blur-md shadow-glass">
        {mockActivities.map((activity, index) => (
          <div
            key={activity.id}
            className={cn(
              'flex items-center gap-4 p-4 hover:bg-white/5 transition-colors cursor-pointer group',
              index !== mockActivities.length - 1 && 'border-b border-white/[0.08]'
            )}
          >
            {/* Avatar or Icon */}
            {activity.user ? (
              <div className="relative shrink-0">
                <div
                  className="bg-center bg-no-repeat bg-cover rounded-full size-10 ring-2 ring-white/10"
                  style={{ backgroundImage: `url("${activity.user.avatar}")` }}
                />
                <div className="absolute -bottom-1 -right-1 bg-[#1a1a1a] rounded-full p-0.5">
                  <div className="bg-emerald-500 rounded-full size-2.5 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
                </div>
              </div>
            ) : (
              <div
                className={cn(
                  'shrink-0 flex items-center justify-center size-10 rounded-full ring-1',
                  activity.type === 'deploy_failed'
                    ? 'bg-red-900/30 text-red-400 ring-red-500/20 shadow-[0_0_15px_rgba(239,68,68,0.2)]'
                    : 'bg-emerald-900/30 text-emerald-400 ring-emerald-500/20'
                )}
              >
                <span className="material-symbols-outlined text-[20px]">
                  {activity.type === 'deploy_failed' ? 'warning' : 'check_circle'}
                </span>
              </div>
            )}

            {/* Content */}
            <div className="flex flex-col flex-1 min-w-0">
              <div className="flex justify-between items-center mb-1">
                <p className="text-white text-sm font-medium truncate group-hover:text-primary transition-colors">
                  {activity.title}
                </p>
                <span className="text-xs text-slate-400">{activity.time}</span>
              </div>
              <p
                className={cn(
                  'text-xs truncate',
                  activity.type === 'deploy_failed' ? 'text-red-400' : 'text-slate-400'
                )}
              >
                {activity.description}
              </p>
            </div>

            {/* Arrow */}
            <div className="shrink-0 text-slate-600 group-hover:text-primary transition-colors transform group-hover:translate-x-1">
              <span className="material-symbols-outlined">chevron_right</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
