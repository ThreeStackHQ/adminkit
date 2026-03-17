'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import { getAuthToken } from '@/lib/auth'
import { useQuintContext } from '@/lib/quint-context'
import { getTaskPriorityIcon, getTaskTypeIcon } from '@/lib/icons'
import { TimeTracking } from './TimeTracking'
import { TaskBlockerSelector } from './TaskBlockerSelector'

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL || 'http://localhost:3001'

function renderCommentContent(content: string): React.ReactNode {
  const parts: React.ReactNode[] = []
  const imageRegex = /!\[([^\]]*)\]\(([^)]+)\)/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = imageRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        <span key={`text-${lastIndex}`} className="whitespace-pre-wrap">
          {content.slice(lastIndex, match.index)}
        </span>
      )
    }
    const url = match[2]
    const fullUrl = url.startsWith('/') ? `${API_BASE}${url}` : url
    parts.push(
      <img
        key={`img-${match.index}`}
        src={fullUrl}
        alt={match[1] || 'image'}
        className="max-w-full rounded-lg border border-white/[0.08] cursor-pointer my-1"
        onClick={() => window.open(fullUrl, '_blank')}
      />
    )
    lastIndex = match.index + match[0].length
  }

  if (lastIndex < content.length) {
    parts.push(
      <span key={`text-${lastIndex}`} className="whitespace-pre-wrap">
        {content.slice(lastIndex)}
      </span>
    )
  }

  return parts.length > 0 ? parts : <span className="whitespace-pre-wrap">{content}</span>
}

interface TaskComment {
  id: string
  content: string
  createdAt: string
  user: { id: string; name: string; email: string } | null
}

interface TaskBlocker {
  id: string
  taskId: string
  blockedByTaskId: string
  blockedByTask: {
    id: string
    displayId: string | null
    title: string
    status: string
  }
}

interface TaskDetail {
  id: string
  displayId: string | null
  title: string
  description: string | null
  status: string
  priority: string
  isCodeTask: boolean
  icon: string | null
  createdAt: string
  project: { id: string; name: string } | null
  epic: { id: string; title: string } | null
  assignee: { id: string; name: string; email: string } | null
  comments: TaskComment[]
}

const statusConfig: Record<string, { label: string; bg: string; text: string }> = {
  backlog: { label: 'Backlog', bg: 'bg-slate-500/10 border-slate-500/20', text: 'text-slate-400' },
  todo: { label: 'To Do', bg: 'bg-purple-500/10 border-purple-500/20', text: 'text-purple-400' },
  in_progress: { label: 'In Progress', bg: 'bg-blue-500/10 border-blue-500/20', text: 'text-blue-400' },
  review: { label: 'Review', bg: 'bg-orange-500/10 border-orange-500/20', text: 'text-orange-400' },
  done: { label: 'Done', bg: 'bg-green-500/10 border-green-500/20', text: 'text-green-400' },
  cancelled: { label: 'Cancelled', bg: 'bg-red-500/10 border-red-500/20', text: 'text-red-400' },
  archived: { label: 'Archived', bg: 'bg-zinc-500/10 border-zinc-500/20', text: 'text-zinc-500' },
}

const priorityConfig: Record<string, { label: string; text: string }> = {
  low: { label: 'Low', text: 'text-slate-400' },
  medium: { label: 'Medium', text: 'text-yellow-400' },
  high: { label: 'High', text: 'text-orange-400' },
  critical: { label: 'Critical', text: 'text-red-400' },
}

