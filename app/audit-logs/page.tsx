'use client'

import { useState, useEffect, useCallback } from 'react'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface AuditLog {
  id: string
  entityType: string
  entityId: string
  action: 'create' | 'update' | 'delete'
  oldValue: Record<string, unknown> | null
  newValue: Record<string, unknown> | null
  userId: string | null
  timestamp: string
  user: {
    id: string
    name: string
    email: string
  } | null
}

interface AuditResponse {
  status: string
  data: AuditLog[]
  pagination: {
    limit: number
    offset: number
    total: number
  }
}

const actionIcons: Record<string, string> = {
  create: 'add_circle',
  update: 'edit',
  delete: 'delete',
}

const actionColors: Record<string, string> = {
  create: 'text-emerald-400',
  update: 'text-blue-400',
  delete: 'text-red-400',
}

const actionBg: Record<string, string> = {
  create: 'bg-emerald-500/10 border-emerald-500/20',
  update: 'bg-blue-500/10 border-blue-500/20',
  delete: 'bg-red-500/10 border-red-500/20',
}

const entityIcons: Record<string, string> = {
  tasks: 'task_alt',
  projects: 'folder_open',
  epics: 'rocket_launch',
  ideas: 'lightbulb',
  users: 'person',
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMin = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMin / 60)
  const diffDays = Math.floor(diffHours / 24)

  if (diffMin < 1) return 'Zojuist'
  if (diffMin < 60) return `${diffMin} min geleden`
  if (diffHours < 24) return `${diffHours} uur geleden`
  if (diffDays < 7) return `${diffDays} ${diffDays === 1 ? 'dag' : 'dagen'} geleden`

  return date.toLocaleDateString('nl-NL', {
    day: 'numeric',
    month: 'long',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    hour: '2-digit',
    minute: '2-digit',
  })
}

