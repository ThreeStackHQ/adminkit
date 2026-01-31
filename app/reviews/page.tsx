'use client'

import { useState, useEffect, useCallback } from 'react'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import { usePageContext } from '@/lib/usePageContext'
import { useAutoRefresh } from '@/lib/useAutoRefresh'
import { formatDistanceToNow } from 'date-fns'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

interface PrReview {
  id: string
  prNumber: number
  prTitle: string
  prAuthor: string | null
  prUrl: string
  repoFullName: string
  reviewText: string
  rating: string | null
  projectId: string | null
  githubCommentId: string | null
  createdAt: string
  project?: {
    id: string
    name: string
  } | null
}

interface ReviewsResponse {
  reviews: PrReview[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

interface ReviewStats {
  total: number
  uniquePRs?: number
  byRating: Record<string, number>
  byRepo: Array<{ repo: string; count: number }>
}

interface ReviewGroup {
  key: string
  latest: PrReview
  previous: PrReview[]
  totalReviews: number
}

// ---------- Grouping Logic ----------

function groupReviews(reviews: PrReview[]): ReviewGroup[] {
  const map = new Map<string, PrReview[]>()
  for (const r of reviews) {
    const key = `${r.prNumber}-${r.repoFullName}`
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(r)
  }

  // Maintain order based on first appearance (API returns newest first)
  const groups: ReviewGroup[] = []
  const seen = new Set<string>()

  for (const r of reviews) {
    const key = `${r.prNumber}-${r.repoFullName}`
    if (seen.has(key)) continue
    seen.add(key)

    const groupItems = map.get(key)!
    // Sort by createdAt desc (latest first)
    const sorted = [...groupItems].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )

    groups.push({
      key,
      latest: sorted[0],
      previous: sorted.slice(1),
      totalReviews: sorted.length,
    })
  }

  return groups
}

function formatDutchDate(dateStr: string): string {
  return new Date(dateStr).toLocaleString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatDutchTime(dateStr: string): string {
  return new Date(dateStr).toLocaleString('nl-NL', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

// ---------- Configs ----------

const ratingConfig: Record<string, { emoji: string; label: string; bg: string; border: string; text: string }> = {
  looks_good: { emoji: '✅', label: 'Looks good', bg: 'bg-green-500/10', border: 'border-green-500/20', text: 'text-green-400' },
  suggestions: { emoji: '⚠️', label: 'Suggestions', bg: 'bg-orange-500/10', border: 'border-orange-500/20', text: 'text-orange-400' },
  issues_found: { emoji: '❌', label: 'Issues found', bg: 'bg-red-500/10', border: 'border-red-500/20', text: 'text-red-400' },
  unknown: { emoji: '❓', label: 'Unknown', bg: 'bg-slate-500/10', border: 'border-slate-500/20', text: 'text-slate-400' },
}

const ratingFilters = [
  { id: 'all', label: 'All', emoji: '' },
  { id: 'looks_good', label: 'Looks good', emoji: '✅' },
  { id: 'suggestions', label: 'Suggestions', emoji: '⚠️' },
  { id: 'issues_found', label: 'Issues found', emoji: '✅' },
]

// ---------- Shared Markdown Components ----------

const markdownComponents = {
  h1: ({ children }: any) => (
    <h1 className="text-2xl font-bold text-white mt-8 mb-4 pb-3 border-b border-white/[0.1] first:mt-0">{children}</h1>
  ),
  h2: ({ children }: any) => (
    <h2 className="text-xl font-bold text-white mt-8 mb-3 pb-2 border-b border-white/[0.08] first:mt-0">{children}</h2>
  ),
  h3: ({ children }: any) => {
    const text = String(children)
    const isNumbered = /^\d+\./.test(text)
    return isNumbered ? (
      <h3 className="text-base font-semibold text-white mt-6 mb-3 pl-4 py-2 border-l-[3px] border-primary/60 bg-primary/[0.04] rounded-r-lg">{children}</h3>
    ) : (
      <h3 className="text-base font-semibold text-white mt-6 mb-2">{children}</h3>
    )
  },
  h4: ({ children }: any) => (
    <h4 className="text-sm font-semibold text-slate-200 mt-4 mb-2">{children}</h4>
  ),
  p: ({ children }: any) => (
    <p className="my-2.5 text-slate-300 leading-relaxed">{children}</p>
  ),
  strong: ({ children }: any) => (
    <strong className="font-bold text-white">{children}</strong>
  ),
  em: ({ children }: any) => (
    <em className="italic text-slate-200">{children}</em>
  ),
  a: ({ href, children }: any) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary hover:text-blue-400 underline decoration-primary/30 hover:decoration-primary/60 transition-colors">{children}</a>
  ),
  ul: ({ children }: any) => (
    <ul className="my-3 ml-1 space-y-1.5 list-none">{children}</ul>
  ),
  ol: ({ children }: any) => (
    <ol className="my-3 ml-1 space-y-1.5 list-decimal list-inside marker:text-slate-500 marker:font-mono">{children}</ol>
  ),
  li: ({ children }: any) => (
    <li className="text-slate-300 pl-2 leading-relaxed [&>ul]:mt-1.5 [&>ol]:mt-1.5 before:content-['•'] before:text-primary/60 before:mr-2 before:text-xs">{children}</li>
  ),
  code: ({ className, children, ...props }: any) => {
    const match = /language-(\w+)/.exec(className || '')
    const isBlock = String(children).includes('\n') || match
    if (isBlock) {
      return (
        <div className="my-4 rounded-lg border border-white/[0.08] overflow-hidden">
          {match && (
            <div className="bg-white/[0.04] border-b border-white/[0.06] px-4 py-1.5 text-[11px] font-mono text-slate-500 uppercase tracking-wide">{match[1]}</div>
          )}
          <pre className="bg-[#0d1117] p-4 overflow-x-auto"><code className="text-[13px] font-mono leading-relaxed text-slate-300">{children}</code></pre>
        </div>
      )
    }
    return (
      <code className="bg-white/[0.08] text-primary px-1.5 py-0.5 rounded text-[13px] font-mono border border-white/[0.05]">{children}</code>
    )
  },
  pre: ({ children }: any) => <>{children}</>,
  blockquote: ({ children }: any) => (
    <blockquote className="my-4 border-l-[3px] border-primary/50 pl-4 py-1 bg-primary/[0.03] rounded-r-lg text-slate-400 italic [&>p]:my-1">{children}</blockquote>
  ),
  hr: () => (
    <hr className="my-6 border-0 h-px bg-gradient-to-r from-transparent via-white/[0.1] to-transparent" />
  ),
  table: ({ children }: any) => (
    <div className="my-5 overflow-x-auto rounded-lg border border-white/[0.08]">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }: any) => (
    <thead className="bg-white/[0.05]">{children}</thead>
  ),
  th: ({ children }: any) => (
    <th className="px-4 py-2.5 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider border-b border-white/[0.1]">{children}</th>
  ),
  td: ({ children }: any) => {
    const text = String(children).toLowerCase().trim()
    const severityColors: Record<string, string> = {
      critical: 'text-red-400 font-semibold',
      high: 'text-orange-400 font-semibold',
      medium: 'text-yellow-400 font-medium',
      low: 'text-blue-400',
      info: 'text-sky-400',
      question: 'text-purple-400',
      suggestion: 'text-emerald-400',
    }
    const severityClass = severityColors[text] || ''
    const hasBadge = !!severityColors[text]
    return (
      <td className={cn('px-4 py-2.5 text-sm border-b border-white/[0.05] text-slate-400', severityClass)}>
        {hasBadge ? (
          <span className={cn('inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border', {
            'bg-red-500/10 border-red-500/20': text === 'critical',
            'bg-orange-500/10 border-orange-500/20': text === 'high',
            'bg-yellow-500/10 border-yellow-500/20': text === 'medium',
            'bg-blue-500/10 border-blue-500/20': text === 'low',
            'bg-sky-500/10 border-sky-500/20': text === 'info',
            'bg-purple-500/10 border-purple-500/20': text === 'question',
            'bg-emerald-500/10 border-emerald-500/20': text === 'suggestion',
          })}>{children}</span>
        ) : children}
      </td>
    )
  },
  tr: ({ children }: any) => (
    <tr className="hover:bg-white/[0.02] transition-colors">{children}</tr>
  ),
}

// ---------- Small Components ----------

function RatingBadge({ rating }: { rating: string | null }) {
  const config = ratingConfig[rating || 'unknown'] || ratingConfig.unknown
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full border font-medium', config.bg, config.border, config.text)}>
      <span>{config.emoji}</span>
      <span>{config.label}</span>
    </span>
  )
}

function StatsBar({ stats }: { stats: ReviewStats | null }) {
  if (!stats) return null

  const looksGood = stats.byRating.looks_good || 0
  const suggestions = stats.byRating.suggestions || 0
  const issuesFound = stats.byRating.issues_found || 0

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <div className="bg-[#141414] border border-white/[0.08] rounded-xl p-4">
        <div className="text-2xl font-bold text-white">{stats.total}</div>
        <div className="text-xs text-slate-400 mt-1">
          {stats.uniquePRs != null ? (
            <>Reviews across <span className="text-white font-medium">{stats.uniquePRs}</span> PRs</>
          ) : (
            'Total Reviews'
          )}
        </div>
      </div>
      <div className="bg-[#141414] border border-green-500/10 rounded-xl p-4">
        <div className="flex items-center gap-2">
          <span className="text-2xl font-bold text-green-400">{looksGood}</span>
          <span className="text-lg">✅</span>
        </div>
        <div className="text-xs text-slate-400 mt-1">Looks good</div>
      </div>
      <div className="bg-[#141414] border border-orange-500/10 rounded-xl p-4">
        <div className="flex items-center gap-2">
          <span className="text-2xl font-bold text-orange-400">{suggestions}</span>
          <span className="text-lg">⚠️</span>
        </div>
        <div className="text-xs text-slate-400 mt-1">Suggestions</div>
      </div>
      <div className="bg-[#141414] border border-red-500/10 rounded-xl p-4">
        <div className="flex items-center gap-2">
          <span className="text-2xl font-bold text-red-400">{issuesFound}</span>
          <span className="text-lg">❌</span>
        </div>
        <div className="text-xs text-slate-400 mt-1">Issues found</div>
      </div>
    </div>
  )
}

