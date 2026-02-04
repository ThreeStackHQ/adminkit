'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import { useAutoRefresh, triggerRefresh } from '@/lib/useAutoRefresh'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

interface Idea {
  id: string
  displayId: string | null
  title: string
  description: string | null
  status: 'draft' | 'discussing' | 'approved' | 'rejected' | 'on_hold'
  prdStatus: 'none' | 'draft' | 'review' | 'approved' | 'rejected' | null
  prdContent: string | null
  icon: string | null
  source: string | null
  project: { id: string; name: string } | null
  author: { id: string; name: string } | null
  createdAt: string
  updatedAt: string
}

interface DiscussionEntry {
  id: string
  content: string
  summary: string | null
  createdAt: string
  user: { id: string; name: string } | null
}

const statusConfig: Record<string, { label: string; bg: string; border: string; text: string; icon: string }> = {
  draft: { label: 'Draft', bg: 'bg-slate-500/10', border: 'border-slate-500/20', text: 'text-slate-400', icon: 'edit_note' },
  discussing: { label: 'Discussing', bg: 'bg-blue-500/10', border: 'border-blue-500/20', text: 'text-blue-400', icon: 'forum' },
  approved: { label: 'Approved', bg: 'bg-green-500/10', border: 'border-green-500/20', text: 'text-green-400', icon: 'check_circle' },
  rejected: { label: 'Rejected', bg: 'bg-red-500/10', border: 'border-red-500/20', text: 'text-red-400', icon: 'cancel' },
  on_hold: { label: 'On Hold', bg: 'bg-yellow-500/10', border: 'border-yellow-500/20', text: 'text-yellow-400', icon: 'pause_circle' },
}

