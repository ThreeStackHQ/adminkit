'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import ProjectVariables from '@/components/ProjectVariables'
import { GitHubIcon } from '@/components/icons/BrandIcons'
import { usePageContext } from '@/lib/usePageContext'
import { useAutoRefresh } from '@/lib/useAutoRefresh'
import { getProjectIcon, getEpicIcon } from '@/lib/icons'

interface Task {
  id: string
  displayId: string | null
  title: string
  status: string
  priority: string
  assignee: { id: string; name: string } | null
}

interface Epic {
  id: string
  displayId: string | null
  title: string
  description: string | null
  status: string
  icon: string | null
}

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
  businessUnit: { id: string; name: string } | null
  tasks: Task[]
  epics: Epic[]
}

interface ActivityEntry {
  id: string
  action: string
  details: Record<string, any> | null
  createdAt: string
  user: { id: string; name: string } | null
}

const priorityConfig: Record<string, { label: string; bg: string; border: string; text: string }> = {
  low: { label: 'Low', bg: 'bg-slate-500/10', border: 'border-slate-500/20', text: 'text-slate-400' },
  medium: { label: 'Medium', bg: 'bg-yellow-500/10', border: 'border-yellow-500/20', text: 'text-yellow-400' },
  high: { label: 'High', bg: 'bg-orange-500/10', border: 'border-orange-500/20', text: 'text-orange-400' },
  critical: { label: 'Critical', bg: 'bg-red-500/10', border: 'border-red-500/20', text: 'text-red-400' },
}

const statusConfig: Record<string, { label: string; bg: string; border: string; text: string }> = {
  backlog: { label: 'Backlog', bg: 'bg-slate-500/10', border: 'border-slate-500/20', text: 'text-slate-400' },
  todo: { label: 'To Do', bg: 'bg-purple-500/10', border: 'border-purple-500/20', text: 'text-purple-400' },
  in_progress: { label: 'In Progress', bg: 'bg-blue-500/10', border: 'border-blue-500/20', text: 'text-blue-400' },
  review: { label: 'Review', bg: 'bg-orange-500/10', border: 'border-orange-500/20', text: 'text-orange-400' },
  done: { label: 'Done', bg: 'bg-green-500/10', border: 'border-green-500/20', text: 'text-green-400' },
}

