'use client'

import { useState, useEffect, useCallback } from 'react'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'
import { formatDistanceToNow } from 'date-fns'

interface WebhookEvent {
  id: string
  eventType: string
  action: string | null
  repo: string | null
  processed: boolean
  processedAt: string | null
  errorMessage: string | null
  createdAt: string
}

interface WebhookStats {
  today: number
  successRate: number
  recentFailures: number
}

interface WebhookDetail {
  id: string
  eventType: string
  payload: any
  processed: boolean
  processedAt: string | null
  errorMessage: string | null
  createdAt: string
}

export default function WebhooksPage() {
  const [events, setEvents] = useState<WebhookEvent[]>([])
  const [stats, setStats] = useState<WebhookStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<WebhookDetail | null>(null)
  const [retrying, setRetrying] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    try {
      const data = await apiFetch<{ stats: WebhookStats; events: WebhookEvent[] }>(
        '/api/webhook-health'
      )
      setStats(data.stats)
      setEvents(data.events)
    } catch (err) {
      console.error('Failed to fetch webhook health:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, 30_000)
    return () => clearInterval(interval)
  }, [fetchData])

  const toggleExpand = async (id: string) => {
    if (expandedId === id) {
      setExpandedId(null)
      setDetail(null)
      return
    }
    setExpandedId(id)
    try {
      const data = await apiFetch<WebhookDetail>(`/api/webhook-health/${id}`)
      setDetail(data)
    } catch {
      setDetail(null)
    }
  }

  const retryWebhook = async (id: string) => {
    setRetrying(id)
    try {
      await apiFetch(`/api/webhook-health/${id}/retry`, { method: 'POST' })
      await fetchData()
    } catch (err) {
      console.error('Retry failed:', err)
    } finally {
      setRetrying(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 max-w-[1200px] mx-auto">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-3">
            <span className="material-symbols-outlined text-primary">webhook</span>
            Webhook Health
          </h1>
          <p className="text-sm text-slate-400">GitHub webhook events and processing status</p>
        </div>
        <button
          onClick={fetchData}
          className="flex items-center gap-2 h-8 px-3 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-xs font-medium transition-all border border-white/[0.08]"
        >
          <span className="material-symbols-outlined text-[16px]">refresh</span>
          Refresh
        </button>
      </header>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            icon="today"
            label="Events Today"
            value={stats.today}
            color="text-blue-400"
          />
          <StatCard
            icon="check_circle"
            label="Success Rate"
            value={`${stats.successRate}%`}
            color={stats.successRate >= 90 ? 'text-emerald-400' : 'text-amber-400'}
          />
          <StatCard
            icon="error"
            label="Recent Failures"
            value={stats.recentFailures}
            color={stats.recentFailures > 0 ? 'text-red-400' : 'text-emerald-400'}
          />
        </div>
      )}

      {/* Events Table */}
      <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.06]">
          <h2 className="text-sm font-semibold text-white">Recent Events</h2>
        </div>
        <div className="divide-y divide-white/[0.04]">
          {events.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">No webhook events found</div>
          ) : (
            events.map((event) => (
              <div key={event.id}>
                <button
                  onClick={() => toggleExpand(event.id)}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-white/[0.02] transition-colors"
                >
                  {/* Status dot */}
                  <div
                    className={cn(
                      'size-2 rounded-full shrink-0',
                      event.errorMessage
                        ? 'bg-red-500'
                        : event.processed
                          ? 'bg-emerald-500'
                          : 'bg-amber-500'
                    )}
                  />

                  {/* Event type + action */}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-white">
                      <span className="font-medium">{event.eventType}</span>
                      {event.action && (
                        <span className="text-slate-400 ml-1">({event.action})</span>
                      )}
                    </div>
                    {event.repo && (
                      <div className="text-xs text-slate-500 truncate">{event.repo}</div>
                    )}
                  </div>

                  {/* Status badge */}
                  <span
                    className={cn(
                      'text-xs px-2 py-0.5 rounded-full font-medium',
                      event.errorMessage
                        ? 'bg-red-500/10 text-red-400'
                        : event.processed
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : 'bg-amber-500/10 text-amber-400'
                    )}
                  >
                    {event.errorMessage ? 'Failed' : event.processed ? 'Processed' : 'Pending'}
                  </span>

                  {/* Time */}
                  <span className="text-xs text-slate-500 shrink-0">
                    {formatDistanceToNow(new Date(event.createdAt), { addSuffix: true })}
                  </span>

                  {/* Chevron */}
                  <span
                    className={cn(
                      'material-symbols-outlined text-slate-500 text-lg transition-transform',
                      expandedId === event.id && 'rotate-180'
                    )}
                  >
                    expand_more
                  </span>
                </button>

                {/* Expanded detail */}
                {expandedId === event.id && (
                  <div className="px-4 pb-4 space-y-3">
                    {event.errorMessage && (
                      <div className="flex items-start gap-2 p-3 bg-red-500/5 border border-red-500/10 rounded-lg">
                        <span className="material-symbols-outlined text-red-400 text-lg mt-0.5">
                          error
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium text-red-400 mb-1">Error</div>
                          <div className="text-xs text-red-300/80 break-all">
                            {event.errorMessage}
                          </div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            retryWebhook(event.id)
                          }}
                          disabled={retrying === event.id}
                          className="flex items-center gap-1 px-2 py-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded text-xs font-medium transition-colors disabled:opacity-50"
                        >
                          {retrying === event.id ? (
                            <div className="size-3 border border-red-400 border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <span className="material-symbols-outlined text-sm">refresh</span>
                          )}
                          Retry
                        </button>
                      </div>
                    )}

                    {detail && detail.id === event.id && (
                      <div className="bg-white/[0.02] border border-white/[0.06] rounded-lg overflow-hidden">
                        <div className="px-3 py-2 border-b border-white/[0.06] text-xs font-medium text-slate-400">
                          Payload
                        </div>
                        <pre className="p-3 text-xs text-slate-300 overflow-x-auto max-h-60">
                          {JSON.stringify(detail.payload, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

function StatCard({
  icon,
  label,
  value,
  color,
}: {
  icon: string
  label: string
  value: number | string
  color: string
}) {
  return (
    <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl p-4 flex items-center gap-4">
      <div className={cn('p-2.5 rounded-lg bg-white/5', color)}>
        <span className="material-symbols-outlined text-xl">{icon}</span>
      </div>
      <div>
        <div className="text-2xl font-bold text-white">{value}</div>
        <div className="text-xs text-slate-400">{label}</div>
      </div>
    </div>
  )
}