function timeAgo(dateStr: string): string {
  const now = Date.now()
  const date = new Date(dateStr).getTime()
  const diff = now - date
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export function TaskDetailPanel({
  taskId,
  onClose,
  onEdit,
}: {
  taskId: string
  onClose: () => void
  onEdit: () => void
}) {
  const [task, setTask] = useState<TaskDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [commentText, setCommentText] = useState('')
  const [posting, setPosting] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [activeTab, setActiveTab] = useState<'details' | 'time'>('details')
  const [blockers, setBlockers] = useState<TaskBlocker[]>([])
  const [showBlockerSelector, setShowBlockerSelector] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const { isOpen: quintOpen } = useQuintContext()

  useEffect(() => {
    setLoading(true)
    Promise.all([
      apiFetch<TaskDetail>(`/api/tasks/${taskId}`),
      apiFetch<TaskBlocker[]>(`/api/tasks/${taskId}/blockers`)
    ])
      .then(([taskData, blockersData]) => {
        setTask(taskData)
        setBlockers(blockersData)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [taskId])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // Scroll to bottom when comments change
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [task?.comments.length])

  async function postComment() {
    if (!commentText.trim() || !task) return
    setPosting(true)
    try {
      const newComment = await apiFetch<TaskComment>('/api/comments', {
        method: 'POST',
        body: JSON.stringify({ taskId: task.id, content: commentText.trim() }),
      })
      setTask((prev) => prev ? { ...prev, comments: [...prev.comments, newComment] } : prev)
      setCommentText('')
    } catch (err) {
      console.error('Failed to post comment:', err)
    } finally {
      setPosting(false)
    }
  }

  const uploadImage = useCallback(async (file: File) => {
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('image', file)
      const token = getAuthToken()
      const res = await fetch(`${API_BASE}/api/comments/upload`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({ error: res.statusText }))
        throw new Error(body.error || `Upload failed: ${res.status}`)
      }
      const data: { url: string } = await res.json()
      setCommentText((prev) => prev + (prev ? '\n' : '') + `![image](${data.url})`)
    } catch (err) {
      console.error('Failed to upload image:', err)
    } finally {
      setUploading(false)
    }
  }, [])

  function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const files = e.clipboardData.files
    for (let i = 0; i < files.length; i++) {
      if (files[i].type.startsWith('image/')) {
        e.preventDefault()
        uploadImage(files[i])
        return
      }
    }
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault()
    const files = e.dataTransfer.files
    for (let i = 0; i < files.length; i++) {
      if (files[i].type.startsWith('image/')) {
        uploadImage(files[i])
        return
      }
    }
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault()
  }

  function copyLink() {
    const url = `${window.location.origin}/tasks?task=${taskId}`
    navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function removeBlocker(blockerId: string) {
    try {
      await apiFetch(`/api/tasks/${taskId}/blockers/${blockerId}`, {
        method: 'DELETE',
      })
      setBlockers((prev) => prev.filter((b) => b.id !== blockerId))
    } catch (err) {
      console.error('Failed to remove blocker:', err)
    }
  }

  function refreshBlockers() {
    apiFetch<TaskBlocker[]>(`/api/tasks/${taskId}/blockers`)
      .then(setBlockers)
      .catch(console.error)
    setShowBlockerSelector(false)
  }

  const status = statusConfig[task?.status || ''] || statusConfig.backlog
  const priority = priorityConfig[task?.priority || ''] || priorityConfig.medium

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/40 z-40" onClick={onClose} />

      {/* Panel — full-screen on mobile, offset right when Quint sidebar is open */}
      <div className={cn(
        "fixed top-0 h-full w-full sm:w-[480px] sm:max-w-full bg-[#121212] border-l border-white/[0.08] z-50 flex flex-col shadow-2xl animate-slide-in transition-[right] duration-300",
        quintOpen ? 'right-80' : 'right-0'
      )}>
        {loading || !task ? (
          <div className="flex-1 flex items-center justify-center text-slate-500 text-sm">
            Loading...
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-start gap-3 shrink-0">
              <div className="flex-1 min-w-0">
                <h2 className="text-base font-semibold text-white leading-snug">
                  {task.displayId && <span className="text-slate-500 font-mono text-xs mr-1.5">{task.displayId}</span>}
                  {task.title}
                </h2>
                <div className="flex items-center gap-2 mt-1.5">
                  <span className={cn('text-[10px] px-2 py-0.5 rounded border font-medium', status.bg, status.text)}>
                    {status.label}
                  </span>
                  {(() => {
                    const prioIcon = getTaskPriorityIcon(task.priority)
                    return (
                      <span className={cn('inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border border-white/[0.06] font-medium', priority.text)}>
                        <span className={cn('material-symbols-outlined text-[10px]', prioIcon.color, prioIcon.animate && 'animate-pulse')}>
                          {prioIcon.icon}
                        </span>
                        {priority.label}
                      </span>
                    )
                  })()}
                </div>
              </div>
              <button onClick={onClose} className="text-slate-500 hover:text-white transition-colors shrink-0 mt-0.5">
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Tab bar */}
            <div className="flex border-b border-white/[0.08] shrink-0">
              <button
                onClick={() => setActiveTab('details')}
                className={cn(
                  'px-4 py-2.5 text-xs font-medium transition-colors relative',
                  activeTab === 'details'
                    ? 'text-white'
                    : 'text-slate-500 hover:text-slate-300'
                )}
              >
                Details
                {activeTab === 'details' && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
                )}
              </button>
              <button
                onClick={() => setActiveTab('time')}
                className={cn(
                  'px-4 py-2.5 text-xs font-medium transition-colors relative flex items-center gap-1.5',
                  activeTab === 'time'
                    ? 'text-white'
                    : 'text-slate-500 hover:text-slate-300'
                )}
              >
                <span className="material-symbols-outlined text-[14px]">schedule</span>
                Time
                {activeTab === 'time' && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
                )}
              </button>
            </div>

            {/* Scrollable content */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto">
              {activeTab === 'time' ? (
                <TimeTracking taskId={taskId} />
              ) : (
              <>
              {/* Metadata */}
              <div className="px-5 py-4 border-b border-white/[0.08]">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <span className="text-slate-500 text-xs">Project</span>
                    <p className="text-slate-300 text-xs mt-0.5">{task.project?.name || 'None'}</p>
                  </div>
                  <div>
                    <span className="text-slate-500 text-xs">Epic</span>
                    <p className="text-slate-300 text-xs mt-0.5">{task.epic?.title || 'None'}</p>
                  </div>
                  <div>
                    <span className="text-slate-500 text-xs">Assignee</span>
                    <p className="text-slate-300 text-xs mt-0.5">{task.assignee?.name || 'Unassigned'}</p>
                  </div>
                  <div>
                    <span className="text-slate-500 text-xs">Type</span>
                    {(() => {
                      const typeIcon = getTaskTypeIcon(task.title, task.isCodeTask, task.icon)
                      return (
                        <p className="text-slate-300 text-xs mt-0.5 flex items-center gap-1">
                          <span className={cn('material-symbols-outlined text-[12px]', typeIcon.color)}>
                            {typeIcon.icon}
                          </span>
                          {task.isCodeTask ? 'Code' : 'Non-Code'}
                        </p>
                      )
                    })()}
                  </div>
                </div>
              </div>

              {/* Description */}
              <div className="px-5 py-4 border-b border-white/[0.08]">
                <h4 className="text-xs font-medium text-slate-400 mb-2">Description</h4>
                {task.description ? (
                  <p className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">{task.description}</p>
                ) : (
                  <p className="text-sm text-slate-600 italic">No description</p>
                )}
              </div>

              {/* Blockers */}
              <div className="px-5 py-4 border-b border-white/[0.08]">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-xs font-medium text-slate-400">
                    Blocked by ({blockers.length})
                  </h4>
                  {!showBlockerSelector && (
                    <button
                      onClick={() => setShowBlockerSelector(true)}
                      className="text-xs text-blue-400 hover:text-blue-300 transition-colors flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[14px]">add</span>
                      Add blocker
                    </button>
                  )}
                </div>

                {showBlockerSelector && (
                  <TaskBlockerSelector
                    taskId={taskId}
                    onBlockerAdded={refreshBlockers}
                    onCancel={() => setShowBlockerSelector(false)}
                  />
                )}

                {!showBlockerSelector && blockers.length === 0 && (
                  <p className="text-xs text-slate-600 italic">No blockers</p>
                )}

                {!showBlockerSelector && blockers.length > 0 && (
                  <div className="flex flex-col gap-2">
                    {blockers.map((blocker) => (
                      <div
                        key={blocker.id}
                        className="bg-white/[0.03] rounded-lg p-3 border border-white/[0.06] flex items-center justify-between"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            {blocker.blockedByTask.displayId && (
                              <span className="font-mono text-[10px] text-slate-500">
                                {blocker.blockedByTask.displayId}
                              </span>
                            )}
                            <span className="text-sm text-slate-300 truncate">
                              {blocker.blockedByTask.title}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <span className={cn(
                              'text-[10px] px-2 py-0.5 rounded border font-medium',
                              blocker.blockedByTask.status === 'done'
                                ? 'bg-green-500/10 border-green-500/20 text-green-400'
                                : 'bg-slate-500/10 border-slate-500/20 text-slate-400'
                            )}>
                              {blocker.blockedByTask.status}
                            </span>
                          </div>
                        </div>
                        <button
                          onClick={() => removeBlocker(blocker.id)}
                          className="text-slate-500 hover:text-red-400 transition-colors ml-2"
                          title="Remove blocker"
                        >
                          <span className="material-symbols-outlined text-[16px]">close</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Comments */}
              <div className="px-5 py-4">
                <h4 className="text-xs font-medium text-slate-400 mb-3">
                  Comments ({task.comments.length})
                </h4>

                {task.comments.length === 0 ? (
                  <p className="text-xs text-slate-600 italic mb-4">No comments yet</p>
                ) : (
                  <div className="flex flex-col gap-3 mb-4">
                    {task.comments.map((c) => (
                      <div key={c.id} className="bg-white/[0.03] rounded-lg p-3 border border-white/[0.06]">
                        <div className="flex items-center gap-2 mb-1.5">
                          <div className="w-5 h-5 rounded-full bg-blue-600 flex items-center justify-center text-[9px] font-medium text-white">
                            {c.user?.name?.charAt(0) || '?'}
                          </div>
                          <span className="text-xs font-medium text-slate-300">{c.user?.name || 'Anonymous'}</span>
                          <span className="text-[10px] text-slate-600">{timeAgo(c.createdAt)}</span>
                        </div>
                        <div className="text-sm text-slate-400">{renderCommentContent(c.content)}</div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add comment */}
                <div
                  className="flex gap-2"
                  onDrop={handleDrop}
                  onDragOver={handleDragOver}
                >
                  <textarea
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder={uploading ? 'Uploading image...' : 'Write a comment... (paste images with Ctrl+V)'}
                    rows={2}
                    className="flex-1 bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all resize-none"
                    onPaste={handlePaste}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                        e.preventDefault()
                        postComment()
                      }
                    }}
                  />
                </div>
                {uploading && (
                  <p className="text-xs text-slate-500 mt-1">Uploading image...</p>
                )}
                <div className="flex justify-end mt-2">
                  <button
                    onClick={postComment}
                    disabled={posting || !commentText.trim()}
                    className="h-7 px-3 bg-primary hover:bg-blue-600 disabled:opacity-40 text-white rounded-lg text-xs font-medium transition-colors"
                  >
                    {posting ? 'Posting...' : 'Comment'}
                  </button>
                </div>
              </div>
              </>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-white/[0.08] flex items-center gap-2 shrink-0">
              <button
                onClick={onEdit}
                className="h-8 px-3 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">edit</span>
                Edit
              </button>
              <button
                onClick={copyLink}
                className="h-8 px-3 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">link</span>
                {copied ? 'Copied!' : 'Copy Link'}
              </button>
            </div>
          </>
        )}
      </div>
    </>
  )
}
