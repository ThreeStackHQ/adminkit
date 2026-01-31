'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'

// ============================================
// Types
// ============================================

interface TimeEntryUser {
  id: string
  name: string
  email: string
}

interface TimeEntry {
  id: string
  taskId: string
  userId: string | null
  user: TimeEntryUser | null
  startedAt: string
  endedAt: string | null
  duration: number // minutes
  description: string | null
  source: 'manual' | 'timer' | 'quint' | 'quintcoder'
  createdAt: string
  updatedAt: string
}

interface TimeEntriesResponse {
  entries: TimeEntry[]
  totalMinutes: number
}

// ============================================
// Helpers
// ============================================

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`
}

function formatDurationLong(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  return mins > 0 ? `${hours}h ${mins}m` : `${hours} hour${hours > 1 ? 's' : ''}`
}

function formatTimerDisplay(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  const pad = (n: number) => n.toString().padStart(2, '0')
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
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

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const sourceLabels: Record<string, { label: string; color: string }> = {
  manual: { label: 'Manual', color: 'text-slate-400' },
  timer: { label: 'Timer', color: 'text-blue-400' },
  quint: { label: 'Quint', color: 'text-purple-400' },
  quintcoder: { label: 'QuintCoder', color: 'text-green-400' },
}

// ============================================
// Component
// ============================================

export function TimeTracking({ taskId }: { taskId: string }) {
  const [entries, setEntries] = useState<TimeEntry[]>([])
  const [totalMinutes, setTotalMinutes] = useState(0)
  const [loading, setLoading] = useState(true)

  // Timer state
  const [timerRunning, setTimerRunning] = useState(false)
  const [timerSeconds, setTimerSeconds] = useState(0)
  const [timerStartedAt, setTimerStartedAt] = useState<Date | null>(null)
  const timerRef = useRef<NodeJS.Timeout | null>(null)

  // Manual entry form
  const [showManualForm, setShowManualForm] = useState(false)
  const [manualHours, setManualHours] = useState('')
  const [manualMinutes, setManualMinutes] = useState('')
  const [manualDescription, setManualDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Fetch entries
  const fetchEntries = useCallback(async () => {
    try {
      const data = await apiFetch<TimeEntriesResponse>(`/api/tasks/${taskId}/time-entries`)
      setEntries(data.entries)
      setTotalMinutes(data.totalMinutes)
    } catch (err) {
      console.error('Failed to fetch time entries:', err)
    } finally {
      setLoading(false)
    }
  }, [taskId])

  useEffect(() => {
    fetchEntries()
  }, [fetchEntries])

  // Timer tick
  useEffect(() => {
    if (timerRunning) {
      timerRef.current = setInterval(() => {
        setTimerSeconds((s) => s + 1)
      }, 1000)
    } else if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [timerRunning])

  // Start timer
  function startTimer() {
    setTimerStartedAt(new Date())
    setTimerSeconds(0)
    setTimerRunning(true)
  }

  // Stop timer and save entry
  async function stopTimer() {
    if (!timerStartedAt) return
    setTimerRunning(false)

    const endedAt = new Date()
    const durationMinutes = Math.max(1, Math.round(timerSeconds / 60))

    try {
      await apiFetch(`/api/tasks/${taskId}/time-entries`, {
        method: 'POST',
        body: JSON.stringify({
          startedAt: timerStartedAt.toISOString(),
          endedAt: endedAt.toISOString(),
          duration: durationMinutes,
          source: 'timer',
        }),
      })
      setTimerSeconds(0)
      setTimerStartedAt(null)
      await fetchEntries()
    } catch (err) {
      console.error('Failed to save timer entry:', err)
    }
  }

  // Submit manual entry
  async function submitManualEntry() {
    const hours = parseInt(manualHours) || 0
    const minutes = parseInt(manualMinutes) || 0
    const totalMins = hours * 60 + minutes

    if (totalMins < 1) return

    setSubmitting(true)
    try {
      const now = new Date()
      await apiFetch(`/api/tasks/${taskId}/time-entries`, {
        method: 'POST',
        body: JSON.stringify({
          startedAt: now.toISOString(),
          endedAt: now.toISOString(),
          duration: totalMins,
          description: manualDescription.trim() || undefined,
          source: 'manual',
        }),
      })
      setManualHours('')
      setManualMinutes('')
      setManualDescription('')
      setShowManualForm(false)
      await fetchEntries()
    } catch (err) {
      console.error('Failed to save manual entry:', err)
    } finally {
      setSubmitting(false)
    }
  }

  // Delete entry
  async function deleteEntry(entryId: string) {
    try {
      await apiFetch(`/api/time-entries/${entryId}`, { method: 'DELETE' })
      await fetchEntries()
    } catch (err) {
      console.error('Failed to delete time entry:', err)
    }
  }

  if (loading) {
    return (
      <div className="px-5 py-4 text-sm text-slate-500">Loading time entries...</div>
    )
  }

  return (
    <div className="px-5 py-4">
      {/* Total time summary */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[16px] text-blue-400">schedule</span>
          <h4 className="text-xs font-medium text-slate-400">Time Tracked</h4>
        </div>
        <span className="text-sm font-semibold text-white">
          {totalMinutes > 0 ? formatDurationLong(totalMinutes) : 'No time logged'}
        </span>
      </div>

      {/* Timer controls */}
      <div className="bg-white/[0.03] rounded-lg p-3 border border-white/[0.06] mb-4">
        {timerRunning ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span className="font-mono text-lg text-white">
                {formatTimerDisplay(timerSeconds)}
              </span>
            </div>
            <button
              onClick={stopTimer}
              className="h-8 px-4 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">stop</span>
              Stop
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              onClick={startTimer}
              className="h-8 px-4 bg-blue-500/20 hover:bg-blue-500/30 text-blue-400 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">play_arrow</span>
              Start Timer
            </button>
            <button
              onClick={() => setShowManualForm(!showManualForm)}
              className="h-8 px-4 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">add</span>
              Log Time
            </button>
          </div>
        )}
      </div>

      {/* Manual entry form */}
      {showManualForm && (
        <div className="bg-white/[0.03] rounded-lg p-3 border border-white/[0.06] mb-4">
          <div className="flex items-center gap-2 mb-3">
            <div className="flex items-center gap-1">
              <input
                type="number"
                min="0"
                max="99"
                value={manualHours}
                onChange={(e) => setManualHours(e.target.value)}
                placeholder="0"
                className="w-14 bg-white/[0.06] border border-white/[0.08] rounded px-2 py-1.5 text-sm text-white text-center placeholder-slate-600 focus:ring-1 focus:ring-primary outline-none"
              />
              <span className="text-xs text-slate-500">h</span>
            </div>
            <div className="flex items-center gap-1">
              <input
                type="number"
                min="0"
                max="59"
                value={manualMinutes}
                onChange={(e) => setManualMinutes(e.target.value)}
                placeholder="0"
                className="w-14 bg-white/[0.06] border border-white/[0.08] rounded px-2 py-1.5 text-sm text-white text-center placeholder-slate-600 focus:ring-1 focus:ring-primary outline-none"
              />
              <span className="text-xs text-slate-500">m</span>
            </div>
          </div>
          <input
            type="text"
            value={manualDescription}
            onChange={(e) => setManualDescription(e.target.value)}
            placeholder="What did you work on? (optional)"
            className="w-full bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:ring-1 focus:ring-primary outline-none mb-3"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setShowManualForm(false)}
              className="h-7 px-3 bg-white/5 hover:bg-white/10 text-slate-400 rounded-lg text-xs font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={submitManualEntry}
              disabled={submitting || ((parseInt(manualHours) || 0) * 60 + (parseInt(manualMinutes) || 0) < 1)}
              className="h-7 px-3 bg-primary hover:bg-blue-600 disabled:opacity-40 text-white rounded-lg text-xs font-medium transition-colors"
            >
              {submitting ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      )}

      {/* Time entries list */}
      {entries.length === 0 ? (
        <p className="text-xs text-slate-600 italic">No time entries yet</p>
      ) : (
        <div className="flex flex-col gap-2">
          {entries.map((entry) => {
            const src = sourceLabels[entry.source] || sourceLabels.manual
            return (
              <div
                key={entry.id}
                className="bg-white/[0.02] rounded-lg p-2.5 border border-white/[0.04] flex items-start justify-between group"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-sm font-medium text-white">
                      {formatDuration(entry.duration)}
                    </span>
                    <span className={cn('text-[10px] font-medium', src.color)}>
                      {src.label}
                    </span>
                  </div>
                  {entry.description && (
                    <p className="text-xs text-slate-400 truncate">{entry.description}</p>
                  )}
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] text-slate-600">
                      {entry.user?.name || 'System'}
                    </span>
                    <span className="text-[10px] text-slate-700">•</span>
                    <span className="text-[10px] text-slate-600">
                      {formatDate(entry.startedAt)}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => deleteEntry(entry.id)}
                  className="opacity-0 group-hover:opacity-100 text-slate-600 hover:text-red-400 transition-all shrink-0 ml-2"
                  title="Delete entry"
                >
                  <span className="material-symbols-outlined text-[14px]">delete</span>
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ============================================
// Small badge to show total time on task cards
// ============================================
export function TimeTrackingBadge({ totalMinutes }: { totalMinutes: number }) {
  if (!totalMinutes || totalMinutes <= 0) return null

  return (
    <span className="inline-flex items-center gap-0.5 text-[10px] text-blue-400 font-medium">
      <span className="material-symbols-outlined text-[12px]">schedule</span>
      {formatDuration(totalMinutes)}
    </span>
  )
}