const prdStatusConfig: Record<string, { label: string; bg: string; border: string; text: string; icon: string }> = {
  none: { label: 'No PRD', bg: 'bg-slate-500/10', border: 'border-slate-500/20', text: 'text-slate-500', icon: 'description' },
  draft: { label: 'PRD Draft', bg: 'bg-blue-500/10', border: 'border-blue-500/20', text: 'text-blue-400', icon: 'edit_note' },
  review: { label: 'PRD Review', bg: 'bg-orange-500/10', border: 'border-orange-500/20', text: 'text-orange-400', icon: 'rate_review' },
  approved: { label: 'PRD Approved', bg: 'bg-green-500/10', border: 'border-green-500/20', text: 'text-green-400', icon: 'check_circle' },
  rejected: { label: 'PRD Rejected', bg: 'bg-red-500/10', border: 'border-red-500/20', text: 'text-red-400', icon: 'cancel' },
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

export default function IdeaDetailPage() {
  const params = useParams()
  const router = useRouter()
  const [idea, setIdea] = useState<Idea | null>(null)
  const [discussions, setDiscussions] = useState<DiscussionEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [promoteDialogOpen, setPromoteDialogOpen] = useState(false)

  const loadIdea = useCallback(() => {
    if (!params.id) return
    Promise.all([
      apiFetch<Idea>(`/api/quint/ideas/${params.id}`),
      // Discussion log endpoint - will be implemented later
      // apiFetch<DiscussionEntry[]>(`/api/quint/ideas/${params.id}/discussions`).catch(() => []),
    ])
      .then(([i]) => {
        setIdea(i)
        // setDiscussions(d)
      })
      .catch((err) => {
        console.error('Failed to load idea:', err)
      })
      .finally(() => setLoading(false))
  }, [params.id])

  useEffect(() => { loadIdea() }, [loadIdea])
  useAutoRefresh(loadIdea)

  const handleStatusChange = async (newStatus: string) => {
    if (!idea) return
    try {
      await apiFetch(`/api/quint/ideas/${idea.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      })
      loadIdea()
      triggerRefresh()
    } catch (err) {
      console.error('Failed to update status:', err)
    }
  }

  const handlePromoteToProject = async () => {
    if (!idea) return
    try {
      // API endpoint to be implemented on backend
      await apiFetch(`/api/quint/ideas/${idea.id}/promote`, {
        method: 'POST',
      })
      setPromoteDialogOpen(false)
      // Optionally redirect to the new project page
      // router.push(`/projects/${newProjectId}`)
      triggerRefresh()
    } catch (err) {
      console.error('Failed to promote idea:', err)
      alert('Failed to promote idea to project')
    }
  }

  if (loading) {
    return <div className="text-center py-12 text-slate-500">Loading idea...</div>
  }

  if (!idea) {
    return (
      <div className="text-center py-12 text-slate-500">
        <span className="material-symbols-outlined text-4xl mb-2 block">error</span>
        Idea not found
      </div>
    )
  }

  const status = statusConfig[idea.status] || statusConfig.draft
  const prdStatus = prdStatusConfig[idea.prdStatus || 'none']
  const canPromote = idea.status === 'approved' && idea.prdStatus === 'approved'

  return (
    <div className="max-w-[1200px] mx-auto flex flex-col gap-4 sm:gap-6">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-1.5 text-sm">
        <Link href="/" className="text-slate-500 hover:text-white transition-colors">Dashboard</Link>
        <span className="material-symbols-outlined text-[16px] text-slate-600">chevron_right</span>
        <Link href="/ideas" className="text-slate-500 hover:text-white transition-colors">Ideas</Link>
        <span className="material-symbols-outlined text-[16px] text-slate-600">chevron_right</span>
        <span className="text-white font-medium bg-white/5 px-1.5 py-0.5 rounded border border-white/[0.08]">
          {idea.displayId || idea.id.slice(0, 8)}
        </span>
      </div>

      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="flex gap-4 items-start flex-1">
          <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/20 shrink-0">
            <span className="material-symbols-outlined text-[24px] text-primary">lightbulb</span>
          </div>
          <div className="flex flex-col gap-2 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-mono text-slate-600">
                {idea.displayId || idea.id.slice(0, 8)}
              </span>
              <span className={cn(
                'inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded border font-medium',
                status.bg, status.border, status.text
              )}>
                <span className="material-symbols-outlined text-[12px]">{status.icon}</span>
                {status.label}
              </span>
              <span className={cn(
                'inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded border font-medium',
                prdStatus.bg, prdStatus.border, prdStatus.text
              )}>
                <span className="material-symbols-outlined text-[12px]">{prdStatus.icon}</span>
                {prdStatus.label}
              </span>
              {idea.source && (
                <span className="text-[11px] text-slate-600 bg-white/5 px-2 py-1 rounded border border-white/[0.06]">
                  {idea.source}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white">{idea.title}</h1>
            {idea.description && (
              <p className="text-sm text-slate-400">{idea.description}</p>
            )}
            <div className="flex items-center gap-4 text-xs text-slate-600 mt-1">
              <span className="flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">folder</span>
                {idea.project?.name || 'No project'}
              </span>
              {idea.author && (
                <span className="flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">person</span>
                  {idea.author.name}
                </span>
              )}
              <span className="flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">schedule</span>
                Created {timeAgo(idea.createdAt)}
              </span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {canPromote && (
            <button
              onClick={() => setPromoteDialogOpen(true)}
              className="flex items-center gap-2 h-9 px-4 bg-purple-500/10 border border-purple-500/20 text-purple-400 rounded-lg text-sm font-medium hover:bg-purple-500/20 transition-all"
            >
              <span className="material-symbols-outlined text-[18px]">rocket_launch</span>
              Promote to Project
            </button>
          )}
          <select
            value={idea.status}
            onChange={(e) => handleStatusChange(e.target.value)}
            className="h-9 bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-3 text-sm text-slate-300 focus:border-primary/50 focus:outline-none transition-colors"
          >
            {Object.entries(statusConfig).map(([key, config]) => (
              <option key={key} value={key}>{config.label}</option>
            ))}
          </select>
        </div>
      </header>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* PRD Content */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-glass-dark rounded-xl border border-white/[0.08] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.02]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-slate-400">description</span>
                <h3 className="text-white font-medium">Product Requirements Document</h3>
              </div>
              <span className={cn(
                'inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded border font-medium',
                prdStatus.bg, prdStatus.border, prdStatus.text
              )}>
                {prdStatus.label}
              </span>
            </div>
            <div className="p-5">
              {idea.prdContent ? (
                <div className="prose prose-invert prose-sm max-w-none">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {idea.prdContent}
                  </ReactMarkdown>
                </div>
              ) : (
                <div className="text-center py-8 text-slate-500">
                  <span className="material-symbols-outlined text-3xl mb-2 block">description</span>
                  <p className="text-sm">No PRD content yet</p>
                </div>
              )}
            </div>
          </div>

          {/* Discussion Log */}
          <div className="bg-glass-dark rounded-xl border border-white/[0.08] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.02]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-slate-400">forum</span>
                <h3 className="text-white font-medium">Discussion Log</h3>
              </div>
              <span className="text-[11px] px-2 py-1 rounded bg-blue-500/10 border border-blue-500/20 text-blue-400 font-medium">
                Coming Soon
              </span>
            </div>
            <div className="p-5">
              {discussions.length > 0 ? (
                <div className="space-y-4">
                  {discussions.map((entry) => (
                    <div key={entry.id} className="flex gap-3 p-3 rounded-lg bg-white/[0.02] border border-white/[0.06]">
                      <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-xs font-medium text-white shrink-0">
                        {entry.user?.name.charAt(0) || '?'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-sm font-medium text-white">{entry.user?.name || 'Unknown'}</span>
                          <span className="text-[10px] text-slate-600">{timeAgo(entry.createdAt)}</span>
                        </div>
                        {entry.summary ? (
                          <p className="text-sm text-slate-300">{entry.summary}</p>
                        ) : (
                          <p className="text-sm text-slate-400">{entry.content}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-slate-500">
                  <span className="material-symbols-outlined text-3xl mb-2 block">chat_bubble</span>
                  <p className="text-sm">Discussion summaries will appear here</p>
                  <p className="text-xs text-slate-600 mt-1">Feature coming soon</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sidebar - Metadata & History */}
        <div className="space-y-4">
          {/* Metadata */}
          <div className="bg-glass-dark rounded-xl border border-white/[0.08] overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.08] bg-white/[0.02]">
              <h3 className="text-sm font-medium text-white">Details</h3>
            </div>
            <div className="p-4 space-y-3 text-sm">
              <div>
                <p className="text-slate-500 text-xs mb-1">Project</p>
                {idea.project ? (
                  <Link 
                    href={`/projects/${idea.project.id}`}
                    className="text-slate-200 hover:text-primary transition-colors flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[14px]">folder</span>
                    {idea.project.name}
                  </Link>
                ) : (
                  <p className="text-slate-400">No project</p>
                )}
              </div>
              <div>
                <p className="text-slate-500 text-xs mb-1">Author</p>
                <div className="flex items-center gap-2">
                  {idea.author ? (
                    <>
                      <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-[10px] font-medium text-white">
                        {idea.author.name.charAt(0)}
                      </div>
                      <span className="text-slate-200">{idea.author.name}</span>
                    </>
                  ) : (
                    <span className="text-slate-400">Unknown</span>
                  )}
                </div>
              </div>
              <div>
                <p className="text-slate-500 text-xs mb-1">Status</p>
                <span className={cn(
                  'inline-flex items-center gap-1 text-xs px-2 py-1 rounded border font-medium',
                  status.bg, status.border, status.text
                )}>
                  <span className="material-symbols-outlined text-[12px]">{status.icon}</span>
                  {status.label}
                </span>
              </div>
              <div>
                <p className="text-slate-500 text-xs mb-1">PRD Status</p>
                <span className={cn(
                  'inline-flex items-center gap-1 text-xs px-2 py-1 rounded border font-medium',
                  prdStatus.bg, prdStatus.border, prdStatus.text
                )}>
                  <span className="material-symbols-outlined text-[12px]">{prdStatus.icon}</span>
                  {prdStatus.label}
                </span>
              </div>
              <div>
                <p className="text-slate-500 text-xs mb-1">Created</p>
                <p className="text-slate-200">{new Date(idea.createdAt).toLocaleDateString()}</p>
                <p className="text-slate-600 text-[10px]">{timeAgo(idea.createdAt)}</p>
              </div>
              <div>
                <p className="text-slate-500 text-xs mb-1">Last Updated</p>
                <p className="text-slate-200">{new Date(idea.updatedAt).toLocaleDateString()}</p>
                <p className="text-slate-600 text-[10px]">{timeAgo(idea.updatedAt)}</p>
              </div>
            </div>
          </div>

          {/* Promotion Info */}
          {canPromote && (
            <div className="bg-purple-500/10 border border-purple-500/20 rounded-xl p-4">
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-purple-400 text-[20px]">rocket_launch</span>
                <div className="flex-1">
                  <h4 className="text-sm font-medium text-purple-300 mb-1">Ready to Promote</h4>
                  <p className="text-xs text-purple-400/80 mb-3">
                    This idea has been approved and has an approved PRD. You can now promote it to a project.
                  </p>
                  <button
                    onClick={() => setPromoteDialogOpen(true)}
                    className="w-full h-8 px-3 bg-purple-500/20 border border-purple-500/30 text-purple-300 rounded-lg text-xs font-medium hover:bg-purple-500/30 transition-all"
                  >
                    Promote to Project
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Promote Confirmation Dialog */}
      {promoteDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-[#1a1a1a] rounded-xl border border-white/[0.08] w-full max-w-md mx-4 p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center">
                <span className="material-symbols-outlined text-purple-400 text-[20px]">rocket_launch</span>
              </div>
              <h2 className="text-lg font-semibold text-white">Promote to Project</h2>
            </div>
            <p className="text-sm text-slate-400 mb-2">
              Are you sure you want to promote <strong className="text-white">"{idea.title}"</strong> to a project?
            </p>
            <p className="text-xs text-slate-500 mb-6">
              This will create a new project based on this idea and its PRD. The idea status will be updated accordingly.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setPromoteDialogOpen(false)}
                className="h-9 px-4 text-sm text-slate-400 hover:text-white border border-white/[0.08] rounded-lg hover:bg-white/5 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handlePromoteToProject}
                className="h-9 px-4 text-sm bg-purple-500 hover:bg-purple-600 text-white rounded-lg transition-colors flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-[16px]">rocket_launch</span>
                Promote
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