const projectStatusConfig: Record<string, { label: string; color: string; bg: string; border: string; animate?: boolean }> = {
  active: { label: 'Live', color: 'text-green-400', bg: 'bg-green-500/10', border: 'border-green-500/20', animate: true },
  provisioning: { label: 'Building', color: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/20' },
  draft: { label: 'Draft', color: 'text-slate-400', bg: 'bg-slate-500/10', border: 'border-slate-500/20' },
}

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

type TaskSort = 'recent' | 'priority'

export default function ProjectDetailPage() {
  const params = useParams()
  const [project, setProject] = useState<Project | null>(null)
  const [activity, setActivity] = useState<ActivityEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [taskSort, setTaskSort] = useState<TaskSort>('recent')

  const loadProject = useCallback(() => {
    if (!params.id) return
    Promise.all([
      apiFetch<Project>(`/api/projects/${params.id}`),
      apiFetch<ActivityEntry[]>(`/api/activity?projectId=${params.id}&limit=6`),
    ])
      .then(([p, a]) => {
        setProject(p)
        setActivity(a)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [params.id])

  useEffect(() => { loadProject() }, [loadProject])
  useAutoRefresh(loadProject)

  usePageContext({
    selectedProjectId: project?.id,
    selectedProjectName: project?.name,
    extra: project ? {
      projectStatus: project.status,
      businessUnit: project.businessUnit?.name || '',
      openTasks: String(project.tasks.filter(t => !['done','cancelled'].includes(t.status)).length),
      totalEpics: String(project.epics.length),
      githubRepo: project.githubRepo || '',
    } : undefined,
  }, [project])

  if (loading) {
    return <div className="text-center py-12 text-slate-500">Loading project...</div>
  }

  if (!project) {
    return <div className="text-center py-12 text-slate-500">Project not found</div>
  }

  const openTasks = project.tasks.filter((t) => !['done', 'cancelled'].includes(t.status)).length
  const criticalTasks = project.tasks.filter((t) => t.priority === 'critical' && t.status !== 'done').length
  const completedTasks = project.tasks.filter((t) => t.status === 'done').length
  const priorityOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 }
  const openTsks = project.tasks.filter((t) => !['done', 'cancelled'].includes(t.status))
  const sortedTasks = taskSort === 'priority'
    ? [...openTsks].sort((a, b) => (priorityOrder[a.priority] ?? 9) - (priorityOrder[b.priority] ?? 9))
    : openTsks
  const visibleTasks = sortedTasks.slice(0, 5)

  const projStatus = projectStatusConfig[project.status] || projectStatusConfig.draft
  const githubUrl = project.githubRepo ? `https://github.com/${project.githubOwner}/${project.githubRepo}` : null

  return (
    <div className="max-w-[1200px] mx-auto flex flex-col gap-4 sm:gap-6">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-1.5 text-sm">
        <Link href="/" className="text-slate-500 hover:text-white transition-colors">Dashboard</Link>
        <span className="material-symbols-outlined text-[16px] text-slate-600">chevron_right</span>
        <Link href="/projects" className="text-slate-500 hover:text-white transition-colors">Projects</Link>
        <span className="material-symbols-outlined text-[16px] text-slate-600">chevron_right</span>
        <span className="text-white font-medium bg-white/5 px-1.5 py-0.5 rounded border border-white/[0.08]">
          {project.name}
        </span>
      </div>

      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="flex gap-4 items-start">
          {(() => {
            const iconCfg = getProjectIcon(project.slug, project.icon)
            return (
              <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center border border-white/[0.08] shrink-0">
                <span className={cn('material-symbols-outlined text-[24px]', iconCfg.color)}>
                  {iconCfg.icon}
                </span>
              </div>
            )
          })()}
          <div className="flex flex-col gap-1">
            <h1 className="text-xl sm:text-2xl font-bold text-white">{project.name}</h1>
            <div className="flex items-center gap-3 text-sm text-slate-500">
              {project.businessUnit && (
                <span className="flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">business</span>
                  {project.businessUnit.name}
                </span>
              )}
              {project.description && (
                <>
                  <span>-</span>
                  <span>{project.description}</span>
                </>
              )}
            </div>
          </div>
        </div>
        <div className={cn(
          'flex items-center gap-2 h-9 px-4 text-sm font-medium rounded-lg border',
          projStatus.bg, projStatus.border, projStatus.color
        )}>
          {projStatus.animate && (
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
            </span>
          )}
          {projStatus.label}
        </div>
      </header>

      {/* Quick Links */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <a
          href={project.frontendUrl || '#'}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            'group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-glass-dark p-4 transition-all',
            project.frontendUrl ? 'hover:border-primary/50' : 'opacity-50 cursor-not-allowed'
          )}
        >
          <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-400 group-hover:bg-blue-500 group-hover:text-white transition-colors">
            <span className="material-symbols-outlined text-[20px]">public</span>
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-white font-medium text-sm">Frontend App</h3>
            <p className="text-slate-500 text-xs truncate">{project.frontendUrl || 'Not deployed'}</p>
          </div>
          {project.frontendUrl && (
            <span className="material-symbols-outlined text-[18px] text-slate-600 group-hover:text-white transition-all">arrow_forward</span>
          )}
        </a>

        <a
          href={project.backendUrl || '#'}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            'group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-glass-dark p-4 transition-all',
            project.backendUrl ? 'hover:border-primary/50' : 'opacity-50 cursor-not-allowed'
          )}
        >
          <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center text-purple-400 group-hover:bg-purple-500 group-hover:text-white transition-colors">
            <span className="material-symbols-outlined text-[20px]">dns</span>
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-white font-medium text-sm">Backend API</h3>
            <p className="text-slate-500 text-xs truncate">{project.backendUrl || 'Not deployed'}</p>
          </div>
          {project.backendUrl && (
            <span className="material-symbols-outlined text-[18px] text-slate-600 group-hover:text-white transition-all">arrow_forward</span>
          )}
        </a>

        <a
          href={githubUrl || '#'}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            'group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-glass-dark p-4 transition-all',
            githubUrl ? 'hover:border-primary/50' : 'opacity-50 cursor-not-allowed'
          )}
        >
          <div className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center text-white group-hover:bg-white group-hover:text-black transition-colors">
            <GitHubIcon size={20} />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-white font-medium text-sm">GitHub Repo</h3>
            <p className="text-slate-500 text-xs truncate">{githubUrl || 'Not configured'}</p>
          </div>
          {githubUrl && (
            <span className="material-symbols-outlined text-[18px] text-slate-600 group-hover:text-white transition-all">arrow_forward</span>
          )}
        </a>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-glass-dark rounded-xl border border-white/[0.08] p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
            <span className="material-symbols-outlined text-[20px] text-blue-400">task_alt</span>
          </div>
          <div>
            <p className="text-2xl font-bold text-white">{openTasks}</p>
            <p className="text-xs text-slate-500">Open Tasks</p>
          </div>
        </div>
        <div className="bg-glass-dark rounded-xl border border-white/[0.08] p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-red-500/10 flex items-center justify-center">
            <span className="material-symbols-outlined text-[20px] text-red-400">priority_high</span>
          </div>
          <div>
            <p className="text-2xl font-bold text-white">{criticalTasks}</p>
            <p className="text-xs text-slate-500">Critical</p>
          </div>
        </div>
        <div className="bg-glass-dark rounded-xl border border-white/[0.08] p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center">
            <span className="material-symbols-outlined text-[20px] text-green-400">check_circle</span>
          </div>
          <div>
            <p className="text-2xl font-bold text-white">{completedTasks}</p>
            <p className="text-xs text-slate-500">Completed</p>
          </div>
        </div>
        <div className="bg-glass-dark rounded-xl border border-white/[0.08] p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center">
            <span className="material-symbols-outlined text-[20px] text-purple-400">rocket_launch</span>
          </div>
          <div>
            <p className="text-2xl font-bold text-white">{project.epics.length}</p>
            <p className="text-xs text-slate-500">Epics</p>
          </div>
        </div>
      </div>

      {/* Main Content: Recent Tasks + Active Epics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Tasks */}
        <div className="bg-glass-dark rounded-xl border border-white/[0.08] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.02]">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-slate-400">task_alt</span>
              <h3 className="text-white font-medium">Tasks</h3>
              {/* Sort toggle */}
              <div className="flex items-center ml-2 bg-white/5 rounded-lg p-0.5 border border-white/[0.06]">
                <button
                  onClick={() => setTaskSort('recent')}
                  className={cn(
                    'px-2 py-0.5 text-[10px] font-medium rounded transition-all',
                    taskSort === 'recent' ? 'bg-primary text-white shadow-sm' : 'text-slate-400 hover:text-white'
                  )}
                >
                  Recent
                </button>
                <button
                  onClick={() => setTaskSort('priority')}
                  className={cn(
                    'px-2 py-0.5 text-[10px] font-medium rounded transition-all',
                    taskSort === 'priority' ? 'bg-primary text-white shadow-sm' : 'text-slate-400 hover:text-white'
                  )}
                >
                  Priority
                </button>
              </div>
            </div>
            <Link href={`/tasks?project=${params.id}`} className="text-primary hover:text-white text-xs font-medium transition-colors">
              View All
            </Link>
          </div>
          <div className="p-3 flex flex-col gap-1.5">
            {visibleTasks.length === 0 ? (
              <div className="p-4 text-center text-slate-500 text-sm">No open tasks</div>
            ) : (
              visibleTasks.map((task) => {
                const status = statusConfig[task.status] || statusConfig.backlog

                return (
                  <Link
                    key={task.id}
                    href={`/tasks?task=${task.id}`}
                    className="flex items-center gap-3 p-3 rounded-lg hover:bg-white/[0.04] transition-colors group cursor-pointer"
                  >
                    <div className={cn(
                      'w-1.5 h-8 rounded-full flex-shrink-0',
                      task.priority === 'critical' ? 'bg-red-500' :
                      task.priority === 'high' ? 'bg-orange-500' :
                      task.priority === 'medium' ? 'bg-yellow-500' : 'bg-slate-600'
                    )} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={cn('text-[10px] px-1.5 py-0.5 rounded border font-medium', status.bg, status.border, status.text)}>
                          {status.label}
                        </span>
                      </div>
                      <p className="text-sm text-slate-200 truncate group-hover:text-primary transition-colors">
                        {task.displayId && <span className="text-slate-500 font-mono text-[10px] mr-1">{task.displayId}</span>}
                        {task.title}
                      </p>
                    </div>
                    {task.assignee && (
                      <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-[9px] font-medium text-white flex-shrink-0">
                        {(task.assignee.name || '?').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <span className="material-symbols-outlined text-[16px] text-slate-600 group-hover:text-primary transition-colors opacity-0 group-hover:opacity-100">
                      arrow_forward
                    </span>
                  </Link>
                )
              })
            )}
          </div>
        </div>

        {/* Active Epics */}
        <div className="bg-glass-dark rounded-xl border border-white/[0.08] overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.02]">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-slate-400">rocket</span>
              <h3 className="text-white font-medium">Epics</h3>
            </div>
            <Link href={`/epics?project=${params.id}`} className="text-primary hover:text-white text-xs font-medium transition-colors">
              View All
            </Link>
          </div>
          <div className="p-5 flex flex-col gap-5 flex-1">
            {project.epics.length === 0 ? (
              <div className="text-center text-slate-500 text-sm py-4">No epics yet</div>
            ) : (
              project.epics.map((epic) => {
                // Count tasks for this epic from project.tasks
                const epicTasks = project.tasks.filter((t) => (t as any).epicId === epic.id)
                const epicDone = epicTasks.filter((t) => t.status === 'done').length
                const progress = epicTasks.length > 0 ? Math.round((epicDone / epicTasks.length) * 100) : 0
                const epicStatusColor = epic.status === 'completed' ? 'text-green-400' : epic.status === 'in_progress' ? 'text-primary' : 'text-slate-600'
                const epicIcon = getEpicIcon(epic.title, epic.icon)

                return (
                  <Link
                    key={epic.id}
                    href={`/tasks?epic=${epic.id}`}
                    className={cn(
                      'flex flex-col gap-1.5 p-3 -m-3 rounded-lg hover:bg-white/[0.04] transition-colors cursor-pointer group',
                      progress === 100 && 'opacity-60'
                    )}
                  >
                    <div className="flex justify-between items-end">
                      <div className="flex items-center gap-2">
                        <span className={cn('material-symbols-outlined text-[16px]', epicIcon.color)}>{epicIcon.icon}</span>
                        <span className="text-sm text-white group-hover:text-primary transition-colors">
                          {epic.displayId && <span className="text-slate-500 font-mono text-[10px] mr-1">{epic.displayId}</span>}
                          {epic.title}
                        </span>
                        <p className="text-xs text-slate-500">
                          {epicDone}/{epicTasks.length} tasks
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={cn('text-xs font-medium', epicStatusColor)}>{progress}%</span>
                        <span className="material-symbols-outlined text-[16px] text-slate-600 group-hover:text-primary transition-colors opacity-0 group-hover:opacity-100">
                          arrow_forward
                        </span>
                      </div>
                    </div>
                    <div className="w-full bg-white/5 rounded-full h-1.5">
                      <div
                        className={cn(
                          'h-1.5 rounded-full transition-all',
                          epic.status === 'completed' ? 'bg-green-500' : 'bg-primary'
                        )}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </Link>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* Project Variables */}
      <ProjectVariables projectId={project.id} projectName={project.name} />

      {/* Recent Activity */}
      {activity.length > 0 && (
        <div className="bg-glass-dark rounded-xl border border-white/[0.08] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.08] flex items-center gap-2 bg-white/[0.02]">
            <span className="material-symbols-outlined text-[20px] text-slate-400">history</span>
            <h3 className="text-white font-medium">Recent Activity</h3>
          </div>
          <div className="p-5">
            <div className="relative">
              <div className="absolute left-[15px] top-2 bottom-2 w-px bg-white/[0.06]" />
              <div className="flex flex-col gap-4">
                {activity.map((event) => (
                  <div key={event.id} className="flex items-start gap-4 relative">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 relative z-10 bg-blue-500/10">
                      <span className="material-symbols-outlined text-[16px] text-blue-400">
                        {event.action === 'task_completed' ? 'check_circle' :
                         event.action === 'project_created' ? 'add_circle' :
                         event.action === 'epic_created' ? 'rocket_launch' :
                         event.action === 'settings_updated' ? 'settings' : 'info'}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0 pt-1">
                      <p className="text-sm text-white">
                        {event.action.replace(/_/g, ' ')}
                      </p>
                      <p className="text-xs text-slate-500">
                        {event.details ? Object.values(event.details).join(' - ') : ''}
                      </p>
                    </div>
                    <span className="text-xs text-slate-600 flex-shrink-0 pt-1">{timeAgo(event.createdAt)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
