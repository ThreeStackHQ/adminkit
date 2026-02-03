'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import { GitHubIcon } from '@/components/icons/BrandIcons'
import { usePageContext } from '@/lib/usePageContext'
import { useAutoRefresh, triggerRefresh } from '@/lib/useAutoRefresh'
import { getProjectIcon } from '@/lib/icons'
import { ProjectDialog } from '@/components/projects/ProjectDialog'

interface Project {
  id: string
  displayId: string | null
  name: string
  slug: string
  description: string | null
  status: string
  icon: string | null
  githubRepo: string | null
  githubOwner: string | null
  frontendUrl: string | null
  backendUrl: string | null
  businessUnit: { id: string; name: string; slug: string } | null
}

const statusConfig: Record<string, { label: string; bg: string; border: string; text: string; dot?: string; icon?: string; animate?: boolean }> = {
  active: { label: 'Live', bg: 'bg-green-500/10', border: 'border-green-500/20', text: 'text-green-400', dot: 'bg-green-500', animate: true },
  provisioning: { label: 'Building', bg: 'bg-blue-500/10', border: 'border-blue-500/20', text: 'text-blue-400', icon: 'sync' },
  draft: { label: 'Draft', bg: 'bg-slate-500/10', border: 'border-slate-500/20', text: 'text-slate-400', dot: 'bg-slate-500' },
  archived: { label: 'Archived', bg: 'bg-gray-500/10', border: 'border-gray-500/20', text: 'text-gray-400', dot: 'bg-gray-500' },
}

const tabs = ['All', 'CodeVier', 'SolveMatiq', 'ServeMatiq']

export default function ProjectsPage() {
  const [activeTab, setActiveTab] = useState('All')
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingProject, setEditingProject] = useState<any>(null)

  usePageContext({
    filters: { businessUnit: activeTab },
    extra: { totalProjects: String(projects.length) },
  }, [activeTab, projects.length])

  const loadProjects = useCallback(() => {
    apiFetch<Project[]>('/api/projects')
      .then(setProjects)
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { loadProjects() }, [loadProjects])
  useAutoRefresh(loadProjects)

  const filteredProjects =
    activeTab === 'All'
      ? projects
      : projects.filter((p) => p.businessUnit?.name === activeTab)

  return (
    <div className="max-w-[1200px] mx-auto flex flex-col gap-4 sm:gap-6">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-3 sm:gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white">Projects</h1>
          <p className="text-sm text-slate-400">
            Manage and monitor all your projects
          </p>
        </div>
        <button
          onClick={() => { setEditingProject(null); setDialogOpen(true) }}
          className="flex items-center gap-2 h-9 px-3 sm:px-4 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-all shadow-[0_0_20px_-5px_rgba(60,131,246,0.5)]"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          <span className="hidden sm:inline">New Project</span>
        </button>
      </header>

      {/* Tabs */}
      <div className="border-b border-white/[0.08] overflow-x-auto">
        <div className="flex gap-4 sm:gap-6">
          {tabs.map((tab) => (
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

      {loading ? (
        <div className="text-center py-12 text-slate-500">Loading projects...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProjects.map((project) => {
            const status = statusConfig[project.status] || statusConfig.draft
            const iconCfg = getProjectIcon(project.slug, project.icon)

            return (
              <div
                key={project.id}
                className="group bg-glass-dark backdrop-blur-md rounded-xl p-5 border border-white/[0.08] hover:border-primary/50 transition-all duration-200 flex flex-col"
              >
                {/* Header */}
                <div className="flex justify-between items-start mb-3">
                  <div className="flex gap-3">
                    <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center border border-white/[0.08]">
                      <span className={cn('material-symbols-outlined text-[20px]', iconCfg.color)}>
                        {iconCfg.icon}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-white font-medium leading-tight">
                        {project.displayId && <span className="text-slate-500 font-mono text-xs mr-1.5">{project.displayId}</span>}
                        {project.name}
                      </h3>
                      <p className="text-slate-500 text-xs mt-0.5">
                        {project.businessUnit?.name || 'No unit'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border',
                      status.bg, status.border, status.text
                    )}
                  >
                    {status.dot && (
                      <span className={cn('w-1.5 h-1.5 rounded-full', status.dot, status.animate && 'animate-pulse')} />
                    )}
                    {status.icon && (
                      <span className={cn('material-symbols-outlined text-[12px]', status.icon === 'sync' && 'animate-spin')}>
                        {status.icon}
                      </span>
                    )}
                    {status.label}
                  </span>
                </div>

                {/* Description */}
                {project.description && (
                  <p className="text-slate-400 text-xs mb-3 line-clamp-2">{project.description}</p>
                )}

                {/* GitHub */}
                {project.githubRepo && (
                  <div className="flex items-center gap-1.5 py-2 border-t border-white/[0.08] text-slate-400">
                    <GitHubIcon size={14} />
                    <span className="text-xs">{project.githubOwner}/{project.githubRepo}</span>
                  </div>
                )}

                {/* URL Buttons */}
                <div className="flex gap-2 mt-auto pt-3">
                  <a
                    href={project.frontendUrl || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      'flex-1 text-center py-1.5 px-3 rounded-lg bg-white/5 text-xs font-medium transition-colors',
                      project.frontendUrl
                        ? 'hover:bg-primary/20 text-primary'
                        : 'opacity-40 cursor-not-allowed text-slate-500'
                    )}
                  >
                    Frontend
                  </a>
                  <a
                    href={project.backendUrl || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      'flex-1 text-center py-1.5 px-3 rounded-lg bg-white/5 text-xs font-medium transition-colors',
                      project.backendUrl
                        ? 'hover:bg-primary/20 text-primary'
                        : 'opacity-40 cursor-not-allowed text-slate-500'
                    )}
                  >
                    Backend
                  </a>
                </div>

                {/* Footer */}
                <div className="mt-3 pt-3 border-t border-white/[0.08] flex justify-between items-center">
                  <button
                    onClick={() => {
                      setEditingProject({
                        id: project.id,
                        name: project.name,
                        description: project.description,
                        businessUnit: project.businessUnit?.slug || 'codevier',
                        status: project.status,
                        githubRepo: project.githubRepo,
                        githubOwner: project.githubOwner,
                      })
                      setDialogOpen(true)
                    }}
                    className="p-1.5 hover:bg-white/5 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                    title="Edit project"
                  >
                    <span className="material-symbols-outlined text-[16px] text-slate-500 hover:text-white">edit</span>
                  </button>
                  <Link
                    href={`/projects/${project.id}`}
                    className="text-slate-400 hover:text-white text-xs font-medium flex items-center gap-1 transition-colors"
                  >
                    View Details
                    <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                  </Link>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <ProjectDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSaved={() => { loadProjects(); triggerRefresh() }}
        project={editingProject}
      />
    </div>
  )
}
