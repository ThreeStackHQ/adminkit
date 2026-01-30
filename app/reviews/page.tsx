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
  byRating: Record<string, number>
  byRepo: Array<{ repo: string; count: number }>
}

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
  { id: 'issues_found', label: 'Issues found', emoji: '❌' },
]

function RatingBadge({ rating }: { rating: string | null }) {
  const config = ratingConfig[rating || 'unknown'] || ratingConfig.unknown
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs px-2 py-1 rounded border font-medium', config.bg, config.border, config.text)}>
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
      <div className="bg-[#141414] border border-white/[0.08] rounded-lg p-4">
        <div className="text-2xl font-bold text-white">{stats.total}</div>
        <div className="text-xs text-slate-400 mt-1">Total Reviews</div>
      </div>
      <div className="bg-[#141414] border border-green-500/10 rounded-lg p-4">
        <div className="flex items-center gap-2">
          <span className="text-2xl font-bold text-green-400">{looksGood}</span>
          <span className="text-lg">✅</span>
        </div>
        <div className="text-xs text-slate-400 mt-1">Looks good</div>
      </div>
      <div className="bg-[#141414] border border-orange-500/10 rounded-lg p-4">
        <div className="flex items-center gap-2">
          <span className="text-2xl font-bold text-orange-400">{suggestions}</span>
          <span className="text-lg">⚠️</span>
        </div>
        <div className="text-xs text-slate-400 mt-1">Suggestions</div>
      </div>
      <div className="bg-[#141414] border border-red-500/10 rounded-lg p-4">
        <div className="flex items-center gap-2">
          <span className="text-2xl font-bold text-red-400">{issuesFound}</span>
          <span className="text-lg">❌</span>
        </div>
        <div className="text-xs text-slate-400 mt-1">Issues found</div>
      </div>
    </div>
  )
}

