'use client'

import { useState } from 'react'
import Link from 'next/link'
import { cn } from '@/lib/utils'

interface Epic {
  id: string
  title: string
  description: string
  status: 'planned' | 'in_progress' | 'completed'
  project: { id: string; name: string }
  businessUnit: string
  tasksCount: number
  completedTasks: number
  githubMilestoneNumber?: number
}

const mockEpics: Epic[] = [
  {
    id: '1',
    title: 'User Authentication',
    description: 'Implement secure user authentication with OAuth and 2FA support',
    status: 'completed',
    project: { id: '1', name: 'Customer Portal' },
    businessUnit: 'SolveMatiq',
    tasksCount: 15,
    completedTasks: 15,
    githubMilestoneNumber: 1,
  },
  {
    id: '2',
    title: 'Dashboard Features',
    description: 'Create main dashboard with widgets and real-time data',
    status: 'in_progress',
    project: { id: '1', name: 'Customer Portal' },
    businessUnit: 'SolveMatiq',
    tasksCount: 12,
    completedTasks: 8,
    githubMilestoneNumber: 2,
  },
  {
    id: '3',
    title: 'Invoice Management',
    description: 'PDF generation, payment tracking, and email notifications',
    status: 'planned',
    project: { id: '1', name: 'Customer Portal' },
    businessUnit: 'SolveMatiq',
    tasksCount: 20,
    completedTasks: 0,
    githubMilestoneNumber: 3,
  },
  {
    id: '4',
    title: 'API Design & Documentation',
    description: 'Design and implement RESTful API endpoints with OpenAPI specs',
    status: 'in_progress',
    project: { id: '2', name: 'Payment Gateway' },
    businessUnit: 'CodeVier',
    tasksCount: 8,
    completedTasks: 4,
    githubMilestoneNumber: 1,
  },
  {
    id: '5',
    title: 'Payment Processing',
    description: 'Stripe integration with webhooks and refund handling',
    status: 'planned',
    project: { id: '2', name: 'Payment Gateway' },
    businessUnit: 'CodeVier',
    tasksCount: 15,
    completedTasks: 0,
  },
  {
    id: '6',
    title: 'Sync Engine Rebuild',
    description: 'Rewrite legacy sync engine with event-driven architecture',
    status: 'in_progress',
    project: { id: '3', name: 'Legacy DB Sync' },
    businessUnit: 'ServeMatiq',
    tasksCount: 10,
    completedTasks: 3,
    githubMilestoneNumber: 1,
  },
]

const statusConfig = {
  planned: {
    label: 'Planned',
    bg: 'bg-slate-500/10',
    border: 'border-slate-500/20',
    text: 'text-slate-400',
    barColor: 'bg-slate-500',
  },
  in_progress: {
    label: 'In Progress',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/20',
    text: 'text-blue-400',
    barColor: 'bg-primary',
  },
  completed: {
    label: 'Completed',
    bg: 'bg-green-500/10',
    border: 'border-green-500/20',
    text: 'text-green-400',
    barColor: 'bg-green-500',
  },
}

const businessUnitTabs = ['All', 'CodeVier', 'SolveMatiq', 'ServeMatiq']

export default function EpicsPage() {
  const [activeTab, setActiveTab] = useState('All')

  const filteredEpics =
    activeTab === 'All'
      ? mockEpics
      : mockEpics.filter((e) => e.businessUnit === activeTab)

  return (
    <div className="max-w-[1200px] mx-auto flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold text-white">Epics</h1>
          <p className="text-sm text-slate-400">
            Track major features and milestones across projects
          </p>
        </div>
        <button className="flex items-center gap-2 h-9 px-4 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-all shadow-[0_0_20px_-5px_rgba(60,131,246,0.5)]">
          <span className="material-symbols-outlined text-[18px]">add</span>
          New Epic
        </button>
      </header>

      {/* Tabs */}
      <div className="border-b border-white/[0.08]">
        <div className="flex gap-6">
          {businessUnitTabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                'pb-3 pt-1 px-1 text-sm font-medium border-b-2 transition-colors',
                activeTab === tab
                  ? 'border-primary text-white'
                  : 'border-transparent text-slate-400 hover:text-white'
              )}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Epics List */}
      <div className="flex flex-col gap-3">
        {filteredEpics.map((epic) => {
          const status = statusConfig[epic.status]
          const progress =
            epic.tasksCount > 0
              ? Math.round((epic.completedTasks / epic.tasksCount) * 100)
              : 0

          return (
            <div
              key={epic.id}
              className="group bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] hover:border-primary/50 transition-all duration-200"
            >
              <div className="p-5">
                <div className="flex items-start gap-4">
                  {/* Icon */}
                  <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center flex-shrink-0 border border-purple-500/20">
                    <span className="material-symbols-outlined text-[20px] text-purple-400">rocket_launch</span>
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="text-white font-medium leading-tight group-hover:text-primary transition-colors">
                          {epic.title}
                        </h3>
                        <p className="text-slate-500 text-xs mt-0.5">
                          {epic.project.name}
                          <span className="text-slate-600"> • {epic.businessUnit}</span>
                          {epic.githubMilestoneNumber && (
                            <span className="text-slate-600">
                              {' '}• Milestone #{epic.githubMilestoneNumber}
                            </span>
                          )}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border shrink-0',
                          status.bg,
                          status.border,
                          status.text
                        )}
                      >
                        {status.label}
                      </span>
                    </div>

                    {epic.description && (
                      <p className="text-slate-400 text-sm mt-2 line-clamp-1">
                        {epic.description}
                      </p>
                    )}

                    {/* Progress */}
                    <div className="mt-3">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="text-slate-500">
                          {epic.completedTasks} of {epic.tasksCount} tasks
                        </span>
                        <span className={cn('font-medium', status.text)}>{progress}%</span>
                      </div>
                      <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                        <div
                          className={cn('h-full rounded-full transition-all', status.barColor)}
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Arrow */}
                  <Link
                    href={`/epics/${epic.id}`}
                    className="p-2 hover:bg-white/5 rounded-lg transition-colors shrink-0"
                  >
                    <span className="material-symbols-outlined text-[20px] text-slate-500 group-hover:text-primary transition-colors">
                      chevron_right
                    </span>
                  </Link>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {filteredEpics.length === 0 && (
        <div className="text-center py-12 bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08]">
          <span className="material-symbols-outlined text-slate-600 text-4xl mb-2">
            rocket_launch
          </span>
          <p className="text-slate-400 text-sm">No epics found</p>
        </div>
      )}
    </div>
  )
}
