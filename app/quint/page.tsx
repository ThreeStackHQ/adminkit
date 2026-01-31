'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import { useQuintStatus, type QuintState } from '@/lib/useQuintStatus'
import { QuintAvatar } from '@/components/quint/QuintAvatar'

// ============================================
// Types
// ============================================

interface QuintTask {
  id: string
  displayId: string | null
  title: string
  description: string | null
  status: string
  priority: string
  isCodeTask: boolean
  updatedAt: string
  createdAt: string
  project: { id: string; name: string; slug: string } | null
  epic: { id: string; title: string } | null
  assignee: { id: string; name: string; email: string } | null
}

interface ActivityEntry {
  id: string
  action: string
  details: Record<string, any> | null
  createdAt: string
  user: { id: string; name: string; email: string } | null
  project: { id: string; name: string; slug: string } | null
}

interface PrReview {
  id: string
  prNumber: number
  prTitle: string
  prAuthor: string | null
  prUrl: string
  repoFullName: string
  reviewText: string
  rating: string | null
  createdAt: string
  project: { id: string; name: string } | null
}

// ============================================
// Constants
// ============================================

const QUINT_UUID = 'a831cd23-d448-4989-afed-f9b7688a2056'

interface QueueItem {
  taskId: string
  displayId?: string
  title?: string
  projectName?: string
  addedAt: string
  status: 'queued' | 'processing' | 'done' | 'failed'
  error?: string
  startedAt?: string
  finishedAt?: string
}

interface QueueState {
  items: QueueItem[]
  isProcessing: boolean
  currentTaskId: string | null
}

const statusLabels: Record<QuintState['status'], string> = {
  idle: 'Online — beschikbaar',
  thinking: 'Denkt na...',
  chatting: 'In gesprek',
  reviewing: 'Code review',
  coding: 'Aan het coderen',
  assigning: 'Taak toewijzen',
  sleeping: 'Slaapt',
}

const statusColors: Record<QuintState['status'], string> = {
  idle: 'bg-green-500',
  thinking: 'bg-purple-500',
  chatting: 'bg-green-500',
  reviewing: 'bg-amber-500',
  coding: 'bg-cyan-500',
  assigning: 'bg-blue-500',
  sleeping: 'bg-slate-600',
}

const statusBadgeStyles: Record<string, { bg: string; border: string; text: string }> = {
  backlog: { bg: 'bg-slate-500/10', border: 'border-slate-500/20', text: 'text-slate-400' },
  todo: { bg: 'bg-purple-500/10', border: 'border-purple-500/20', text: 'text-purple-400' },
  in_progress: { bg: 'bg-blue-500/10', border: 'border-blue-500/20', text: 'text-blue-400' },
  review: { bg: 'bg-orange-500/10', border: 'border-orange-500/20', text: 'text-orange-400' },
  done: { bg: 'bg-green-500/10', border: 'border-green-500/20', text: 'text-green-400' },
  cancelled: { bg: 'bg-red-500/10', border: 'border-red-500/20', text: 'text-red-400' },
}

const priorityConfig: Record<string, { label: string; bg: string; border: string; text: string }> = {
  low: { label: 'Low', bg: 'bg-slate-500/10', border: 'border-slate-500/20', text: 'text-slate-400' },
  medium: { label: 'Medium', bg: 'bg-yellow-500/10', border: 'border-yellow-500/20', text: 'text-yellow-400' },
  high: { label: 'High', bg: 'bg-orange-500/10', border: 'border-orange-500/20', text: 'text-orange-400' },
  critical: { label: 'Critical', bg: 'bg-red-500/10', border: 'border-red-500/20', text: 'text-red-400' },
}

const ratingConfig: Record<string, { emoji: string; label: string; text: string }> = {
  looks_good: { emoji: '✅', label: 'Looks good', text: 'text-green-400' },
  suggestions: { emoji: '⚠️', label: 'Suggestions', text: 'text-orange-400' },
  issues_found: { emoji: '❌', label: 'Issues found', text: 'text-red-400' },
}

