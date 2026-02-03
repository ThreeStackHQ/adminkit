'use client'

import { Suspense, useEffect, useState, useCallback } from 'react'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import { useAutoRefresh, triggerRefresh } from '@/lib/useAutoRefresh'

interface Idea {
  id: string
  displayId: string | null
  title: string
  description: string | null
  status: 'draft' | 'discussed' | 'approved' | 'rejected' | 'converted'
  icon: string | null
  source: string | null
  project: { id: string; name: string } | null
  author: { id: string; name: string } | null
  convertedTask: { id: string; displayId: string; title: string } | null
  convertedEpic: { id: string; displayId: string; title: string } | null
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

export default function IdeasPage() {
  return (
    <Suspense fallback={<div className="text-center py-12 text-slate-500">Loading ideas...</div>}>
      <IdeasContent />
    </Suspense>
  )
}

function IdeasContent() {
  const [ideas, setIdeas] = useState<Idea[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedStatus, setSelectedStatus] = useState('')
  const [selectedProject, setSelectedProject] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingIdea, setEditingIdea] = useState<Idea | null>(null)
  const [newIdea, setNewIdea] = useState({ title: '', description: '', projectId: '', source: '' })
  const [convertDialogOpen, setConvertDialogOpen] = useState(false)
  const [convertingIdea, setConvertingIdea] = useState<Idea | null>(null)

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
    if (searchQuery && !idea.title.toLowerCase().includes(searchQuery.toLowerCase())) return false
    return true
  })

  const handleCreateIdea = async () => {
    if (!newIdea.title || !newIdea.projectId) return
    try {
      await apiFetch('/api/quint/ideas', {
        method: 'POST',
        body: JSON.stringify(newIdea),
      })
      setNewIdea({ title: '', description: '', projectId: '', source: '' })
      setDialogOpen(false)
      loadData()
      triggerRefresh()
    } catch (err) {
      console.error('Failed to create idea:', err)
    }
  }

  const handleUpdateStatus = async (ideaId: string, status: string) => {
    try {
      await apiFetch(`/api/quint/ideas/${ideaId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      loadData()
      triggerRefresh()
    } catch (err) {
      console.error('Failed to update idea:', err)
    }
  }

  const handleConvert = async (type: 'task' | 'epic') => {
    if (!convertingIdea) return
    try {
      await apiFetch(`/api/quint/ideas/${convertingIdea.id}/convert`, {
        method: 'POST',
        body: JSON.stringify({ type }),
      })
      setConvertDialogOpen(false)
      setConvertingIdea(null)
      loadData()
      triggerRefresh()
    } catch (err) {
      console.error('Failed to convert idea:', err)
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
            Capture, discuss, and convert ideas into tasks or epics
          </p>
        </div>
        <button
          onClick={() => setDialogOpen(true)}
          className="flex items-center gap-2 h-9 px-3 sm:px-4 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-all shadow-[0_0_20px_-5px_rgba(60,131,246,0.5)]"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          <span className="hidden sm:inline">New Idea</span>
        </button>
      </header>

      {/* Filters */}
      <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[150px] max-w-xs">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-[18px]">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ideas..."
            className="w-full h-8 bg-[#1a1a1a] border border-white/[0.08] rounded-lg pl-9 pr-3 text-sm text-slate-300 placeholder-slate-500 focus:border-primary/50 focus:outline-none transition-colors"
          />
        </div>
        <select
          value={selectedProject}
          onChange={(e) => setSelectedProject(e.target.value)}
          className="h-8 bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-2.5 text-sm text-slate-300 focus:border-primary/50 focus:outline-none transition-colors"
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          className="h-8 bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-2.5 text-sm text-slate-300 focus:border-primary/50 focus:outline-none transition-colors"
        >
          <option value="">All Statuses</option>
          {Object.entries(statusConfig).map(([key, config]) => (
            <option key={key} value={key}>{config.label}</option>
          ))}
        </select>
        {(searchQuery || selectedProject || selectedStatus) && (
          <button
            onClick={() => { setSearchQuery(''); setSelectedProject(''); setSelectedStatus('') }}
            className="h-8 px-2.5 text-xs text-slate-400 hover:text-white border border-white/[0.08] rounded-lg hover:bg-white/5 transition-colors flex items-center gap-1"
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

      {/* Ideas List */}
      {loading ? (
        <div className="text-center py-12 text-slate-500">Loading ideas...</div>
      ) : filteredIdeas.length === 0 ? (
        <div className="text-center py-12 text-slate-500">
          <span className="material-symbols-outlined text-4xl mb-2 block">lightbulb</span>
          No ideas found. Create your first idea!
        </div>
      ) : (
        <div className="space-y-2">
          {filteredIdeas.map((idea) => {
            const status = statusConfig[idea.status] || statusConfig.draft
            return (
              <div
                key={idea.id}
                className="bg-[#141414] rounded-lg border border-white/[0.06] hover:border-white/[0.12] transition-all"
              >
                <div className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-mono text-slate-600">
                          {idea.displayId || idea.id.slice(0, 8)}
                        </span>
                        <span className={cn(
                          'inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border font-medium',
                          status.bg, status.border, status.text
                        )}>
                          <span className="material-symbols-outlined text-[10px]">{status.icon}</span>
                          {status.label}
                        </span>
                        {idea.source && (
                          <span className="text-[10px] text-slate-600 bg-white/5 px-1.5 py-0.5 rounded">
                            {idea.source}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-medium text-slate-200 mb-1">{idea.title}</h3>
                      {idea.description && (
                        <p className="text-xs text-slate-500 line-clamp-2">{idea.description}</p>
                      )}
                      <div className="flex items-center gap-3 mt-2 text-[10px] text-slate-600">
                        <span className="flex items-center gap-1">
                          <span className="material-symbols-outlined text-[12px]">folder</span>
                          {idea.project?.name || 'No project'}
                        </span>
                        {idea.author && (
                          <span className="flex items-center gap-1">
                            <span className="material-symbols-outlined text-[12px]">person</span>
                            {idea.author.name}
                          </span>
                        )}
                        {idea.convertedTask && (
                          <span className="flex items-center gap-1 text-green-500">
                            <span className="material-symbols-outlined text-[12px]">task_alt</span>
                            → {idea.convertedTask.displayId}
                          </span>
                        )}
                        {idea.convertedEpic && (
                          <span className="flex items-center gap-1 text-purple-500">
                            <span className="material-symbols-outlined text-[12px]">rocket_launch</span>
                            → {idea.convertedEpic.displayId}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    {idea.status !== 'converted' && (
                      <div className="flex items-center gap-1">
                        {idea.status === 'approved' && (
                          <button
                            onClick={() => { setConvertingIdea(idea); setConvertDialogOpen(true) }}
                            className="h-7 px-2 text-xs bg-purple-500/10 text-purple-400 border border-purple-500/20 rounded hover:bg-purple-500/20 transition-colors flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-[14px]">swap_horiz</span>
                            Convert
                          </button>
                        )}
                        <select
                          value={idea.status}
                          onChange={(e) => handleUpdateStatus(idea.id, e.target.value)}
                          className="h-7 bg-[#1a1a1a] border border-white/[0.08] rounded px-2 text-xs text-slate-400 focus:outline-none"
                        >
                          {Object.entries(statusConfig).filter(([k]) => k !== 'converted').map(([key, config]) => (
                            <option key={key} value={key}>{config.label}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Create Idea Dialog */}
      {dialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-[#1a1a1a] rounded-xl border border-white/[0.08] w-full max-w-md mx-4 p-6">
            <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary">lightbulb</span>
              New Idea
            </h2>
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Title *</label>
                <input
                  type="text"
                  value={newIdea.title}
                  onChange={(e) => setNewIdea({ ...newIdea, title: e.target.value })}
                  className="w-full h-9 bg-[#141414] border border-white/[0.08] rounded-lg px-3 text-sm text-white focus:border-primary/50 focus:outline-none"
                  placeholder="What's the idea?"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Description</label>
                <textarea
                  value={newIdea.description}
                  onChange={(e) => setNewIdea({ ...newIdea, description: e.target.value })}
                  className="w-full h-24 bg-[#141414] border border-white/[0.08] rounded-lg px-3 py-2 text-sm text-white focus:border-primary/50 focus:outline-none resize-none"
                  placeholder="Describe the idea in more detail..."
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Project *</label>
                <select
                  value={newIdea.projectId}
                  onChange={(e) => setNewIdea({ ...newIdea, projectId: e.target.value })}
                  className="w-full h-9 bg-[#141414] border border-white/[0.08] rounded-lg px-3 text-sm text-white focus:border-primary/50 focus:outline-none"
                >
                  <option value="">Select project...</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Source</label>
                <input
                  type="text"
                  value={newIdea.source}
                  onChange={(e) => setNewIdea({ ...newIdea, source: e.target.value })}
                  className="w-full h-9 bg-[#141414] border border-white/[0.08] rounded-lg px-3 text-sm text-white focus:border-primary/50 focus:outline-none"
                  placeholder="e.g., meeting, discord, telegram"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button
                onClick={() => setDialogOpen(false)}
                className="h-9 px-4 text-sm text-slate-400 hover:text-white border border-white/[0.08] rounded-lg hover:bg-white/5 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateIdea}
                disabled={!newIdea.title || !newIdea.projectId}
                className="h-9 px-4 text-sm bg-primary hover:bg-blue-600 text-white rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Create Idea
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Convert Dialog */}
      {convertDialogOpen && convertingIdea && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-[#1a1a1a] rounded-xl border border-white/[0.08] w-full max-w-sm mx-4 p-6">
            <h2 className="text-lg font-semibold text-white mb-2">Convert Idea</h2>
            <p className="text-sm text-slate-400 mb-4">
              Convert "{convertingIdea.title}" to:
            </p>
            <div className="space-y-2">
              <button
                onClick={() => handleConvert('task')}
                className="w-full h-12 flex items-center gap-3 px-4 bg-green-500/10 border border-green-500/20 rounded-lg text-green-400 hover:bg-green-500/20 transition-colors"
              >
                <span className="material-symbols-outlined">task_alt</span>
                <div className="text-left">
                  <div className="font-medium">Task</div>
                  <div className="text-[10px] text-green-500/70">Actionable work item</div>
                </div>
              </button>
              <button
                onClick={() => handleConvert('epic')}
                className="w-full h-12 flex items-center gap-3 px-4 bg-purple-500/10 border border-purple-500/20 rounded-lg text-purple-400 hover:bg-purple-500/20 transition-colors"
              >
                <span className="material-symbols-outlined">rocket_launch</span>
                <div className="text-left">
                  <div className="font-medium">Epic</div>
                  <div className="text-[10px] text-purple-500/70">Larger initiative with multiple tasks</div>
                </div>
              </button>
            </div>
            <button
              onClick={() => { setConvertDialogOpen(false); setConvertingIdea(null) }}
              className="w-full h-9 mt-4 text-sm text-slate-400 hover:text-white border border-white/[0.08] rounded-lg hover:bg-white/5 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
