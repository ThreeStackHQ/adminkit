'use client'

import { useState, useEffect, useCallback } from 'react'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import { formatDistanceToNow } from 'date-fns'

// ---------- Types ----------

interface ReleaseItem {
  id: string
  releaseId: string
  type: 'task' | 'pr' | 'fix' | 'other'
  title: string
  description: string | null
  taskId: string | null
  prNumber: number | null
  prUrl: string | null
  commitSha: string | null
}

interface Release {
  id: string
  projectId: string
  version: string
  title: string | null
  changelog: string | null
  tagName: string | null
  isDraft: boolean
  isPrerelease: boolean
  deployedStaging: boolean
  deployedStagingAt: string | null
  deployedProduction: boolean
  deployedProductionAt: string | null
  publishedAt: string | null
  createdAt: string
  project: { id: string; name: string }
  items: ReleaseItem[]
  createdByUser?: { id: string; name: string } | null
}

interface ReleasesResponse {
  releases: Release[]
  total: number
}

interface Project {
  id: string
  name: string
}

// ---------- Item Type Config ----------

const itemTypeConfig: Record<string, { emoji: string; label: string; color: string }> = {
  task: { emoji: '🎯', label: 'Task', color: 'text-blue-400' },
  pr: { emoji: '🔀', label: 'PR', color: 'text-purple-400' },
  fix: { emoji: '🐛', label: 'Fix', color: 'text-red-400' },
  other: { emoji: '📦', label: 'Other', color: 'text-slate-400' },
}

// ---------- Components ----------

function DeployBadge({ deployed, label, timestamp }: { deployed: boolean; label: string; timestamp: string | null }) {
  return (
    <div className={cn(
      'flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border font-medium',
      deployed
        ? 'bg-green-500/10 border-green-500/20 text-green-400'
        : 'bg-zinc-500/10 border-zinc-500/20 text-zinc-500'
    )}>
      <span>{deployed ? '✅' : '❌'}</span>
      <span>{label}</span>
      {deployed && timestamp && (
        <span className="text-[10px] opacity-70">
          ({formatDistanceToNow(new Date(timestamp), { addSuffix: true })})
        </span>
      )}
    </div>
  )
}