const activityIcons: Record<string, { icon: string; color: string }> = {
  'quint.task.created': { icon: 'add_task', color: 'text-blue-400' },
  'quint.task.updated': { icon: 'edit', color: 'text-slate-400' },
  'quint.task.retried': { icon: 'refresh', color: 'text-amber-400' },
  'quint.task.deleted': { icon: 'delete', color: 'text-red-400' },
  'quint.epic.created': { icon: 'rocket_launch', color: 'text-purple-400' },
  'quint.epic.updated': { icon: 'edit', color: 'text-purple-400' },
  'quint.project.created': { icon: 'create_new_folder', color: 'text-green-400' },
  'quint.project.updated': { icon: 'edit', color: 'text-green-400' },
  'quint.coding.started': { icon: 'code', color: 'text-cyan-400' },
  'quint.coding.completed': { icon: 'check_circle', color: 'text-green-400' },
  'quint.coding.prompt_failed': { icon: 'error', color: 'text-red-400' },
  'quint.pr.created': { icon: 'merge', color: 'text-green-400' },
  'quint.review.posted': { icon: 'rate_review', color: 'text-amber-400' },
  'quint.variables.bundle_accessed': { icon: 'vpn_key', color: 'text-slate-400' },
}

// ============================================
// Utility Functions
// ============================================

function timeAgo(isoString: string): string {
  const diff = Date.now() - new Date(isoString).getTime()
  const seconds = Math.floor(diff / 1000)
  if (seconds < 60) return 'zojuist'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m geleden`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}u geleden`
  return `${Math.floor(hours / 24)}d geleden`
}

function formatStatusLabel(status: string): string {
  return status.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}

