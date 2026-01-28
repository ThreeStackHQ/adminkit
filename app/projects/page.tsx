'use client'

import { useState } from 'react'
import Link from 'next/link'
import { cn } from '@/lib/utils'

interface Project {
  id: string
  name: string
  businessUnit: string
  status: 'live' | 'building' | 'warning' | 'failed' | 'inactive'
  icon: string
  iconColor: string
  tasks?: number
  prs?: number
  uptime?: string
  bugs?: number
  frontendUrl?: string
  backendUrl?: string
}

const mockProjects: Project[] = [
  {
    id: '1',
    name: 'Customer Portal',
    businessUnit: 'SolveMatiq',
    status: 'live',
    icon: 'shopping_cart',
    iconColor: 'text-purple-400',
    tasks: 12,
    prs: 4,
    uptime: '99.9%',
    frontendUrl: 'https://portal.solvematiq.com',
    backendUrl: 'https://api.solvematiq.com',
  },
  {
    id: '2',
    name: 'Payment Gateway',
    businessUnit: 'CodeVier',
    status: 'building',
    icon: 'api',
    iconColor: 'text-blue-400',
    tasks: 8,
    prs: 1,
    backendUrl: 'https://api.pay.codevier.com',
  },
  {
    id: '3',
    name: 'Legacy DB Sync',
    businessUnit: 'ServeMatiq',
    status: 'warning',
    icon: 'database',
    iconColor: 'text-orange-400',
    bugs: 3,
    uptime: '85%',
    frontendUrl: 'https://sync.servematiq.com',
    backendUrl: 'https://api.sync.servematiq.com',
  },
  {
    id: '4',
    name: 'Identity Provider',
    businessUnit: 'CodeVier',
    status: 'live',
    icon: 'fingerprint',
    iconColor: 'text-teal-400',
    tasks: 0,
    prs: 0,
    uptime: '100%',
    frontendUrl: 'https://id.codevier.com',
    backendUrl: 'https://api.id.codevier.com',
  },
  {
    id: '5',
    name: 'Analytics Engine',
    businessUnit: 'SolveMatiq',
    status: 'failed',
    icon: 'insights',
    iconColor: 'text-pink-400',
    tasks: 0,
    prs: 2,
  },
  {
    id: '6',
    name: 'Notify Service',
    businessUnit: 'ServeMatiq',
    status: 'inactive',
    icon: 'notifications',
    iconColor: 'text-yellow-400',
    tasks: 0,
    prs: 0,
    frontendUrl: 'https://notify.servematiq.com',
    backendUrl: 'https://api.notify.servematiq.com',
  },
]

const statusConfig: Record<
  string,
  {
    label: string
    bg: string
    border: string
    text: string
    dot?: string
    icon?: string
    animate?: boolean
  }
> = {
  live: {
    label: 'Live',
    bg: 'bg-green-500/10',
    border: 'border-green-500/20',
    text: 'text-green-400',
    dot: 'bg-green-500',
    animate: true,
  },
  building: {
    label: 'Building',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/20',
    text: 'text-blue-400',
    icon: 'sync',
  },
  warning: {
    label: 'Warning',
    bg: 'bg-orange-500/10',
    border: 'border-orange-500/20',
    text: 'text-orange-400',
    dot: 'bg-orange-500',
  },
  failed: {
    label: 'Failed',
    bg: 'bg-red-500/10',
    border: 'border-red-500/20',
    text: 'text-red-400',
    icon: 'error',
  },
  inactive: {
    label: 'Inactive',
    bg: 'bg-gray-500/10',
    border: 'border-gray-500/20',
    text: 'text-gray-400',
    dot: 'bg-gray-500',
  },
}

const tabs = ['All', 'CodeVier', 'SolveMatiq', 'ServeMatiq']