function ActionButton({
  icon,
  label,
  onClick,
  variant = 'default',
  disabled = false,
}: {
  icon: string
  label: string
  onClick: () => void
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'primary'
  disabled?: boolean
}) {
  const variants = {
    default: 'bg-white/5 hover:bg-white/10 text-slate-300 border-white/[0.08]',
    success: 'bg-green-500/10 hover:bg-green-500/20 text-green-400 border-green-500/20',
    warning: 'bg-orange-500/10 hover:bg-orange-500/20 text-orange-400 border-orange-500/20',
    danger: 'bg-red-500/10 hover:bg-red-500/20 text-red-400 border-red-500/20',
    primary: 'bg-primary/10 hover:bg-primary/20 text-primary border-primary/20',
  }

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all disabled:opacity-40 disabled:cursor-not-allowed',
        variants[variant]
      )}
    >
      <span className="material-symbols-outlined text-[16px]">{icon}</span>
      {label}
    </button>
  )
}

function CommentDialog({
  open,
  onClose,
  onSubmit,
  title,
  placeholder,
  submitLabel,
  loading,
}: {
  open: boolean
  onClose: () => void
  onSubmit: (text: string) => void
  title: string
  placeholder: string
  submitLabel: string
  loading: boolean
}) {
  const [text, setText] = useState('')

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-[#1a1a1a] border border-white/[0.1] rounded-t-xl sm:rounded-xl p-4 sm:p-6 w-full max-w-lg shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-white font-semibold text-lg mb-4">{title}</h3>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          className="w-full h-32 bg-black/30 border border-white/[0.08] rounded-lg p-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-primary resize-none"
          autoFocus
        />
        <div className="flex justify-end gap-3 mt-4">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => { onSubmit(text); setText('') }}
            disabled={!text.trim() || loading}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-primary hover:bg-blue-600 text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {loading ? 'Sending...' : submitLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

// ---------- Review Content (reusable markdown block) ----------

function ReviewContent({ review }: { review: PrReview }) {
  return (
    <>
      <div className="px-3 py-3 sm:px-5 sm:py-4">
        <div className="p-3 sm:p-6 bg-black/30 rounded-xl border border-white/[0.06]">
          <div className="max-w-none overflow-x-auto break-words text-slate-300 text-sm leading-relaxed">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
              {review.reviewText}
            </ReactMarkdown>
          </div>
        </div>
      </div>

      {/* Meta footer */}
      <div className="px-5 pb-4 flex items-center gap-4 text-xs text-slate-500">
        {review.project && (
          <span className="flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px]">folder</span>
            {review.project.name}
          </span>
        )}
        {review.githubCommentId && (
          <span className="flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px]">tag</span>
            <span className="font-mono">{review.githubCommentId}</span>
          </span>
        )}
        <span className="flex items-center gap-1">
          <span className="material-symbols-outlined text-[14px]">schedule</span>
          {formatDutchDate(review.createdAt)}
        </span>
      </div>
    </>
  )
}

// ---------- History Item (previous review, collapsible) ----------

function HistoryItem({
  review,
  versionNumber,
  isExpanded,
  onToggle,
}: {
  review: PrReview
  versionNumber: number
  isExpanded: boolean
  onToggle: () => void
}) {
  return (
    <div className="border-t border-white/[0.06]">
      <button
        onClick={onToggle}
        className="w-full text-left px-5 py-3 flex items-center gap-3 hover:bg-white/[0.02] transition-colors"
      >
        <span className={cn(
          'material-symbols-outlined text-[16px] text-slate-500 transition-transform',
          isExpanded && 'rotate-90'
        )}>
          chevron_right
        </span>
        <span className="text-xs text-slate-400 font-medium">
          Eerdere review (v{versionNumber} — {formatDutchTime(review.createdAt)})
        </span>
        <RatingBadge rating={review.rating} />
      </button>
      {isExpanded && (
        <div className="bg-white/[0.01]">
          <ReviewContent review={review} />
        </div>
      )}
    </div>
  )
}

// ---------- Grouped Review Card ----------

function GroupedReviewCard({
  group,
  isExpanded,
  onToggle,
}: {
  group: ReviewGroup
  isExpanded: boolean
  onToggle: () => void
}) {
  const { latest, previous, totalReviews } = group
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [actionResult, setActionResult] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [commentDialog, setCommentDialog] = useState<null | 'comment' | 'changes'>(null)
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Set<string>>(new Set())
  const [isApproved, setIsApproved] = useState(false)
  const [prState, setPrState] = useState<'open' | 'closed' | 'merged' | 'loading'>('loading')

  // Fetch PR status from GitHub on mount
  useEffect(() => {
    let cancelled = false
    apiFetch(`/api/reviews/${latest.id}/pr-status`)
      .then((data: any) => {
        if (cancelled) return
        setPrState(data.merged ? 'merged' : data.state === 'closed' ? 'closed' : 'open')

      })
      .catch(() => { if (!cancelled) setPrState('open') }) // fallback to open
    return () => { cancelled = true }
  }, [latest.id])

  const isPRClosed = prState === 'closed' || prState === 'merged'

  const config = ratingConfig[latest.rating || 'unknown'] || ratingConfig.unknown

  const performAction = async (action: string, body?: any) => {
    setActionLoading(action)
    setActionResult(null)
    try {
      const result = await apiFetch(`/api/reviews/${latest.id}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : JSON.stringify({}),
      })
      setActionResult({ type: 'success', message: result.message || `${action} successful` })
      if (action === 'approve') setIsApproved(true)
    } catch (err: any) {
      setActionResult({ type: 'error', message: err.message || `${action} failed` })
    } finally {
      setActionLoading(null)
    }
  }

  const toggleHistory = (id: string) => {
    setExpandedHistoryIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // Compute version numbers: oldest = v1, newest = vN
  // previous is already sorted desc (second newest first), so reverse for version numbering
  const latestVersion = totalReviews
  const previousWithVersions = previous.map((r, i) => ({
    review: r,
    version: totalReviews - 1 - i, // second newest = N-1, etc.
  }))

  return (
    <div className={cn(
      'bg-[#141414] border rounded-xl transition-all',
      isExpanded ? 'border-white/[0.15] shadow-lg shadow-black/20' : 'border-white/[0.08] hover:border-white/[0.12]'
    )}>
      {/* Card header — click to expand */}
      <button
        onClick={onToggle}
        className="w-full text-left px-3 py-3 sm:px-5 sm:py-4 flex items-start sm:items-center gap-2 sm:gap-4"
      >
        {/* Expand icon */}
        <span className={cn(
          'material-symbols-outlined text-[18px] text-slate-500 transition-transform mt-0.5 sm:mt-0 shrink-0',
          isExpanded && 'rotate-90'
        )}>
          chevron_right
        </span>

        {/* PR info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 mb-1 flex-wrap">
            <span className="text-sm font-mono text-primary font-semibold shrink-0">
              #{latest.prNumber}
            </span>
            <span className="text-sm text-slate-200 truncate">
              {latest.prTitle}
            </span>
            {totalReviews > 1 && (
              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-medium shrink-0">
                {totalReviews} reviews
              </span>
            )}
            {prState === 'merged' && <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20 font-medium shrink-0">🔀 Merged</span>}
            {prState === 'closed' && <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-red-500/10 text-red-400 border border-red-500/20 font-medium shrink-0">🔒 Closed</span>}
            {prState === 'open' && <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-green-500/10 text-green-400 border border-green-500/20 font-medium shrink-0">🟢 Open</span>}
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="font-mono">{latest.repoFullName}</span>
            {latest.prAuthor && (
              <>
                <span>·</span>
                <span>by {latest.prAuthor}</span>
              </>
            )}
            <span>·</span>
            <span>{formatDistanceToNow(new Date(latest.createdAt), { addSuffix: true })}</span>
          </div>
        </div>

        {/* Rating badge */}
        <div className="shrink-0">
          <RatingBadge rating={latest.rating} />
        </div>

        {/* GitHub link */}
        <a
          href={latest.prUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-slate-500 hover:text-primary transition-colors shrink-0 p-1"
          title="View on GitHub"
        >
          <span className="material-symbols-outlined text-[20px]">open_in_new</span>
        </a>
      </button>

      {/* Expanded content */}
      {isExpanded && (
        <div className="border-t border-white/[0.06]">
          {/* Version label for latest (only if there are multiple reviews) */}
          {totalReviews > 1 && (
            <div className="px-5 pt-3 pb-1">
              <span className="text-xs font-medium text-primary/80">
                {prState === 'merged' && <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20 font-medium mr-2">🔀 Merged</span>}
              {prState === 'closed' && <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-red-500/10 text-red-400 border border-red-500/20 font-medium mr-2">🔒 Closed</span>}
              {prState === 'open' && <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-green-500/10 text-green-400 border border-green-500/20 font-medium mr-2">🟢 Open</span>}
              📋 Laatste review (v{latestVersion} — {formatDutchTime(latest.createdAt)})
              </span>
            </div>
          )}

          {/* Action bar */}
          <div className="px-3 py-2 sm:px-5 sm:py-3 flex items-center gap-1.5 sm:gap-2 flex-wrap border-b border-white/[0.06] bg-white/[0.02]">
            <ActionButton
              icon="check_circle"
              label="Approve"
              variant="success"
              disabled={actionLoading !== null || isPRClosed}
              onClick={() => performAction('approve')}
            />
            <ActionButton
              icon="edit_note"
              label="Request Changes"
              variant="warning"
              disabled={actionLoading !== null || isPRClosed}
              onClick={() => setCommentDialog('changes')}
            />
            <ActionButton
              icon="merge"
              label={isApproved ? "Merge" : "Merge (approve eerst)"}
              variant="primary"
              disabled={actionLoading !== null || !isApproved || isPRClosed}
              onClick={() => performAction('merge')}
            />
            <ActionButton
              icon="comment"
              label="Comment"
              variant="default"
              disabled={actionLoading !== null}
              onClick={() => setCommentDialog('comment')}
            />
            <ActionButton
              icon="refresh"
              label="Re-review"
              variant="default"
              disabled={actionLoading !== null}
              onClick={() => performAction('re-review')}
            />
            <ActionButton
              icon="close"
              label="Close PR"
              variant="danger"
              disabled={actionLoading !== null || isPRClosed}
              onClick={() => performAction('close')}
            />

            <a
              href={latest.prUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all bg-white/5 hover:bg-white/10 text-slate-300 border-white/[0.08] ml-auto"
            >
              <span className="material-symbols-outlined text-[16px]">open_in_new</span>
              View on GitHub
            </a>
          </div>

          {/* Action result toast */}
          {actionResult && (
            <div className={cn(
              'mx-5 mt-3 px-4 py-2 rounded-lg text-sm flex items-center gap-2 border',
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

          {/* Latest review content */}
          <ReviewContent review={latest} />

          {/* Previous reviews (history) */}
          {previous.length > 0 && (
            <div className="border-t border-white/[0.06]">
              <div className="px-5 py-2 bg-white/[0.02]">
                <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                  Eerdere reviews
                </span>
              </div>
              {previousWithVersions.map(({ review: prevReview, version }) => (
                <HistoryItem
                  key={prevReview.id}
                  review={prevReview}
                  versionNumber={version}
                  isExpanded={expandedHistoryIds.has(prevReview.id)}
                  onToggle={() => toggleHistory(prevReview.id)}
                />
              ))}
            </div>
          )}

          {/* Dialogs */}
          <CommentDialog
            open={commentDialog === 'comment'}
            onClose={() => setCommentDialog(null)}
            onSubmit={(text) => {
              performAction('comment', { body: text })
              setCommentDialog(null)
            }}
            title="Add Comment"
            placeholder="Write your comment..."
            submitLabel="Post Comment"
            loading={actionLoading === 'comment'}
          />
          <CommentDialog
            open={commentDialog === 'changes'}
            onClose={() => setCommentDialog(null)}
            onSubmit={(text) => {
              performAction('changes', { body: text })
              setCommentDialog(null)
            }}
            title="Request Changes"
            placeholder="Describe the changes you want..."
            submitLabel="Request Changes"
            loading={actionLoading === 'changes'}
          />
        </div>
      )}
    </div>
  )
}

// ---------- Main Page ----------

export default function ReviewsPage() {
  const [reviews, setReviews] = useState<PrReview[]>([])
  const [stats, setStats] = useState<ReviewStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)

  // Filters
  const [activeRating, setActiveRating] = useState('all')
  const [selectedRepo, setSelectedRepo] = useState('')
  const [prStatusFilter, setPrStatusFilter] = useState<'all' | 'open' | 'merged' | 'closed'>('all')
  const [prStatuses, setPrStatuses] = useState<Record<string, 'open' | 'merged' | 'closed'>>({})

  usePageContext({
    filters: {
      rating: activeRating,
      prStatus: prStatusFilter,
      ...(selectedRepo ? { repo: selectedRepo } : {}),
    },
    extra: {
      totalReviews: String(stats?.total || 0),
    },
  }, [activeRating, selectedRepo, stats?.total])

  const loadData = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), limit: '30' })
      if (activeRating !== 'all') params.set('rating', activeRating)
      if (selectedRepo) params.set('repo', selectedRepo)

      const [reviewsData, statsData] = await Promise.all([
        apiFetch<ReviewsResponse>(`/api/reviews?${params}`),
        apiFetch<ReviewStats>('/api/reviews/stats'),
      ])

      setReviews(reviewsData.reviews)
      setTotalPages(reviewsData.pagination.totalPages)
      setTotal(reviewsData.pagination.total)
      setStats(statsData)
    } catch (error) {
      console.error('Failed to load reviews data:', error)
    } finally {
      setLoading(false)
    }
  }, [page, activeRating, selectedRepo])

  // Fetch PR statuses for all reviews
  useEffect(() => {
    if (!reviews.length) return
    const uniqueIds = [...new Set(reviews.map(r => r.id))]
    uniqueIds.forEach(id => {
      if (prStatuses[id]) return // already fetched
      apiFetch(`/api/reviews/${id}/pr-status`)
        .then((data: any) => {
          const state = data.merged ? 'merged' : data.state === 'closed' ? 'closed' : 'open'
          setPrStatuses(prev => ({ ...prev, [id]: state }))
        })
        .catch(() => {
          setPrStatuses(prev => ({ ...prev, [id]: 'open' }))
        })
    })
  }, [reviews])

  useEffect(() => {
    loadData()
  }, [loadData])
  useAutoRefresh(loadData)

  // Group reviews by PR
  const groups = groupReviews(reviews)

  // Unique repos from stats
  const repos = stats?.byRepo?.map(r => r.repo) || []

  if (loading) {
    return (
      <div className="flex flex-col gap-4 sm:gap-6 h-full px-4 py-3 sm:px-6 sm:py-4">
        <header className="flex justify-between items-center">
          <div className="flex flex-col gap-1">
            <h1 className="text-xl sm:text-2xl font-bold text-white">PR Reviews</h1>
            <p className="text-sm text-slate-400">AI-powered code reviews by Quint</p>
          </div>
        </header>
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-slate-500">Loading reviews...</span>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-6 h-full overflow-y-auto px-4 py-3 sm:px-6 sm:py-4">
      {/* Header */}
      <header className="flex justify-between items-center">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white">PR Reviews</h1>
          <p className="text-sm text-slate-400">
            AI-powered code reviews by Quint
          </p>
        </div>
      </header>

      {/* Stats Bar */}
      <StatsBar stats={stats} />

      {/* Filters */}
      <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
        {/* Rating Filter */}
        <div className="flex items-center gap-1 bg-[#1a1a1a] border border-white/[0.08] rounded-xl p-1 overflow-x-auto">
          {ratingFilters.map(filter => (
            <button
              key={filter.id}
              onClick={() => { setActiveRating(filter.id); setPage(1) }}
              className={cn(
                'px-3 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-1.5',
                activeRating === filter.id
                  ? 'bg-primary/20 text-primary border border-primary/20 shadow-[0_0_10px_rgba(60,131,246,0.15)]'
                  : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
              )}
            >
              {filter.emoji && <span>{filter.emoji}</span>}
              {filter.label}
            </button>
          ))}
        </div>

        {/* Repo Filter */}
        <select
          value={selectedRepo}
          onChange={(e) => { setSelectedRepo(e.target.value); setPage(1) }}
          className="h-9 bg-[#1a1a1a] border border-white/[0.08] rounded-xl px-3 text-sm text-slate-300 focus:border-primary/50 focus:outline-none transition-colors"
        >
          <option value="" className="bg-[#1a1a1a] text-slate-300">All Repos</option>
          {repos.map(repo => (
            <option key={repo} value={repo} className="bg-[#1a1a1a] text-slate-300">
              {repo}
            </option>
          ))}
        </select>

        {/* PR Status Filter */}
        <div className="flex items-center gap-1 bg-[#1a1a1a] border border-white/[0.08] rounded-xl p-1">
          {[
            { id: 'all' as const, label: 'All PRs', emoji: '' },
            { id: 'open' as const, label: 'Open', emoji: '🟢' },
            { id: 'merged' as const, label: 'Merged', emoji: '🔀' },
            { id: 'closed' as const, label: 'Closed', emoji: '🔒' },
          ].map(filter => (
            <button
              key={filter.id}
              onClick={() => { setPrStatusFilter(filter.id); setPage(1) }}
              className={cn(
                'px-3 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-1.5',
                prStatusFilter === filter.id
                  ? 'bg-primary/20 text-primary border border-primary/20 shadow-[0_0_10px_rgba(60,131,246,0.15)]'
                  : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
              )}
            >
              {filter.emoji && <span>{filter.emoji}</span>}
              {filter.label}
            </button>
          ))}
        </div>

        {/* Result count */}
        <span className="text-xs text-slate-500 ml-auto">
          {total} review{total !== 1 ? 's' : ''}
          {groups.length < reviews.length && (
            <> across {groups.length} PR{groups.length !== 1 ? 's' : ''}</>
          )}
        </span>
      </div>

      {/* Reviews List (grouped) */}
      {groups.length === 0 ? (
        <div className="text-center py-16 text-slate-500">
          <div className="flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-[48px] text-slate-600">rate_review</span>
            <div>
              <p className="text-lg font-medium">No reviews found</p>
              <p className="text-sm">PR reviews will appear here when Quint reviews pull requests.</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 pb-4">
          {groups.filter(group => {
          if (prStatusFilter === 'all') return true
          const latestId = group.latest.id
          const status = prStatuses[latestId]
          if (!status) return true // still loading
          return status === prStatusFilter
        }).map(group => (
            <GroupedReviewCard
              key={group.key}
              group={group}
              isExpanded={expandedGroup === group.key}
              onToggle={() => setExpandedGroup(expandedGroup === group.key ? null : group.key)}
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
    </div>
  )
}

