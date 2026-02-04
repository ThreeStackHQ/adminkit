'use client'

import { Suspense, useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import { useAutoRefresh, triggerRefresh } from '@/lib/useAutoRefresh'

interface Idea {
  id: string
  displayId: string | null
  title: string
  description: string | null
  status: 'draft' | 'discussed' | 'approved' | 'rejected' | 'converted'
  prd: string | null
  prdStatus: string | null
  project: { id: string; name: string } | null
  createdAt: string
}

interface Project {
  id: string
  name: string
}

const statusConfig: Record<string, { label: string; bg: string; border: string; text: string; icon: string }> = {
  draft: { label: 'Draft', bg: 'bg-slate-500/10', border: 'border-slate-500/20', text: 'text-slate-400', icon: 'edit_note' },
  discussed: { label: 'Discussed', bg: 'bg-blue-500/10', border: 'border-blue-500/20', text: 'text-blue-400', icon: 'forum' },
  approved: { label: 'Approved', bg: 'bg-green-500/10', border: 'border-green-500/20', text: 'text-green-400', icon: 'check_circle' },
  rejected: { label: 'Rejected', bg: 'bg-red-500/10', border: 'border-red-500/20', text: 'text-red-400', icon: 'cancel' },
  converted: { label: 'Converted', bg: 'bg-purple-500/10', border: 'border-purple-500/20', text: 'text-purple-400', icon: 'swap_horiz' },
}

const prdStatusConfig: Record<string, { label: string; bg: string; border: string; text: string }> = {
  pending: { label: 'Pending', bg: 'bg-slate-500/10', border: 'border-slate-500/20', text: 'text-slate-400' },
  approved: { label: 'PRD Approved', bg: 'bg-green-500/10', border: 'border-green-500/20', text: 'text-green-400' },
  rejected: { label: 'PRD Rejected', bg: 'bg-red-500/10', border: 'border-red-500/20', text: 'text-red-400' },
}

export default function IdeasPage() {
  return (
    <Suspense fallback={<div className="text-center py-12 text-slate-500">Loading ideas...</div>}>
      <IdeasContent />
    </Suspense>
  )
}

function IdeasContent() {
  const router = useRouter()
  const [ideas, setIdeas] = useState<Idea[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedStatus, setSelectedStatus] = useState('')
  const [selectedProject, setSelectedProject] = useState('')

  const loadData = useCallback(() => {
    Promise.all([
      apiFetch<Idea[]>('/api/quint/ideas'),
      apiFetch<Project[]>('/api/projects'),
    ])
      .then(([i, p]) => {
        setIdeas(i)
        setProjects(p)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { loadData() }, [loadData])
  useAutoRefresh(loadData)

  const filteredIdeas = ideas.filter((idea) => {
    if (selectedStatus && idea.status !== selectedStatus) return false
    if (selectedProject && idea.project?.id !== selectedProject) return false
    return true
  })

  const handleStatusChange = async (ideaId: string, newStatus: string) => {
    try {
      await apiFetch(`/api/quint/ideas/${ideaId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      })
      loadData()
      triggerRefresh()
    } catch (err) {
      console.error('Failed to update idea status:', err)
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-3 sm:gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
            <span className="material-symbols-outlined text-primary">lightbulb</span>
            Ideas
          </h1>
          <p className="text-sm text-slate-400">
            Browse and manage product ideas
          </p>
        </div>
      </header>

      {/* Filters */}
      <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
        <select
          value={selectedProject}
          onChange={(e) => setSelectedProject(e.target.value)}
          className="h-9 bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-3 text-sm text-slate-300 focus:border-primary/50 focus:outline-none transition-colors"
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          className="h-9 bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-3 text-sm text-slate-300 focus:border-primary/50 focus:outline-none transition-colors"
        >
          <option value="">All Statuses</option>
          {Object.entries(statusConfig).map(([key, config]) => (
            <option key={key} value={key}>{config.label}</option>
          ))}
        </select>
        {(selectedProject || selectedStatus) && (
          <button
            onClick={() => { setSelectedProject(''); setSelectedStatus('') }}
            className="h-9 px-3 text-xs text-slate-400 hover:text-white border border-white/[0.08] rounded-lg hover:bg-white/5 transition-colors flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[14px]">close</span>
            Clear
          </button>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-3">
        {Object.entries(statusConfig).map(([key, config]) => {
          const count = ideas.filter((i) => i.status === key).length
          return (
            <button
              key={key}
              onClick={() => setSelectedStatus(selectedStatus === key ? '' : key)}
              className={cn(
                'flex items-center gap-2 p-3 rounded-lg border transition-all',
                selectedStatus === key
                  ? `${config.bg} ${config.border}`
                  : 'bg-white/[0.02] border-white/[0.08] hover:border-white/[0.12]'
              )}
            >
              <span className={cn('material-symbols-outlined text-[18px]', config.text)}>{config.icon}</span>
              <div className="text-left">
                <div className="text-lg font-semibold text-white">{count}</div>
                <div className="text-[10px] text-slate-500">{config.label}</div>
              </div>
            </button>
          )
        })}
      </div>

      {/* Ideas Table */}
      {loading ? (
        <div className="text-center py-12 text-slate-500">Loading ideas...</div>
      ) : filteredIdeas.length === 0 ? (
        <div className="text-center py-12 text-slate-500">
          <span className="material-symbols-outlined text-4xl mb-2 block">lightbulb</span>
          No ideas found matching your filters.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/[0.08]">
                <th className="text-left text-xs font-medium text-slate-500 uppercase tracking-wider pb-3 px-3">ID</th>
                <th className="text-left text-xs font-medium text-slate-500 uppercase tracking-wider pb-3 px-3">Title</th>
                <th className="text-left text-xs font-medium text-slate-500 uppercase tracking-wider pb-3 px-3">Status</th>
                <th className="text-left text-xs font-medium text-slate-500 uppercase tracking-wider pb-3 px-3">PRD Status</th>
                <th className="text-left text-xs font-medium text-slate-500 uppercase tracking-wider pb-3 px-3">Project</th>
              </tr>
            </thead>
            <tbody>
              {filteredIdeas.map((idea) => {
                const status = statusConfig[idea.status] || statusConfig.draft
                const prdStatus = idea.prdStatus ? prdStatusConfig[idea.prdStatus] : null
                return (
                  <tr
                    key={idea.id}
                    onClick={() => router.push(`/ideas/${idea.id}`)}
                    className="border-b border-white/[0.06] hover:bg-white/[0.02] cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-3">
                      <span className="text-xs font-mono text-slate-600">
                        {idea.displayId || idea.id.slice(0, 8)}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-col">
                        <span className="text-sm font-medium text-slate-200">{idea.title}</span>
                        {idea.description && (
                          <span className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                            {idea.description}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={idea.status}
                        onChange={(e) => handleStatusChange(idea.id, e.target.value)}
                        className="h-7 bg-[#1a1a1a] border border-white/[0.08] rounded px-2 text-xs text-slate-400 focus:outline-none hover:bg-[#222]"
                      >
                        {Object.entries(statusConfig).filter(([k]) => k !== 'converted').map(([key, config]) => (
                          <option key={key} value={key}>{config.label}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3">
                      {prdStatus ? (
                        <span className={cn(
                          'inline-flex items-center gap-1 text-[10px] px-2 py-1 rounded border font-medium',
                          prdStatus.bg, prdStatus.border, prdStatus.text
                        )}>
                          {prdStatus.label}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-600">No PRD</span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span className="text-xs text-slate-400">
                        {idea.project?.name || 'No project'}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
