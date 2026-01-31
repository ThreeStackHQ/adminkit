'use client'

import { useState, useEffect, useCallback } from 'react'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import { formatDistanceToNow } from 'date-fns'

// ---------- Types ----------

interface Branch {
  id: string
  projectId: string
  name: string
  sha: string
  status: string
  authorGithub: string | null
  authorUserId: string | null
  isDefault: boolean
  aheadBy: number
  behindBy: number
  lastCommitMessage: string | null
  lastCommitDate: string | null
  linkedTaskId: string | null
  prNumber: number | null
  prUrl: string | null
  createdAt: string
  updatedAt: string
  project: { id: string; name: string }
  linkedTask?: { id: string; displayId: string; title: string; status: string } | null
}

interface BranchesResponse {
  branches: Branch[]
  total: number
  page: number
  totalPages: number
}

interface Project {
  id: string
  name: string
}

// ---------- Status Config ----------

const statusConfig: Record<string, { label: string; emoji: string; bg: string; border: string; text: string }> = {
  active: { label: 'Active', emoji: '🟢', bg: 'bg-green-500/10', border: 'border-green-500/20', text: 'text-green-400' },
  stale: { label: 'Stale', emoji: '⏰', bg: 'bg-amber-500/10', border: 'border-amber-500/20', text: 'text-amber-400' },
  merged: { label: 'Merged', emoji: '🔀', bg: 'bg-purple-500/10', border: 'border-purple-500/20', text: 'text-purple-400' },
  deleted: { label: 'Deleted', emoji: '🗑️', bg: 'bg-slate-500/10', border: 'border-slate-500/20', text: 'text-slate-400' },
}

const taskStatusConfig: Record<string, { bg: string; border: string; text: string }> = {
  backlog: { bg: 'bg-slate-500/10', border: 'border-slate-500/20', text: 'text-slate-400' },
  todo: { bg: 'bg-purple-500/10', border: 'border-purple-500/20', text: 'text-purple-400' },
  in_progress: { bg: 'bg-blue-500/10', border: 'border-blue-500/20', text: 'text-blue-400' },
  review: { bg: 'bg-orange-500/10', border: 'border-orange-500/20', text: 'text-orange-400' },
  done: { bg: 'bg-green-500/10', border: 'border-green-500/20', text: 'text-green-400' },
}

const filterTabs = [
  { id: 'all', label: 'All', emoji: '' },
  { id: 'active', label: 'Active', emoji: '🟢' },
  { id: 'stale', label: 'Stale', emoji: '⏰' },
  { id: 'merged', label: 'Merged', emoji: '🔀' },
]

// ---------- Helper ----------

function buildGitHubCompareUrl(branch: Branch): string | null {
  // Derive repo URL from PR URL or project name
  if (branch.prUrl) {
    const match = branch.prUrl.match(/(https:\/\/github\.com\/[^/]+\/[^/]+)/)
    if (match) return `${match[1]}/compare/${branch.name}`
  }
  return null
}

function buildGitHubNewPRUrl(branch: Branch): string | null {
  if (branch.prUrl) {
    const match = branch.prUrl.match(/(https:\/\/github\.com\/[^/]+\/[^/]+)/)
    if (match) return `${match[1]}/compare/${branch.name}?expand=1`
  }
  return null
}

// ---------- Components ----------

function StatusBadge({ status }: { status: string }) {
  const config = statusConfig[status] || statusConfig.active
  return (
    <span className={cn(
      'inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full border font-medium',
      config.bg, config.border, config.text
    )}>
      <span>{config.emoji}</span>
      <span>{config.label}</span>
    </span>
  )
}