function ReleaseCard({
  release,
  isExpanded,
  onToggle,
  onPublish,
}: {
  release: Release
  isExpanded: boolean
  onToggle: () => void
  onPublish: (id: string) => void
}) {
  const tasks = release.items.filter(i => i.type === 'task')
  const prs = release.items.filter(i => i.type === 'pr')
  const fixes = release.items.filter(i => i.type === 'fix')
  const others = release.items.filter(i => i.type === 'other')

  return (
    <div className={cn(
      'bg-[#141414] border rounded-xl transition-all',
      isExpanded ? 'border-white/[0.15] shadow-lg shadow-black/20' : 'border-white/[0.08] hover:border-white/[0.12]'
    )}>
      {/* Card header */}
      <button
        onClick={onToggle}
        className="w-full text-left px-3 py-3 sm:px-5 sm:py-4 flex items-start sm:items-center gap-2 sm:gap-4 flex-wrap sm:flex-nowrap"
      >
        {/* Expand icon */}
        <span className={cn(
          'material-symbols-outlined text-[18px] text-slate-500 transition-transform mt-1 sm:mt-0 shrink-0',
          isExpanded && 'rotate-90'
        )}>
          chevron_right
        </span>

        {/* Version badge */}
        <span className="inline-flex items-center gap-1.5 px-2 sm:px-3 py-1 rounded-lg bg-primary/10 border border-primary/20 text-primary font-mono font-bold text-sm shrink-0">
          <span className="material-symbols-outlined text-[16px]">sell</span>
          {release.version}
        </span>

        {/* Title + meta */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-sm text-slate-200 truncate">
              {release.title || release.version}
            </span>
            {release.isDraft && (
              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 font-medium shrink-0">
                Draft
              </span>
            )}
            {release.isPrerelease && (
              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-400 border border-orange-500/20 font-medium shrink-0">
                Pre-release
              </span>
            )}
            {release.items.length > 0 && (
              <span className="text-[10px] text-slate-500">
                {release.items.length} item{release.items.length !== 1 ? 's' : ''}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">folder</span>
              {release.project.name}
            </span>
            {release.publishedAt ? (
              <span>Published {formatDistanceToNow(new Date(release.publishedAt), { addSuffix: true })}</span>
            ) : (
              <span>Created {formatDistanceToNow(new Date(release.createdAt), { addSuffix: true })}</span>
            )}
            {release.createdByUser && (
              <>
                <span>·</span>
                <span>by {release.createdByUser.name}</span>
              </>
            )}
          </div>
        </div>

        {/* Deploy status badges */}
        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto mt-2 sm:mt-0 ml-7 sm:ml-0">
          <DeployBadge deployed={release.deployedStaging} label="Staging" timestamp={release.deployedStagingAt} />
          <DeployBadge deployed={release.deployedProduction} label="Prod" timestamp={release.deployedProductionAt} />
        </div>
      </button>

      {/* Expanded content */}
      {isExpanded && (
        <div className="border-t border-white/[0.06]">
          {/* Changelog */}
          {release.changelog && (
            <div className="px-5 py-4 border-b border-white/[0.06]">
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Changelog</h4>
              <div className="bg-black/30 rounded-lg p-4 text-sm text-slate-300 leading-relaxed whitespace-pre-wrap max-h-48 overflow-y-auto">
                {release.changelog}
              </div>
            </div>
          )}

          {/* Release items */}
          {release.items.length > 0 && (
            <div className="px-5 py-4 border-b border-white/[0.06]">
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Release Items</h4>
              <div className="space-y-3">
                {/* Tasks */}
                {tasks.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-xs text-blue-400 font-medium mb-1.5">
                      <span>🎯</span> Tasks ({tasks.length})
                    </div>
                    <div className="space-y-1 ml-5">
                      {tasks.map(item => (
                        <div key={item.id} className="flex items-center gap-2 text-sm">
                          {item.taskId ? (
                            <a
                              href={`/tasks?task=${item.taskId}`}
                              className="text-primary hover:text-blue-400 font-mono text-xs transition-colors"
                            >
                              {item.title}
                            </a>
                          ) : (
                            <span className="text-slate-300">{item.title}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* PRs */}
                {prs.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-xs text-purple-400 font-medium mb-1.5">
                      <span>🔀</span> Pull Requests ({prs.length})
                    </div>
                    <div className="space-y-1 ml-5">
                      {prs.map(item => (
                        <div key={item.id} className="flex items-center gap-2 text-sm">
                          {item.prUrl ? (
                            <a
                              href={item.prUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:text-blue-400 transition-colors flex items-center gap-1"
                            >
                              {item.prNumber ? `#${item.prNumber}` : ''} {item.title}
                              <span className="material-symbols-outlined text-[12px]">open_in_new</span>
                            </a>
                          ) : (
                            <span className="text-slate-300">
                              {item.prNumber ? `#${item.prNumber} ` : ''}{item.title}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Fixes */}
                {fixes.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-xs text-red-400 font-medium mb-1.5">
                      <span>🐛</span> Bug Fixes ({fixes.length})
                    </div>
                    <div className="space-y-1 ml-5">
                      {fixes.map(item => (
                        <div key={item.id} className="text-sm text-slate-300">
                          {item.title}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Other */}
                {others.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium mb-1.5">
                      <span>📦</span> Other ({others.length})
                    </div>
                    <div className="space-y-1 ml-5">
                      {others.map(item => (
                        <div key={item.id} className="text-sm text-slate-300">
                          {item.title}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Actions bar */}
          <div className="px-5 py-3 flex items-center gap-2 bg-white/[0.02]">
            {!release.publishedAt && (
              <button
                onClick={(e) => { e.stopPropagation(); onPublish(release.id) }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all bg-green-500/10 hover:bg-green-500/20 text-green-400 border-green-500/20"
              >
                <span className="material-symbols-outlined text-[16px]">rocket_launch</span>
                Publish to GitHub
              </button>
            )}
            {release.tagName && (
              <span className="flex items-center gap-1 text-xs text-slate-500 ml-auto">
                <span className="material-symbols-outlined text-[14px]">sell</span>
                Tag: <span className="font-mono">{release.tagName}</span>
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function CreateReleaseDialog({
  open,
  onClose,
  onSaved,
  projects,
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
  projects: Project[]
}) {
  const [projectId, setProjectId] = useState('')
  const [version, setVersion] = useState('')
  const [title, setTitle] = useState('')
  const [changelog, setChangelog] = useState('')
  const [tagName, setTagName] = useState('')
  const [isDraft, setIsDraft] = useState(true)
  const [isPrerelease, setIsPrerelease] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const resetForm = () => {
    setProjectId('')
    setVersion('')
    setTitle('')
    setChangelog('')
    setTagName('')
    setIsDraft(true)
    setIsPrerelease(false)
    setError(null)
  }

  const handleSave = async () => {
    if (!projectId || !version) {
      setError('Project and version are required')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await apiFetch('/api/releases', {
        method: 'POST',
        body: JSON.stringify({
          projectId,
          version,
          title: title || undefined,
          changelog: changelog || undefined,
          tagName: tagName || version,
          isDraft,
          isPrerelease,
        }),
      })
      resetForm()
      onSaved()
      onClose()
    } catch (err: any) {
      setError(err.message || 'Failed to create release')
    } finally {
      setSaving(false)
    }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-[#1a1a1a] border border-white/[0.1] rounded-t-xl sm:rounded-xl p-4 sm:p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-4 sm:mb-6">
          <span className="material-symbols-outlined text-primary text-[24px]">new_releases</span>
          <h3 className="text-white font-semibold text-base sm:text-lg">New Release</h3>
        </div>

        {error && (
          <div className="mb-4 px-4 py-2 rounded-lg text-sm bg-red-500/10 border border-red-500/20 text-red-400 flex items-center gap-2">
            <span className="material-symbols-outlined text-[16px]">error</span>
            {error}
          </div>
        )}

        <div className="space-y-4">
          {/* Project */}
          <label className="block">
            <span className="text-sm text-slate-400 mb-1 block">Project *</span>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full h-10 bg-black/30 border border-white/[0.08] rounded-lg px-3 text-sm text-white focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
            >
              <option value="" className="bg-[#1a1a1a]">Select a project...</option>
              {projects.map(p => (
                <option key={p.id} value={p.id} className="bg-[#1a1a1a]">{p.name}</option>
              ))}
            </select>
          </label>

          {/* Version + Tag */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-sm text-slate-400 mb-1 block">Version *</span>
              <input
                type="text"
                value={version}
                onChange={(e) => {
                  setVersion(e.target.value)
                  if (!tagName || tagName === version) setTagName(e.target.value)
                }}
                placeholder="v1.0.0"
                className="w-full h-10 bg-black/30 border border-white/[0.08] rounded-lg px-3 text-sm text-white font-mono placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
              />
            </label>
            <label className="block">
              <span className="text-sm text-slate-400 mb-1 block">Tag Name</span>
              <input
                type="text"
                value={tagName}
                onChange={(e) => setTagName(e.target.value)}
                placeholder="v1.0.0"
                className="w-full h-10 bg-black/30 border border-white/[0.08] rounded-lg px-3 text-sm text-white font-mono placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
              />
            </label>
          </div>

          {/* Title */}
          <label className="block">
            <span className="text-sm text-slate-400 mb-1 block">Title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Release title (optional)"
              className="w-full h-10 bg-black/30 border border-white/[0.08] rounded-lg px-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
            />
          </label>

          {/* Changelog */}
          <label className="block">
            <span className="text-sm text-slate-400 mb-1 block">Changelog</span>
            <textarea
              value={changelog}
              onChange={(e) => setChangelog(e.target.value)}
              placeholder="What changed in this release..."
              rows={4}
              className="w-full bg-black/30 border border-white/[0.08] rounded-lg p-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-primary resize-none transition-colors"
            />
          </label>

          {/* Checkboxes */}
          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isDraft}
                onChange={(e) => setIsDraft(e.target.checked)}
                className="w-4 h-4 rounded border-white/20 bg-white/5 accent-primary"
              />
              <span className="text-sm text-slate-300">Draft</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isPrerelease}
                onChange={(e) => setIsPrerelease(e.target.checked)}
                className="w-4 h-4 rounded border-white/20 bg-white/5 accent-primary"
              />
              <span className="text-sm text-slate-300">Pre-release</span>
            </label>
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-3 mt-6">
          <button
            onClick={() => { resetForm(); onClose() }}
            className="px-4 py-2 rounded-lg text-sm text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !projectId || !version}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-primary hover:bg-blue-600 text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving ? 'Creating...' : 'Create Release'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ---------- Main Page ----------

export default function ReleasesPage() {
  const [releases, setReleases] = useState<Release[]>([])
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [publishingId, setPublishingId] = useState<string | null>(null)
  const [actionResult, setActionResult] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  // Filters
  const [selectedProject, setSelectedProject] = useState('')
  const [projects, setProjects] = useState<Project[]>([])

  const loadProjects = useCallback(async () => {
    try {
      const data = await apiFetch<any>('/api/projects')
      const list = Array.isArray(data) ? data : (data.projects || [])
      setProjects(list)
    } catch {
      // ignore
    }
  }, [])

  const loadReleases = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' })
      if (selectedProject) params.set('projectId', selectedProject)

      const data = await apiFetch<ReleasesResponse>(`/api/releases?${params}`)
      setReleases(data.releases)
      setTotal(data.total)
    } catch (error) {
      console.error('Failed to load releases:', error)
    } finally {
      setLoading(false)
    }
  }, [page, selectedProject])

  useEffect(() => {
    loadProjects()
  }, [loadProjects])

  useEffect(() => {
    setLoading(true)
    loadReleases()
  }, [loadReleases])

  const handlePublish = async (releaseId: string) => {
    setPublishingId(releaseId)
    setActionResult(null)
    try {
      await apiFetch(`/api/releases/${releaseId}/publish`, { method: 'POST' })
      setActionResult({ type: 'success', message: 'Release published to GitHub!' })
      loadReleases()
    } catch (err: any) {
      setActionResult({ type: 'error', message: err.message || 'Publish failed' })
    } finally {
      setPublishingId(null)
    }
  }

  const totalPages = Math.ceil(total / 20)

  return (
    <div className="flex flex-col gap-4 sm:gap-6 h-full overflow-y-auto px-4 py-3 sm:px-6 sm:py-4">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="material-symbols-outlined text-primary text-[24px] sm:text-[28px]">sell</span>
            <h1 className="text-xl sm:text-2xl font-bold text-white">Releases</h1>
          </div>
          <p className="text-sm text-slate-400">
            Track versions, changelogs and deployment status
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 h-9 px-4 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-all shadow-[0_0_20px_-5px_rgba(60,131,246,0.5)]"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          New Release
        </button>
      </header>

      {/* Action result toast */}
      {actionResult && (
        <div className={cn(
          'px-4 py-2 rounded-lg text-sm flex items-center gap-2 border',
          actionResult.type === 'success'
            ? 'bg-green-500/10 border-green-500/20 text-green-400'
            : 'bg-red-500/10 border-red-500/20 text-red-400'
        )}>
          <span className="material-symbols-outlined text-[16px]">
            {actionResult.type === 'success' ? 'check_circle' : 'error'}
          </span>
          {actionResult.message}
          <button
            onClick={() => setActionResult(null)}
            className="ml-auto text-slate-500 hover:text-white"
          >
            <span className="material-symbols-outlined text-[14px]">close</span>
          </button>
        </div>
      )}

      {/* Filters Row */}
      <div className="flex items-center gap-3 flex-wrap">
        {/* Project filter */}
        <select
          value={selectedProject}
          onChange={(e) => { setSelectedProject(e.target.value); setPage(1) }}
          className="h-9 bg-[#1a1a1a] border border-white/[0.08] rounded-xl px-3 text-sm text-slate-300 focus:border-primary/50 focus:outline-none transition-colors"
        >
          <option value="" className="bg-[#1a1a1a] text-slate-300">All Projects</option>
          {projects.map(p => (
            <option key={p.id} value={p.id} className="bg-[#1a1a1a] text-slate-300">
              {p.name}
            </option>
          ))}
        </select>

        {/* Result count */}
        <span className="text-xs text-slate-500 ml-auto">
          {total} release{total !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Releases List */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-slate-500">Loading releases...</span>
        </div>
      ) : releases.length === 0 ? (
        <div className="text-center py-16 text-slate-500">
          <div className="flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-[48px] text-slate-600">sell</span>
            <div>
              <p className="text-lg font-medium text-white">No releases yet</p>
              <p className="text-sm">Create your first release to start tracking versions.</p>
            </div>
            <button
              onClick={() => setShowCreate(true)}
              className="mt-3 flex items-center gap-2 px-4 py-2 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-all"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              Create Release
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 pb-4">
          {releases.map(release => (
            <ReleaseCard
              key={release.id}
              release={release}
              isExpanded={expandedId === release.id}
              onToggle={() => setExpandedId(expandedId === release.id ? null : release.id)}
              onPublish={handlePublish}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pb-8">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-4 py-2 rounded-xl text-sm font-medium bg-white/5 border border-white/[0.08] text-slate-300 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            ← Previous
          </button>
          <span className="text-sm text-slate-400 px-4">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="px-4 py-2 rounded-xl text-sm font-medium bg-white/5 border border-white/[0.08] text-slate-300 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            Next →
          </button>
        </div>
      )}

      {/* Create Release Dialog */}
      <CreateReleaseDialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onSaved={loadReleases}
        projects={projects}
      />
    </div>
  )
}