function formatTime(isoString: string): string {
  return new Date(isoString).toLocaleString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function isStuckTask(task: QuintTask, activities: ActivityEntry[]): boolean {
  if (task.status !== 'in_progress') return false
  const tenMinAgo = Date.now() - 10 * 60 * 1000
  const taskUpdated = new Date(task.updatedAt).getTime()
  if (taskUpdated > tenMinAgo) return false

  // Check for prompt_failed activity
  const hasFailed = activities.some(
    a => a.action === 'quint.coding.prompt_failed' &&
      a.details?.taskId === task.id
  )
  if (hasFailed) return true

  // No recent activity for in_progress task
  const recentActivity = activities.some(
    a => a.details?.taskId === task.id &&
      new Date(a.createdAt).getTime() > tenMinAgo
  )
  return !recentActivity
}

// ============================================
// Component: Failed Tasks Alert Banner
// ============================================

function FailedTasksAlert({
  tasks: stuckTasks,
  onRetry,
  onRetryAll,
  retrying,
}: {
  tasks: QuintTask[]
  onRetry: (id: string) => void
  onRetryAll: () => void
  retrying: Set<string>
}) {
  if (stuckTasks.length === 0) return null

  return (
    <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <span className="material-symbols-outlined text-red-400 text-[24px] shrink-0">warning</span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-red-400">
            {stuckTasks.length} taak{stuckTasks.length > 1 ? 'en' : ''} vastgelopen
          </p>
          <p className="text-xs text-red-400/60 truncate">
            {stuckTasks.map(t => t.displayId || t.title).join(', ')}
          </p>
        </div>
      </div>
      <button
        onClick={onRetryAll}
        disabled={retrying.size > 0}
        className="shrink-0 flex items-center gap-2 px-4 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-lg text-sm font-medium transition-all border border-red-500/30 disabled:opacity-40"
      >
        <span className={cn('material-symbols-outlined text-[16px]', retrying.size > 0 && 'animate-spin')}>
          refresh
        </span>
        Retry All
      </button>
    </div>
  )
}

// ============================================
// Component: Coding Queue
// ============================================

function CodingQueue({ queue }: { queue: QueueState }) {
  const activeItems = queue.items.filter(q => q.status === 'queued' || q.status === 'processing')
  const recentItems = queue.items.filter(q => q.status === 'done' || q.status === 'failed').slice(0, 3)

  if (activeItems.length === 0 && recentItems.length === 0) {
    return null
  }

  function getTaskLabel(item: QueueItem): string {
    if (item.displayId && item.title) return `${item.displayId} ${item.title}`
    if (item.title) return item.title
    return item.taskId.substring(0, 8)
  }

  return (
    <div className="bg-[#141414] border border-white/[0.08] rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-white/[0.08] flex items-center gap-3">
        <span className="material-symbols-outlined text-cyan-400 text-[20px]">queue</span>
        <h3 className="text-sm font-semibold text-white">Coding Queue</h3>
        {activeItems.length > 0 && (
          <span className="bg-cyan-500/10 text-cyan-400 px-1.5 py-0.5 rounded text-xs border border-cyan-500/20 font-medium">
            {activeItems.length} in queue
          </span>
        )}
      </div>
      <div className="divide-y divide-white/[0.06]">
        {activeItems.map((item, idx) => (
          <div key={item.taskId} className="flex items-center gap-3 px-4 py-3">
            <div className="shrink-0 flex items-center justify-center w-6">
              {item.status === 'processing' ? (
                <div className="size-4 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
              ) : (
                <span className="text-xs font-mono text-slate-600">#{idx + 1}</span>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-sm text-slate-200 truncate block">
                {getTaskLabel(item)}
              </span>
              <div className="flex items-center gap-2 text-[10px] text-slate-600">
                <span>{item.status === 'processing' ? `Bezig sinds ${timeAgo(item.startedAt || item.addedAt)}` : `Wacht sinds ${timeAgo(item.addedAt)}`}</span>
                {item.projectName && <><span>·</span><span>{item.projectName}</span></>}
              </div>
            </div>
            <span className={cn(
              'text-[10px] px-2 py-0.5 rounded-full border font-medium',
              item.status === 'processing'
                ? 'bg-cyan-500/10 border-cyan-500/20 text-cyan-400'
                : 'bg-white/5 border-white/10 text-slate-500'
            )}>
              {item.status === 'processing' ? '⚡ coding' : '⏳ queued'}
            </span>
          </div>
        ))}
        {recentItems.map((item) => (
          <div key={item.taskId} className="flex items-center gap-3 px-4 py-2 opacity-50">
            <div className="shrink-0 flex items-center justify-center w-6">
              <span className={cn(
                'material-symbols-outlined text-[16px]',
                item.status === 'done' ? 'text-green-400' : 'text-red-400'
              )}>
                {item.status === 'done' ? 'check_circle' : 'error'}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-sm text-slate-400 truncate block">
                {getTaskLabel(item)}
              </span>
              {item.error && (
                <span className="text-[10px] text-red-400/70 truncate block">{item.error}</span>
              )}
            </div>
            <span className="text-[10px] text-slate-600">
              {item.finishedAt ? timeAgo(item.finishedAt) : ''}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ============================================
// Component: Status Header
// ============================================

function QuintStatusHeader({ state, connected }: { state: QuintState; connected: boolean }) {
  const [elapsed, setElapsed] = useState('')

  useEffect(() => {
    const update = () => setElapsed(timeAgo(state.startedAt))
    update()
    const interval = setInterval(update, 10_000)
    return () => clearInterval(interval)
  }, [state.startedAt])

  return (
    <div className="bg-[#141414] border border-white/[0.08] rounded-xl p-5 flex items-center gap-5">
      <QuintAvatar state={state} size="md" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-3 mb-1">
          <h2 className="text-lg font-bold text-white">Quint</h2>
          <div className={cn(
            'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium',
            state.status === 'sleeping' || state.status === 'idle'
              ? 'bg-white/5 text-slate-400'
              : 'bg-white/10 text-white'
          )}>
            <span className={cn('size-2 rounded-full', statusColors[state.status])} />
            {formatStatusLabel(state.status)}
          </div>
          {!connected && (
            <span className="text-[10px] text-red-400/70 bg-red-400/10 px-1.5 py-0.5 rounded border border-red-400/20">
              offline
            </span>
          )}
        </div>
        <p className="text-sm text-slate-300 truncate">
          {state.activity || statusLabels[state.status]}
        </p>
        <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
          {state.platform && (
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">
                {state.platform === 'discord' ? 'forum' : state.platform === 'telegram' ? 'send' : state.platform === 'vscode' ? 'terminal' : 'dashboard'}
              </span>
              {state.platform}
            </span>
          )}
          {state.user && (
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">person</span>
              {state.user}
            </span>
          )}
          <span className="flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px]">schedule</span>
            {elapsed}
          </span>
        </div>
      </div>
    </div>
  )
}

// ============================================
// Component: Task Card
// ============================================

function TaskRow({
  task,
  isStuck,
  onRetry,
  onUnassign,
  retrying,
}: {
  task: QuintTask
  isStuck: boolean
  onRetry: (id: string) => void
  onUnassign: (id: string) => void
  retrying: boolean
}) {
  const statusStyle = statusBadgeStyles[task.status] || statusBadgeStyles.backlog
  const priority = priorityConfig[task.priority] || priorityConfig.medium

  return (
    <div className={cn(
      'flex items-center gap-3 px-4 py-3 transition-colors hover:bg-white/[0.02]',
      isStuck && 'bg-red-500/[0.03]'
    )}>
      {/* Status + Priority */}
      <div className="flex items-center gap-2 shrink-0">
        <span className={cn(
          'text-[10px] px-2 py-0.5 rounded-full border font-medium',
          statusStyle.bg, statusStyle.border, statusStyle.text,
        )}>
          {formatStatusLabel(task.status)}
        </span>
        <span className={cn(
          'text-[10px] px-1.5 py-0.5 rounded border font-medium',
          priority.bg, priority.border, priority.text,
        )}>
          {priority.label}
        </span>
      </div>

      {/* Task info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          {task.displayId && (
            <span className="text-[10px] font-mono text-slate-600 shrink-0">{task.displayId}</span>
          )}
          <span className={cn('text-sm text-slate-200 truncate', task.status === 'done' && 'line-through text-slate-500')}>
            {task.title}
          </span>
          {isStuck && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/10 border border-red-500/20 text-red-400 font-medium shrink-0">
              STUCK
            </span>
          )}
        </div>
        <div className="text-[10px] text-slate-600 mt-0.5">
          {task.project?.name || 'No project'}
          {task.epic && ` · ${task.epic.title}`}
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 shrink-0">
        {(task.status === 'in_progress' || task.status === 'todo') && (
          <button
            onClick={() => onRetry(task.id)}
            disabled={retrying}
            title="Retry coding"
            className={cn(
              'p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-amber-400 transition-colors disabled:opacity-40',
              retrying && 'animate-spin'
            )}
          >
            <span className="material-symbols-outlined text-[18px]">refresh</span>
          </button>
        )}
        <button
          onClick={() => onUnassign(task.id)}
          title="Unassign from Quint"
          className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-red-400 transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]">person_remove</span>
        </button>
        <a
          href={`/tasks?task=${task.id}`}
          title="View task"
          className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-primary transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]">open_in_new</span>
        </a>
      </div>
    </div>
  )
}

// ============================================
// Component: Activity Feed
// ============================================

function QuintActivityFeed({ activities, loading }: { activities: ActivityEntry[]; loading: boolean }) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-2">
        <div className="size-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span className="text-xs text-slate-500">Loading activity...</span>
      </div>
    )
  }

  if (activities.length === 0) {
    return (
      <div className="text-center py-8 text-slate-500 text-sm">
        Geen recente activiteit
      </div>
    )
  }

  return (
    <div className="divide-y divide-white/[0.06]">
      {activities.map((entry) => {
        const config = activityIcons[entry.action] || { icon: 'info', color: 'text-slate-500' }
        const action = entry.action.replace('quint.', '').replace(/\./g, ' → ')
        return (
          <div key={entry.id} className="flex items-start gap-3 px-4 py-3 hover:bg-white/[0.02] transition-colors">
            <span className={cn('material-symbols-outlined text-[18px] mt-0.5 shrink-0', config.color)}>
              {config.icon}
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-slate-300 truncate">
                {action}
              </p>
              {entry.details?.title && (
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {entry.details.title}
                </p>
              )}
              {entry.details?.taskId && !entry.details?.title && entry.details?.changes && (
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {Object.keys(entry.details.changes).join(', ')} updated
                </p>
              )}
              {entry.project && (
                <p className="text-[10px] text-slate-600 mt-0.5">{entry.project.name}</p>
              )}
            </div>
            <span className="text-[10px] text-slate-600 shrink-0 mt-0.5">
              {timeAgo(entry.createdAt)}
            </span>
          </div>
        )
      })}
    </div>
  )
}

// ============================================
// Component: PR Reviews Panel
// ============================================

function ReviewsPanel({
  reviews,
  loading,
  onReReview,
  reReviewing,
}: {
  reviews: PrReview[]
  loading: boolean
  onReReview: (review: PrReview) => void
  reReviewing: Set<string>
}) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-2">
        <div className="size-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span className="text-xs text-slate-500">Loading reviews...</span>
      </div>
    )
  }

  if (reviews.length === 0) {
    return (
      <div className="text-center py-8 text-slate-500 text-sm">
        Geen recente reviews
      </div>
    )
  }

  return (
    <div className="divide-y divide-white/[0.06]">
      {reviews.map((review) => {
        const rating = ratingConfig[review.rating || ''] || { emoji: '❓', label: 'Unknown', text: 'text-slate-400' }
        return (
          <div key={review.id} className="flex items-center gap-3 px-4 py-3 hover:bg-white/[0.02] transition-colors">
            <span className={cn('text-base shrink-0', rating.text)}>
              {rating.emoji}
            </span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-primary shrink-0">#{review.prNumber}</span>
                <span className="text-sm text-slate-200 truncate">{review.prTitle}</span>
              </div>
              <div className="flex items-center gap-2 text-[10px] text-slate-600 mt-0.5">
                <span className="font-mono">{review.repoFullName}</span>
                {review.prAuthor && (
                  <>
                    <span>·</span>
                    <span>by {review.prAuthor}</span>
                  </>
                )}
                <span>·</span>
                <span>{timeAgo(review.createdAt)}</span>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => onReReview(review)}
                disabled={reReviewing.has(review.id)}
                title="Re-review"
                className={cn(
                  'p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-primary transition-colors disabled:opacity-40',
                  reReviewing.has(review.id) && 'animate-spin'
                )}
              >
                <span className="material-symbols-outlined text-[18px]">refresh</span>
              </button>
              <a
                href={review.prUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="View on GitHub"
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-primary transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">open_in_new</span>
              </a>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ============================================
// Main Page
// ============================================

export default function QuintDashboard() {
  const { state, connected } = useQuintStatus()
  const [tasks, setTasks] = useState<QuintTask[]>([])
  const [activities, setActivities] = useState<ActivityEntry[]>([])
  const [reviews, setReviews] = useState<PrReview[]>([])
  const [tasksLoading, setTasksLoading] = useState(true)
  const [activitiesLoading, setActivitiesLoading] = useState(true)
  const [reviewsLoading, setReviewsLoading] = useState(true)
  const [retrying, setRetrying] = useState<Set<string>>(new Set())
  const [reReviewing, setReReviewing] = useState<Set<string>>(new Set())
  const [activeTab, setActiveTab] = useState<'all' | 'active' | 'done'>('all')
  const [queue, setQueue] = useState<QueueState>({ items: [], isProcessing: false, currentTaskId: null })

  // Load data
  const loadQueue = useCallback(() => {
    apiFetch<QueueState>('/api/quint/queue')
      .then(setQueue)
      .catch(console.error)
  }, [])

  const loadTasks = useCallback(() => {
    apiFetch<QuintTask[]>(`/api/quint/tasks?assigneeId=${QUINT_UUID}`)
      .then(setTasks)
      .catch(console.error)
      .finally(() => setTasksLoading(false))
  }, [])

  const loadActivities = useCallback(() => {
    apiFetch<ActivityEntry[]>('/api/quint/activity?limit=30')
      .then(setActivities)
      .catch(console.error)
      .finally(() => setActivitiesLoading(false))
  }, [])

  const loadReviews = useCallback(() => {
    apiFetch<PrReview[]>('/api/quint/reviews?limit=10')
      .then(setReviews)
      .catch(console.error)
      .finally(() => setReviewsLoading(false))
  }, [])

  useEffect(() => {
    loadTasks()
    loadActivities()
    loadReviews()
    loadQueue()
  }, [loadTasks, loadActivities, loadReviews, loadQueue])

  // Auto-refresh every 30 seconds (queue faster: 10s)
  useEffect(() => {
    const interval = setInterval(() => {
      loadTasks()
      loadActivities()
      loadReviews()
      loadQueue()
    }, 30000)
    const queueInterval = setInterval(loadQueue, 10000)
    return () => { clearInterval(interval); clearInterval(queueInterval) }
  }, [loadTasks, loadActivities, loadReviews, loadQueue])

  // Retry a task
  const handleRetry = useCallback(async (taskId: string) => {
    setRetrying(prev => new Set(prev).add(taskId))
    try {
      await apiFetch(`/api/quint/tasks/${taskId}/retry`, { method: 'POST' })
      // Reload tasks, activities and queue
      setTimeout(() => {
        loadTasks()
        loadActivities()
        loadQueue()
      }, 1000)
    } catch (err) {
      console.error('Retry failed:', err)
    } finally {
      setRetrying(prev => {
        const next = new Set(prev)
        next.delete(taskId)
        return next
      })
    }
  }, [loadTasks, loadActivities])

  // Retry all stuck tasks
  const handleRetryAll = useCallback(async () => {
    const stuckIds = tasks.filter(t => isStuckTask(t, activities)).map(t => t.id)
    for (const id of stuckIds) {
      handleRetry(id)
    }
  }, [tasks, activities, handleRetry])

  // Unassign a task
  const handleUnassign = useCallback(async (taskId: string) => {
    try {
      await apiFetch(`/api/quint/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ assigneeId: null }),
      })
      loadTasks()
    } catch (err) {
      console.error('Unassign failed:', err)
    }
  }, [loadTasks])

  // Re-review a PR
  const handleReReview = useCallback(async (review: PrReview) => {
    setReReviewing(prev => new Set(prev).add(review.id))
    try {
      const [owner, repo] = review.repoFullName.split('/')
      await apiFetch('/api/quint/reviews/trigger', {
        method: 'POST',
        body: JSON.stringify({ owner, repo, prNumber: review.prNumber }),
      })
      setTimeout(loadReviews, 3000)
    } catch (err) {
      console.error('Re-review failed:', err)
    } finally {
      setReReviewing(prev => {
        const next = new Set(prev)
        next.delete(review.id)
        return next
      })
    }
  }, [loadReviews])

  // Filter tasks based on tab
  const stuckTasks = tasks.filter(t => isStuckTask(t, activities))
  const filteredTasks = tasks.filter(t => {
    if (activeTab === 'active') return ['backlog', 'todo', 'in_progress', 'review'].includes(t.status)
    if (activeTab === 'done') return ['done', 'cancelled'].includes(t.status)
    return true
  })

  // Task stats
  const taskStats = {
    total: tasks.length,
    active: tasks.filter(t => ['in_progress', 'todo'].includes(t.status)).length,
    done: tasks.filter(t => t.status === 'done').length,
    review: tasks.filter(t => t.status === 'review').length,
  }

  return (
    <div className="flex flex-col gap-5 max-w-[1400px] mx-auto">
      {/* Page Header */}
      <header className="flex flex-wrap justify-between items-center gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-3">
            <span className="material-symbols-outlined text-primary">smart_toy</span>
            Quint Dashboard
          </h1>
          <p className="text-sm text-slate-400">
            AI team agent — taken, activiteit &amp; monitoring
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { loadTasks(); loadActivities(); loadReviews(); loadQueue() }}
            className="flex items-center gap-2 h-8 px-3 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-xs font-medium transition-all border border-white/[0.08]"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            Refresh
          </button>
        </div>
      </header>

      {/* Failed Tasks Alert */}
      <FailedTasksAlert
        tasks={stuckTasks}
        onRetry={handleRetry}
        onRetryAll={handleRetryAll}
        retrying={retrying}
      />

      {/* Status Header + Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <QuintStatusHeader state={state} connected={connected} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-[#141414] border border-white/[0.08] rounded-xl p-4 flex flex-col justify-center">
            <span className="text-2xl font-bold text-white">{taskStats.active}</span>
            <span className="text-xs text-slate-400 mt-1">Actieve taken</span>
          </div>
          <div className="bg-[#141414] border border-white/[0.08] rounded-xl p-4 flex flex-col justify-center">
            <span className="text-2xl font-bold text-green-400">{taskStats.done}</span>
            <span className="text-xs text-slate-400 mt-1">Afgerond</span>
          </div>
          <div className="bg-[#141414] border border-white/[0.08] rounded-xl p-4 flex flex-col justify-center">
            <span className="text-2xl font-bold text-orange-400">{taskStats.review}</span>
            <span className="text-xs text-slate-400 mt-1">In review</span>
          </div>
          <div className="bg-[#141414] border border-white/[0.08] rounded-xl p-4 flex flex-col justify-center">
            <span className="text-2xl font-bold text-red-400">{stuckTasks.length}</span>
            <span className="text-xs text-slate-400 mt-1">Vastgelopen</span>
          </div>
        </div>
      </div>

      {/* Coding Queue */}
      <CodingQueue queue={queue} />

      {/* Main Content: Tasks + Activity & Reviews */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Tasks Panel — 2/3 width */}
        <div className="lg:col-span-2">
          <div className="bg-[#141414] border border-white/[0.08] rounded-xl overflow-hidden">
            {/* Tasks Header */}
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-primary text-[20px]">assignment</span>
                <h3 className="text-sm font-semibold text-white">Quint&apos;s Queue</h3>
                <span className="bg-white/5 text-slate-400 px-1.5 py-0.5 rounded text-xs border border-white/[0.08]">
                  {filteredTasks.length}
                </span>
              </div>
              <div className="flex items-center gap-1 bg-[#0d0d0d] border border-white/[0.08] rounded-lg p-0.5">
                {(['all', 'active', 'done'] as const).map(tab => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={cn(
                      'px-2.5 py-1 rounded-md text-xs font-medium transition-all',
                      activeTab === tab
                        ? 'bg-primary/20 text-primary'
                        : 'text-slate-500 hover:text-white hover:bg-white/5'
                    )}
                  >
                    {tab === 'all' ? 'Alle' : tab === 'active' ? 'Actief' : 'Afgerond'}
                  </button>
                ))}
              </div>
            </div>

            {/* Tasks List */}
            {tasksLoading ? (
              <div className="flex flex-col items-center justify-center py-12 gap-2">
                <div className="size-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                <span className="text-xs text-slate-500">Loading tasks...</span>
              </div>
            ) : filteredTasks.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-sm">
                Geen taken gevonden
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] max-h-[600px] overflow-y-auto">
                {filteredTasks.map(task => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    isStuck={stuckTasks.some(s => s.id === task.id)}
                    onRetry={handleRetry}
                    onUnassign={handleUnassign}
                    retrying={retrying.has(task.id)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Activity + Reviews */}
        <div className="flex flex-col gap-4">
          {/* Activity Feed */}
          <div className="bg-[#141414] border border-white/[0.08] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center gap-3">
              <span className="material-symbols-outlined text-slate-400 text-[20px]">timeline</span>
              <h3 className="text-sm font-semibold text-white">Activiteit</h3>
            </div>
            <div className="max-h-[400px] overflow-y-auto">
              <QuintActivityFeed activities={activities} loading={activitiesLoading} />
            </div>
          </div>

          {/* PR Reviews */}
          <div className="bg-[#141414] border border-white/[0.08] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-amber-400 text-[20px]">rate_review</span>
                <h3 className="text-sm font-semibold text-white">PR Reviews</h3>
              </div>
              <a
                href="/reviews"
                className="text-xs text-primary hover:text-blue-400 transition-colors"
              >
                Bekijk alle →
              </a>
            </div>
            <div className="max-h-[400px] overflow-y-auto">
              <ReviewsPanel
                reviews={reviews}
                loading={reviewsLoading}
                onReReview={handleReReview}
                reReviewing={reReviewing}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