function getChangeSummary(log: AuditLog): string {
  if (log.action === 'create') {
    const title = (log.newValue as any)?.title || (log.newValue as any)?.name || 'item'
    return `Aangemaakt: ${title}`
  }
  if (log.action === 'delete') {
    const title = (log.oldValue as any)?.title || (log.oldValue as any)?.name || 'item'
    return `Verwijderd: ${title}`
  }
  if (log.action === 'update' && log.oldValue && log.newValue) {
    const changes: string[] = []
    const old = log.oldValue as Record<string, unknown>
    const newVal = log.newValue as Record<string, unknown>
    
    for (const key of Object.keys(newVal)) {
      if (JSON.stringify(old[key]) !== JSON.stringify(newVal[key])) {
        if (key === 'status') {
          changes.push(`status: ${old[key]} → ${newVal[key]}`)
        } else if (key === 'title' || key === 'name') {
          changes.push(`titel gewijzigd`)
        } else if (key !== 'updatedAt') {
          changes.push(key)
        }
      }
    }
    return changes.length > 0 ? changes.slice(0, 3).join(', ') : 'Gewijzigd'
  }
  return 'Gewijzigd'
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)
  const [pagination, setPagination] = useState({ limit: 50, offset: 0, total: 0 })
  const [filters, setFilters] = useState({
    entityType: '',
    action: '',
  })
  const [expandedLog, setExpandedLog] = useState<string | null>(null)

  const fetchLogs = useCallback(async () => {
    try {
      const params = new URLSearchParams()
      params.append('limit', pagination.limit.toString())
      params.append('offset', pagination.offset.toString())
      if (filters.entityType) params.append('entityType', filters.entityType)
      if (filters.action) params.append('action', filters.action)

      const data = await apiFetch<AuditResponse>(`/api/audit-logs?${params.toString()}`)
      setLogs(data.data)
      setPagination(data.pagination)
    } catch (err) {
      console.error('Failed to fetch audit logs:', err)
    } finally {
      setLoading(false)
    }
  }, [pagination.limit, pagination.offset, filters])

  useEffect(() => {
    fetchLogs()
  }, [fetchLogs])

  const handleFilterChange = (key: string, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
    setPagination((prev) => ({ ...prev, offset: 0 }))
  }

  const handlePageChange = (direction: 'prev' | 'next') => {
    setPagination((prev) => ({
      ...prev,
      offset: direction === 'next' 
        ? prev.offset + prev.limit 
        : Math.max(0, prev.offset - prev.limit),
    }))
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <span className="material-symbols-outlined text-3xl text-indigo-400">
            history
          </span>
          <div>
            <h1 className="text-2xl font-bold text-white">Audit Logs</h1>
            <p className="text-zinc-400 text-sm">
              {pagination.total} wijzigingen gevonden
            </p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-4 mb-6">
        <select
          value={filters.entityType}
          onChange={(e) => handleFilterChange('entityType', e.target.value)}
          className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Alle types</option>
          <option value="tasks">Tasks</option>
          <option value="projects">Projects</option>
          <option value="epics">Epics</option>
          <option value="ideas">Ideas</option>
        </select>

        <select
          value={filters.action}
          onChange={(e) => handleFilterChange('action', e.target.value)}
          className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Alle acties</option>
          <option value="create">Create</option>
          <option value="update">Update</option>
          <option value="delete">Delete</option>
        </select>
      </div>

      {/* Logs list */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500" />
        </div>
      ) : logs.length === 0 ? (
        <div className="text-center py-12 text-zinc-400">
          <span className="material-symbols-outlined text-4xl mb-2">inbox</span>
          <p>Geen audit logs gevonden</p>
        </div>
      ) : (
        <div className="space-y-2">
          {logs.map((log) => (
            <div
              key={log.id}
              className={cn(
                'border rounded-lg p-4 cursor-pointer transition-all',
                actionBg[log.action],
                expandedLog === log.id && 'ring-2 ring-indigo-500'
              )}
              onClick={() => setExpandedLog(expandedLog === log.id ? null : log.id)}
            >
              <div className="flex items-center gap-3">
                <span className={cn('material-symbols-outlined', actionColors[log.action])}>
                  {actionIcons[log.action]}
                </span>
                <span className="material-symbols-outlined text-zinc-400 text-lg">
                  {entityIcons[log.entityType] || 'article'}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-white font-medium capitalize">
                      {log.entityType}
                    </span>
                    <span className="text-zinc-500">•</span>
                    <span className="text-zinc-400 text-sm truncate">
                      {getChangeSummary(log)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-zinc-500 mt-1">
                    <span>{log.user?.name || 'System'}</span>
                    <span>•</span>
                    <span>{formatDate(log.timestamp)}</span>
                  </div>
                </div>
                <span className="material-symbols-outlined text-zinc-500">
                  {expandedLog === log.id ? 'expand_less' : 'expand_more'}
                </span>
              </div>

              {/* Expanded details */}
              {expandedLog === log.id && (
                <div className="mt-4 pt-4 border-t border-zinc-700/50">
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    {log.oldValue && (
                      <div>
                        <h4 className="text-zinc-400 mb-2 font-medium">Oude waarde</h4>
                        <pre className="bg-zinc-900/50 rounded p-3 text-xs text-zinc-300 overflow-auto max-h-48">
                          {JSON.stringify(log.oldValue, null, 2)}
                        </pre>
                      </div>
                    )}
                    {log.newValue && (
                      <div>
                        <h4 className="text-zinc-400 mb-2 font-medium">Nieuwe waarde</h4>
                        <pre className="bg-zinc-900/50 rounded p-3 text-xs text-zinc-300 overflow-auto max-h-48">
                          {JSON.stringify(log.newValue, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                  <div className="mt-3 text-xs text-zinc-500">
                    Entity ID: <code className="bg-zinc-800 px-1 rounded">{log.entityId}</code>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {pagination.total > pagination.limit && (
        <div className="flex items-center justify-between mt-6 pt-4 border-t border-zinc-800">
          <button
            onClick={() => handlePageChange('prev')}
            disabled={pagination.offset === 0}
            className="flex items-center gap-2 px-4 py-2 bg-zinc-800 rounded-lg text-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-zinc-700 transition-colors"
          >
            <span className="material-symbols-outlined">chevron_left</span>
            Vorige
          </button>
          <span className="text-zinc-400 text-sm">
            {pagination.offset + 1} - {Math.min(pagination.offset + pagination.limit, pagination.total)} van {pagination.total}
          </span>
          <button
            onClick={() => handlePageChange('next')}
            disabled={pagination.offset + pagination.limit >= pagination.total}
            className="flex items-center gap-2 px-4 py-2 bg-zinc-800 rounded-lg text-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-zinc-700 transition-colors"
          >
            Volgende
            <span className="material-symbols-outlined">chevron_right</span>
          </button>
        </div>
      )}
    </div>
  )
}