function ReviewRow({ review, isExpanded, onToggle }: { review: PrReview; isExpanded: boolean; onToggle: () => void }) {
  const config = ratingConfig[review.rating || 'unknown'] || ratingConfig.unknown

  return (
    <div className="bg-[#141414] border border-white/[0.08] rounded-lg hover:border-white/[0.12] transition-colors">
      {/* Row header — click to expand */}
      <button
        onClick={onToggle}
        className="w-full text-left px-4 py-3 flex items-center gap-4"
      >
        {/* Expand icon */}
        <span className={cn(
          'material-symbols-outlined text-[18px] text-slate-500 transition-transform',
          isExpanded && 'rotate-90'
        )}>
          chevron_right
        </span>

        {/* Date */}
        <span className="text-xs text-slate-500 w-24 shrink-0">
          {formatDistanceToNow(new Date(review.createdAt), { addSuffix: true })}
        </span>

        {/* PR # */}
        <span className="text-sm font-mono text-primary w-16 shrink-0">
          #{review.prNumber}
        </span>

        {/* Title */}
        <span className="text-sm text-slate-200 truncate flex-1 min-w-0">
          {review.prTitle}
        </span>

        {/* Repo */}
        <span className="text-xs text-slate-500 font-mono truncate w-40 shrink-0 hidden md:block">
          {review.repoFullName}
        </span>

        {/* Author */}
        <span className="text-xs text-slate-400 w-24 shrink-0 hidden lg:block truncate">
          {review.prAuthor || '—'}
        </span>

        {/* Rating badge */}
        <div className="shrink-0">
          <RatingBadge rating={review.rating} />
        </div>

        {/* GitHub link */}
        <a
          href={review.prUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-slate-500 hover:text-primary transition-colors shrink-0"
          title="Open on GitHub"
        >
          <span className="material-symbols-outlined text-[18px]">open_in_new</span>
        </a>
      </button>

      {/* Expanded review text */}
      {isExpanded && (
        <div className="px-4 pb-4 pt-0 border-t border-white/[0.06]">
          <div className="mt-3 p-4 bg-black/30 rounded-lg border border-white/[0.06]">
            <div className="prose prose-invert prose-sm max-w-none overflow-x-hidden break-words prose-p:my-1 prose-ul:my-1 prose-ol:my-1 prose-li:my-0.5 prose-headings:my-2 prose-code:bg-white/10 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:text-xs prose-pre:bg-black/30 prose-pre:rounded-lg prose-pre:overflow-x-auto prose-a:text-primary">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{review.reviewText}</ReactMarkdown>
            </div>
          </div>
          <div className="flex items-center gap-4 mt-3 text-xs text-slate-500">
            {review.project && (
              <span>
                Project: <span className="text-slate-300">{review.project.name}</span>
              </span>
            )}
            {review.githubCommentId && (
              <span>
                Comment ID: <span className="text-slate-400 font-mono">{review.githubCommentId}</span>
              </span>
            )}
            <span>
              {new Date(review.createdAt).toLocaleString('nl-NL', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

export default function ReviewsPage() {
  const [reviews, setReviews] = useState<PrReview[]>([])
  const [stats, setStats] = useState<ReviewStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)

  // Filters
  const [activeRating, setActiveRating] = useState('all')
  const [selectedRepo, setSelectedRepo] = useState('')

  usePageContext({
    filters: {
      rating: activeRating,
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

  useEffect(() => {
    loadData()
  }, [loadData])
  useAutoRefresh(loadData)

  // Unique repos from stats
  const repos = stats?.byRepo?.map(r => r.repo) || []

  if (loading) {
    return (
      <div className="flex flex-col gap-6 h-full">
        <header className="flex justify-between items-center">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-bold text-white">PR Reviews</h1>
            <p className="text-sm text-slate-400">AI-powered code reviews by Quint</p>
          </div>
        </header>
        <div className="text-center py-12 text-slate-500">Loading reviews...</div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 h-full">
      {/* Header */}
      <header className="flex justify-between items-center">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold text-white">PR Reviews</h1>
          <p className="text-sm text-slate-400">
            AI-powered code reviews by Quint
          </p>
        </div>
      </header>

      {/* Stats Bar */}
      <StatsBar stats={stats} />

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        {/* Rating Filter */}
        <div className="flex items-center gap-1 bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-1">
          {ratingFilters.map(filter => (
            <button
              key={filter.id}
              onClick={() => { setActiveRating(filter.id); setPage(1) }}
              className={cn(
                'px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-1.5',
                activeRating === filter.id
                  ? 'bg-primary/20 text-primary border border-primary/20'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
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
          className="h-9 bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-3 text-sm text-slate-300 focus:border-primary/50 focus:outline-none transition-colors"
        >
          <option value="" className="bg-[#1a1a1a] text-slate-300">All Repos</option>
          {repos.map(repo => (
            <option key={repo} value={repo} className="bg-[#1a1a1a] text-slate-300">
              {repo}
            </option>
          ))}
        </select>

        {/* Result count */}
        <span className="text-xs text-slate-500 ml-auto">
          {total} review{total !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Reviews List */}
      {reviews.length === 0 ? (
        <div className="text-center py-12 text-slate-500">
          <div className="flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-[48px] text-slate-600">rate_review</span>
            <div>
              <p className="text-lg font-medium">No reviews found</p>
              <p className="text-sm">PR reviews will appear here when Quint reviews pull requests.</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2 pb-4">
          {reviews.map(review => (
            <ReviewRow
              key={review.id}
              review={review}
              isExpanded={expandedId === review.id}
              onToggle={() => setExpandedId(expandedId === review.id ? null : review.id)}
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
            className="px-3 py-1.5 rounded-lg text-sm font-medium bg-white/5 border border-white/[0.08] text-slate-300 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            Previous
          </button>
          <span className="text-sm text-slate-400">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="px-3 py-1.5 rounded-lg text-sm font-medium bg-white/5 border border-white/[0.08] text-slate-300 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}