function BranchCard({ branch }: { branch: Branch }) {
  const compareUrl = buildGitHubCompareUrl(branch)
  const newPRUrl = buildGitHubNewPRUrl(branch)
  const taskStyle = branch.linkedTask
    ? taskStatusConfig[branch.linkedTask.status] || taskStatusConfig.backlog
    : null

  return (
    <div className={cn(
      'bg-[#141414] border rounded-xl p-3 sm:p-4 transition-all hover:border-white/[0.12]',
      branch.isDefault ? 'border-primary/30' : 'border-white/[0.08]'
    )}>
      <div className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-4">
        {/* Branch info */}
        <div className="flex-1 min-w-0">
          {/* Top row: name + badges */}
          <div className="flex items-center gap-2 flex-wrap mb-2">
            {branch.isDefault && (
              <span className="material-symbols-outlined text-[16px] text-amber-400" title="Default branch">
                star
              </span>
            )}
            <span className="font-mono text-sm text-white font-medium truncate max-w-[200px] sm:max-w-[300px]" title={branch.name}>
              {branch.name}
            </span>
            <StatusBadge status={branch.status} />

            {/* Ahead / Behind */}
            {(branch.aheadBy > 0 || branch.behindBy > 0) && !branch.isDefault && (
              <div className="flex items-center gap-1.5 text-xs font-mono">
                {branch.aheadBy > 0 && (
                  <span className="text-green-400" title={`${branch.aheadBy} commits ahead`}>
                    +{branch.aheadBy}
                  </span>
                )}
                {branch.behindBy > 0 && (
                  <span className="text-red-400" title={`${branch.behindBy} commits behind`}>
                    -{branch.behindBy}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Commit message + time */}
          {branch.lastCommitMessage && (
            <p className="text-sm text-slate-400 truncate mb-2 max-w-[500px]">
              {branch.lastCommitMessage}
            </p>
          )}

          {/* Meta row */}
          <div className="flex items-center gap-3 flex-wrap text-xs text-slate-500">
            {/* Project */}
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">folder</span>
              {branch.project.name}
            </span>

            {/* Author */}
            {branch.authorGithub && (
              <span className="flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">person</span>
                {branch.authorGithub}
              </span>
            )}

            {/* Last commit date */}
            {branch.lastCommitDate && (
              <span className="flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">schedule</span>
                {formatDistanceToNow(new Date(branch.lastCommitDate), { addSuffix: true })}
              </span>
            )}

            {/* Linked task */}
            {branch.linkedTask && taskStyle && (
              <a
                href={`/tasks?task=${branch.linkedTask.id}`}
                className={cn(
                  'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-medium hover:opacity-80 transition-opacity',
                  taskStyle.bg, taskStyle.border, taskStyle.text
                )}
                title={branch.linkedTask.title}
              >
                <span className="material-symbols-outlined text-[12px]">task_alt</span>
                {branch.linkedTask.displayId}
              </a>
            )}

            {/* PR link */}
            {branch.prNumber && branch.prUrl && (
              <a
                href={branch.prUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-primary hover:text-blue-400 transition-colors"
              >
                <span className="material-symbols-outlined text-[14px]">merge</span>
                PR #{branch.prNumber}
                <span className="material-symbols-outlined text-[12px]">open_in_new</span>
              </a>
            )}
          </div>
        </div>

        {/* Quick actions */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
          {!branch.prNumber && !branch.isDefault && newPRUrl && (
            <a
              href={newPRUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all bg-primary/10 hover:bg-primary/20 text-primary border-primary/20"
              title="Create Pull Request"
            >
              <span className="material-symbols-outlined text-[16px]">add_circle</span>
              Create PR
            </a>
          )}
          {compareUrl && !branch.isDefault && (
            <a
              href={compareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all bg-white/5 hover:bg-white/10 text-slate-300 border-white/[0.08]"
              title="Compare on GitHub"
            >
              <span className="material-symbols-outlined text-[16px]">compare_arrows</span>
              Compare
            </a>
          )}
        </div>
      </div>
    </div>
  )
}

// ---------- Main Page ----------

export default function BranchesPage() {
  const [branches, setBranches] = useState<Branch[]>([])
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [syncResult, setSyncResult] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)

  // Filters
  const [activeStatus, setActiveStatus] = useState('all')
  const [selectedProject, setSelectedProject] = useState('')
  const [projects, setProjects] = useState<Project[]>([])
  const [searchQuery, setSearchQuery] = useState('')

  // Status counts
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({})

  const loadProjects = useCallback(async () => {
    try {
      const data = await apiFetch<any>('/api/projects')
      // Handle both { projects: [] } and [] response formats
      const list = Array.isArray(data) ? data : (data.projects || [])
      setProjects(list)
    } catch {
      // ignore
    }
  }, [])

  const loadBranches = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), limit: '50' })
      if (activeStatus !== 'all') params.set('status', activeStatus)
      if (selectedProject) params.set('projectId', selectedProject)

      const data = await apiFetch<BranchesResponse>(`/api/branches?${params}`)
      setBranches(data.branches)
      setTotalPages(data.totalPages)
      setTotal(data.total)
    } catch (error) {
      console.error('Failed to load branches:', error)
    } finally {
      setLoading(false)
    }
  }, [page, activeStatus, selectedProject])

  // Load counts for all statuses
  const loadCounts = useCallback(async () => {
    try {
      const statuses = ['active', 'stale', 'merged']
      const results = await Promise.all(
        statuses.map(s =>
          apiFetch<BranchesResponse>(`/api/branches?status=${s}&limit=1${selectedProject ? `&projectId=${selectedProject}` : ''}`)
            .then(d => ({ status: s, count: d.total }))
            .catch(() => ({ status: s, count: 0 }))
        )
      )
      const counts: Record<string, number> = {}
      for (const r of results) counts[r.status] = r.count
      setStatusCounts(counts)
    } catch {
      // ignore
    }
  }, [selectedProject])

  useEffect(() => {
    loadProjects()
  }, [loadProjects])

  useEffect(() => {
    setLoading(true)
    loadBranches()
    loadCounts()
  }, [loadBranches, loadCounts])

  const handleSync = async () => {
    setSyncing(true)
    setSyncResult(null)
    try {
      const body = selectedProject ? { projectId: selectedProject } : {}
      const result = await apiFetch<{ synced: number }>('/api/branches/sync', {
        method: 'POST',
        body: JSON.stringify(body),
      })
      setSyncResult({ type: 'success', message: `Synced ${result.synced} branches` })
      // Reload data
      loadBranches()
      loadCounts()
    } catch (err: any) {
      setSyncResult({ type: 'error', message: err.message || 'Sync failed' })
    } finally {
      setSyncing(false)
    }
  }

  // Client-side search filter
  const filteredBranches = searchQuery
    ? branches.filter(b =>
        b.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        b.lastCommitMessage?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        b.authorGithub?.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : branches

  return (
    <div className="flex flex-col gap-4 sm:gap-6 h-full overflow-y-auto px-4 py-3 sm:px-6 sm:py-4">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="material-symbols-outlined text-primary text-[24px] sm:text-[28px]">fork_right</span>
            <h1 className="text-xl sm:text-2xl font-bold text-white">Branches</h1>
          </div>
          <p className="text-sm text-slate-400">
            Track and manage Git branches across projects
          </p>
        </div>
        <button
          onClick={handleSync}
          disabled={syncing}
          className={cn(
            'flex items-center gap-2 h-9 px-4 rounded-lg text-sm font-medium transition-all',
            syncing
              ? 'bg-blue-600/50 text-white/70 cursor-not-allowed'
              : 'bg-primary hover:bg-blue-600 text-white shadow-[0_0_20px_-5px_rgba(60,131,246,0.5)]'
          )}
        >
          <span className={cn('material-symbols-outlined text-[18px]', syncing && 'animate-spin')}>
            {syncing ? 'progress_activity' : 'sync'}
          </span>
          {syncing ? 'Syncing...' : 'Sync All'}
        </button>
      </header>

      {/* Sync result toast */}
      {syncResult && (
        <div className={cn(
          'px-4 py-2 rounded-lg text-sm flex items-center gap-2 border',
          syncResult.type === 'success'
            ? 'bg-green-500/10 border-green-500/20 text-green-400'
            : 'bg-red-500/10 border-red-500/20 text-red-400'
        )}>
          <span className="material-symbols-outlined text-[16px]">
            {syncResult.type === 'success' ? 'check_circle' : 'error'}
          </span>
          {syncResult.message}
          <button
            onClick={() => setSyncResult(null)}
            className="ml-auto text-slate-500 hover:text-white"
          >
            <span className="material-symbols-outlined text-[14px]">close</span>
          </button>
        </div>
      )}

      {/* Filters Row */}
      <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
        {/* Status tabs */}
        <div className="flex items-center gap-1 bg-[#1a1a1a] border border-white/[0.08] rounded-xl p-1 overflow-x-auto">
          {filterTabs.map(filter => (
            <button
              key={filter.id}
              onClick={() => { setActiveStatus(filter.id); setPage(1) }}
              className={cn(
                'px-3 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-1.5',
                activeStatus === filter.id
                  ? 'bg-primary/20 text-primary border border-primary/20 shadow-[0_0_10px_rgba(60,131,246,0.15)]'
                  : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
              )}
            >
              {filter.emoji && <span>{filter.emoji}</span>}
              {filter.label}
              {filter.id !== 'all' && statusCounts[filter.id] !== undefined && (
                <span className="text-[10px] ml-1 opacity-70">
                  ({statusCounts[filter.id]})
                </span>
              )}
            </button>
          ))}
        </div>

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

        {/* Search */}
        <div className="relative flex-1 max-w-xs">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-[18px]">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search branches..."
            className="w-full h-9 bg-[#1a1a1a] border border-white/[0.08] rounded-xl pl-9 pr-3 text-sm text-slate-300 placeholder-slate-500 focus:border-primary/50 focus:outline-none transition-colors"
          />
        </div>

        {/* Result count */}
        <span className="text-xs text-slate-500 ml-auto">
          {total} branch{total !== 1 ? 'es' : ''}
        </span>
      </div>

      {/* Branch List */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-slate-500">Loading branches...</span>
        </div>
      ) : filteredBranches.length === 0 ? (
        <div className="text-center py-16 text-slate-500">
          <div className="flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-[48px] text-slate-600">fork_right</span>
            <div>
              <p className="text-lg font-medium text-white">No branches found</p>
              <p className="text-sm">
                {branches.length === 0
                  ? 'Click Sync to fetch branches from GitHub.'
                  : 'No branches match your search criteria.'}
              </p>
            </div>
            {branches.length === 0 && (
              <button
                onClick={handleSync}
                disabled={syncing}
                className="mt-3 flex items-center gap-2 px-4 py-2 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-all"
              >
                <span className="material-symbols-outlined text-[18px]">sync</span>
                Sync Now
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 pb-4">
          {filteredBranches.map(branch => (
            <BranchCard key={branch.id} branch={branch} />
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
    </div>
  )
}
