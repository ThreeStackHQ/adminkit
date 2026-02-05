'use client'

import { useState, useEffect } from 'react'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface Task {
  id: string
  displayId: string | null
  title: string
  status: string
}

interface TaskBlockerSelectorProps {
  taskId: string
  onBlockerAdded: () => void
  onCancel: () => void
}

export function TaskBlockerSelector({ taskId, onBlockerAdded, onCancel }: TaskBlockerSelectorProps) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    apiFetch<Task[]>('/api/tasks?limit=100')
      .then((data) => setTasks(data.filter((t) => t.id !== taskId)))
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [taskId])

  const filteredTasks = tasks.filter((task) => {
    const query = searchQuery.toLowerCase()
    return (
      task.title.toLowerCase().includes(query) ||
      task.displayId?.toLowerCase().includes(query)
    )
  })

  async function addBlocker(blockedByTaskId: string) {
    setAdding(true)
    try {
      await apiFetch(`/api/tasks/${taskId}/blockers`, {
        method: 'POST',
        body: JSON.stringify({ blockedByTaskId }),
      })
      onBlockerAdded()
    } catch (err) {
      console.error('Failed to add blocker:', err)
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="bg-white/[0.03] rounded-lg border border-white/[0.08] p-3">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-xs font-medium text-slate-300">Add Blocker</h4>
        <button
          onClick={onCancel}
          className="text-slate-500 hover:text-white transition-colors"
        >
          <span className="material-symbols-outlined text-[16px]">close</span>
        </button>
      </div>

      <input
        type="text"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder="Search tasks..."
        className="w-full bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all mb-2"
        autoFocus
      />

      {loading ? (
        <div className="text-xs text-slate-500 text-center py-4">Loading...</div>
      ) : filteredTasks.length === 0 ? (
        <div className="text-xs text-slate-500 text-center py-4">No tasks found</div>
      ) : (
        <div className="max-h-[200px] overflow-y-auto flex flex-col gap-1">
          {filteredTasks.slice(0, 20).map((task) => (
            <button
              key={task.id}
              onClick={() => addBlocker(task.id)}
              disabled={adding}
              className={cn(
                'text-left px-3 py-2 rounded-lg text-xs transition-colors',
                'bg-white/[0.02] hover:bg-white/[0.06] border border-white/[0.04]',
                'disabled:opacity-50 disabled:cursor-not-allowed'
              )}
            >
              <div className="flex items-center gap-2">
                {task.displayId && (
                  <span className="font-mono text-slate-500">{task.displayId}</span>
                )}
                <span className="text-slate-300 truncate">{task.title}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
