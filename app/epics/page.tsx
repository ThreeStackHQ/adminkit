'use client'

import { Suspense, useEffect, useState, useCallback } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import { EpicDialog } from '@/components/epics/EpicDialog'
import { usePageContext } from '@/lib/usePageContext'
import { useAutoRefresh, triggerRefresh } from '@/lib/useAutoRefresh'
import { getEpicIcon } from '@/lib/icons'

interface EpicTask {
  id: string
  status: string
}

interface Epic {
  id: string
  displayId: string | null
  title: string
  description: string | null
  status: string
  icon: string | null
  githubMilestoneNumber: number | null
  project: {
    id: string
    name: string
    businessUnitId: string
  }
  tasks: EpicTask[]
}

interface BusinessUnit {
  id: string
  name: string
  slug: string
}

interface Project {
  id: string
  name: string
  businessUnitId: string | null
}

const statusConfig: Record<string, { label: string; bg: string; border: string; text: string; barColor: string }> = {
  planned: { label: 'Planned', bg: 'bg-slate-500/10', border: 'border-slate-500/20', text: 'text-slate-400', barColor: 'bg-slate-500' },
  in_progress: { label: 'In Progress', bg: 'bg-blue-500/10', border: 'border-blue-500/20', text: 'text-blue-400', barColor: 'bg-primary' },
  completed: { label: 'Completed', bg: 'bg-green-500/10', border: 'border-green-500/20', text: 'text-green-400', barColor: 'bg-green-500' },
  cancelled: { label: 'Cancelled', bg: 'bg-red-500/10', border: 'border-red-500/20', text: 'text-red-400', barColor: 'bg-red-500' },
}

export default function EpicsPage() {
  return (
    <Suspense fallback={<div className="text-center py-12 text-slate-500">Loading epics...</div>}>
      <EpicsContent />
    </Suspense>
  )
}

function EpicsContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [activeTab, setActiveTab] = useState('All')
  const [epics, setEpics] = useState<Epic[]>([])
  const [businessUnits, setBusinessUnits] = useState<BusinessUnit[]>([])
  const [selectedProject, setSelectedProject] = useState(searchParams.get('project') || '')
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingEpic, setEditingEpic] = useState<any>(null)
  const [projectsList, setProjectsList] = useState<Project[]>([])

  usePageContext({
    filters: {
      tab: activeTab,
      ...(selectedProject ? { project: selectedProject } : {}),
    },
    extra: { totalEpics: String(epics.length) },
  }, [activeTab, selectedProject, epics.length])

  const loadData = useCallback(() => {
    Promise.all([
      apiFetch<Epic[]>('/api/epics'),
      apiFetch<BusinessUnit[]>('/api/business-units'),
      apiFetch<Project[]>('/api/projects'),
    ])
      .then(([e, b, p]) => {
        setEpics(e)
        setBusinessUnits(b)
        setProjectsList(p)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { loadData() }, [loadData])
  useAutoRefresh(loadData)

  const buMap = Object.fromEntries(businessUnits.map((b) => [b.id, b.name]))
  const tabs = ['All', ...businessUnits.map((b) => b.name)]

  const visibleProjects =
    activeTab === 'All'
      ? projectsList
      : projectsList.filter((p) => p.businessUnitId && buMap[p.businessUnitId] === activeTab)

  const filteredEpics = epics.filter((e) => {
    if (activeTab !== 'All' && buMap[e.project.businessUnitId] !== activeTab) return false
    if (selectedProject && e.project.id !== selectedProject) return false
    return true
  })

  return (
    <div className="max-w-[1200px] mx-auto flex flex-col gap-4 sm:gap-6">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-3 sm:gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white">Epics</h1>
          <p className="text-sm text-slate-400">
            Track major features and milestones across projects
          </p>
        </div>
        <button
          onClick={() => { setEditingEpic(null); setDialogOpen(true) }}
          className="flex items-center gap-2 h-9 px-4 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-all shadow-[0_0_20px_-5px_rgba(60,131,246,0.5)]"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          New Epic
        </button>
      </header>

      {/* Tabs + Project Filter */}
      <div className="border-b border-white/[0.08]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex gap-4 sm:gap-6 overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab}
                onClick={() => { setActiveTab(tab); setSelectedProject('') }}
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
          <select
            value={selectedProject}
            onChange={(e) => setSelectedProject(e.target.value)}
            className="h-8 bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-2.5 text-sm text-slate-300 focus:border-primary/50 focus:outline-none transition-colors mb-1"
          >
            <option value="" className="bg-[#1a1a1a] text-slate-300">All Projects</option>
            {visibleProjects.map((p) => (
              <option key={p.id} value={p.id} className="bg-[#1a1a1a] text-slate-300">{p.name}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-500">Loading epics...</div>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredEpics.map((epic) => {
            const status = statusConfig[epic.status] || statusConfig.planned
            const totalTasks = epic.tasks.length
            const completedTasks = epic.tasks.filter((t) => t.status === 'done').length
            const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0

            const epicIcon = getEpicIcon(epic.title, epic.icon)

            return (
              <div
                key={epic.id}
                onClick={() => router.push(`/tasks?epic=${epic.id}`)}
                className="group bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] hover:border-primary/50 transition-all duration-200 cursor-pointer"
              >
                <div className="p-3 sm:p-5">
                  <div className="flex items-start gap-4">
                    <div className={cn('w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 border', epicIcon.bgColor, epicIcon.borderColor)}>
                      <span className={cn('material-symbols-outlined text-[20px]', epicIcon.color)}>{epicIcon.icon}</span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <h3 className="text-white font-medium leading-tight group-hover:text-primary transition-colors">
                            {epic.displayId && <span className="text-slate-500 font-mono text-xs mr-1.5">{epic.displayId}</span>}
                            {epic.title}
                          </h3>
                          <p className="text-slate-500 text-xs mt-0.5">
                            {epic.project.name}
                            <span className="text-slate-600"> - {buMap[epic.project.businessUnitId] || 'Unknown'}</span>
                            {epic.githubMilestoneNumber && (
                              <span className="text-slate-600"> - Milestone #{epic.githubMilestoneNumber}</span>
                            )}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            className={cn(
                              'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border',
                              status.bg, status.border, status.text
                            )}
                          >
                            {status.label}
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              setEditingEpic({
                                id: epic.id,
                                title: epic.title,
                                description: epic.description,
                                projectId: epic.project.id,
                                status: epic.status,
                              })
                              setDialogOpen(true)
                            }}
                            className="p-1.5 hover:bg-white/5 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                            title="Edit epic"
                          >
                            <span className="material-symbols-outlined text-[16px] text-slate-500 hover:text-white">edit</span>
                          </button>
                        </div>
                      </div>

                      {epic.description && (
                        <p className="text-slate-400 text-sm mt-2 line-clamp-1">{epic.description}</p>
                      )}

                      <div className="mt-3">
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="text-slate-500">
                            {completedTasks} of {totalTasks} tasks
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

                    <span className="material-symbols-outlined text-[20px] text-slate-600 group-hover:text-primary transition-colors self-center">
                      arrow_forward
                    </span>
                  </div>
                </div>
              </div>
            )
          })}

          {filteredEpics.length === 0 && (
            <div className="text-center py-12 bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08]">
              <span className="material-symbols-outlined text-slate-600 text-4xl mb-2">rocket_launch</span>
              <p className="text-slate-400 text-sm">No epics found</p>
            </div>
          )}
        </div>
      )}

      <EpicDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSaved={() => { loadData(); triggerRefresh() }}
        epic={editingEpic}
      />
    </div>
  )
}