export default function ProjectsPage() {
  const [activeTab, setActiveTab] = useState('All')

  const filteredProjects =
    activeTab === 'All'
      ? mockProjects
      : mockProjects.filter((p) => p.businessUnit === activeTab)

  return (
    <div className="max-w-[1200px] mx-auto flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-4">
        <h2 className="text-3xl font-black tracking-tight text-white drop-shadow-sm">
          Projects Overview
        </h2>
        <button className="flex items-center gap-2 px-4 py-2.5 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-bold transition-all shadow-[0_0_20px_-5px_rgba(60,131,246,0.5)]">
          <span className="material-symbols-outlined text-[20px]">add</span>
          New Project
        </button>
      </header>

      {/* Tabs */}
      <div className="border-b border-white/[0.08]">
        <div className="flex gap-8">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                'flex flex-col items-center justify-center border-b-[3px] pb-3 pt-2 px-1 cursor-pointer transition-colors',
                activeTab === tab
                  ? 'border-primary text-white'
                  : 'border-transparent text-slate-400 hover:text-white'
              )}
            >
              <span className="text-sm font-bold tracking-wide">{tab}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Projects Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredProjects.map((project) => {
          const status = statusConfig[project.status]

          return (
            <div
              key={project.id}
              className="group bg-glass-dark backdrop-blur-md rounded-xl p-5 border border-white/[0.08] hover:border-primary/50 transition-all duration-200 flex flex-col shadow-glass"
            >
              {/* Header */}
              <div className="flex justify-between items-start mb-4">
                <div className="flex gap-3">
                  <div className="w-12 h-12 rounded-lg bg-white/5 flex items-center justify-center border border-white/[0.08]">
                    <span className={cn('material-symbols-outlined', project.iconColor)}>
                      {project.icon}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-white text-lg font-bold leading-tight">
                      {project.name}
                    </h3>
                    <p className="text-slate-400 text-xs font-medium uppercase tracking-wider mt-1">
                      {project.businessUnit}
                    </p>
                  </div>
                </div>
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold',
                    status.bg,
                    status.border,
                    status.text,
                    'border'
                  )}
                >
                  {status.dot && (
                    <span
                      className={cn(
                        'w-1.5 h-1.5 rounded-full',
                        status.dot,
                        status.animate && 'animate-pulse'
                      )}
                    />
                  )}
                  {status.icon && (
                    <span
                      className={cn(
                        'material-symbols-outlined text-[14px]',
                        status.icon === 'sync' && 'animate-spin'
                      )}
                    >
                      {status.icon}
                    </span>
                  )}
                  {status.label}
                </span>
              </div>

              {/* Stats */}
              <div className="flex items-center gap-4 py-4 border-t border-white/[0.08] text-slate-400">
                {project.bugs !== undefined ? (
                  <div className="flex items-center gap-1.5" title="Bugs">
                    <span className="material-symbols-outlined text-[18px]">bug_report</span>
                    <span className="text-xs font-medium text-orange-400">
                      {project.bugs} Bugs
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5" title="Open Tasks">
                    <span className="material-symbols-outlined text-[18px]">check_circle</span>
                    <span className="text-xs font-medium">{project.tasks} Tasks</span>
                  </div>
                )}
                {project.prs !== undefined && (
                  <div className="flex items-center gap-1.5" title="Pull Requests">
                    <span className="material-symbols-outlined text-[18px]">commit</span>
                    <span className="text-xs font-medium">{project.prs} PRs</span>
                  </div>
                )}
                {project.uptime && (
                  <div className="flex items-center gap-1.5" title="Uptime">
                    <span className="material-symbols-outlined text-[18px]">monitoring</span>
                    <span
                      className={cn(
                        'text-xs font-medium',
                        parseFloat(project.uptime) >= 99
                          ? 'text-green-400'
                          : 'text-orange-400'
                      )}
                    >
                      {project.uptime}
                    </span>
                  </div>
                )}
              </div>

              {/* URL Buttons */}
              <div className="flex gap-3 mt-auto pt-2">
                <a
                  href={project.frontendUrl || '#'}
                  className={cn(
                    'flex-1 text-center py-2 px-3 rounded bg-white/5 text-xs font-bold transition-colors',
                    project.frontendUrl
                      ? 'hover:bg-primary/20 text-primary'
                      : 'opacity-50 cursor-not-allowed text-slate-500'
                  )}
                >
                  Frontend URL
                </a>
                <a
                  href={project.backendUrl || '#'}
                  className={cn(
                    'flex-1 text-center py-2 px-3 rounded bg-white/5 text-xs font-bold transition-colors',
                    project.backendUrl
                      ? 'hover:bg-primary/20 text-primary'
                      : 'opacity-50 cursor-not-allowed text-slate-500'
                  )}
                >
                  Backend URL
                </a>
              </div>

              {/* Footer */}
              <div className="mt-4 pt-3 border-t border-white/[0.08] flex justify-end">
                <Link
                  href={`/projects/${project.id}`}
                  className="text-slate-400 hover:text-white text-xs font-bold flex items-center gap-1 transition-colors group-hover:translate-x-1 duration-200"
                >
                  View Details
                  <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                </Link>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
