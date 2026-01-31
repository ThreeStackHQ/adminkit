'use client'

import { useEffect, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface Project {
  id: string
  name: string
}

interface Epic {
  id: string
  title: string
  projectId: string
}

interface User {
  id: string
  name: string
  email: string
}

interface TaskData {
  id?: string
  title: string
  description?: string
  projectId: string
  epicId?: string | null
  assigneeId?: string | null
  priority: string
  status: string
  isCodeTask?: boolean
}

interface TaskDialogProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  task?: TaskData | null // null = create mode
}

const priorities = [
  { value: 'low', label: 'Low', color: 'bg-slate-500' },
  { value: 'medium', label: 'Medium', color: 'bg-yellow-500' },
  { value: 'high', label: 'High', color: 'bg-orange-500' },
  { value: 'critical', label: 'Critical', color: 'bg-red-500' },
]

const statuses = [
  { value: 'backlog', label: 'Backlog' },
  { value: 'todo', label: 'To Do' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'review', label: 'Review' },
  { value: 'done', label: 'Done' },
]

export function TaskDialog({ open, onClose, onSaved, task }: TaskDialogProps) {
  const isEdit = !!task?.id
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [projectId, setProjectId] = useState('')
  const [epicId, setEpicId] = useState('')
  const [assigneeId, setAssigneeId] = useState('')
  const [priority, setPriority] = useState('medium')
  const [status, setStatus] = useState('backlog')
  const [isCodeTask, setIsCodeTask] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  const [projectsList, setProjectsList] = useState<Project[]>([])
  const [epicsList, setEpicsList] = useState<Epic[]>([])
  const [usersList, setUsersList] = useState<User[]>([])

  // Load dropdown data
  useEffect(() => {
    if (!open) return
    Promise.all([
      apiFetch<Project[]>('/api/projects'),
      apiFetch<Epic[]>('/api/epics'),
      apiFetch<User[]>('/api/users'),
    ]).then(([p, e, u]) => {
      setProjectsList(p)
      setEpicsList(e)
      setUsersList(u)
    })
  }, [open])

  // Populate form when editing
  useEffect(() => {
    if (task) {
      setTitle(task.title || '')
      setDescription(task.description || '')
      setProjectId(task.projectId || '')
      setEpicId(task.epicId || '')
      setAssigneeId(task.assigneeId || '')
      setPriority(task.priority || 'medium')
      setStatus(task.status || 'backlog')
      setIsCodeTask(task.isCodeTask ?? true)
    } else {
      setTitle('')
      setDescription('')
      setProjectId('')
      setEpicId('')
      setAssigneeId('')
      setPriority('medium')
      setStatus('backlog')
      setIsCodeTask(true)
    }
    setError('')
  }, [task, open])

  const filteredEpics = projectId
    ? epicsList.filter((e) => e.projectId === projectId)
    : epicsList

  async function handleSave() {
    if (!title.trim()) { setError('Title is required'); return }
    if (!projectId) { setError('Project is required'); return }

    setSaving(true)
    setError('')

    try {
      if (isEdit) {
        await apiFetch(`/api/tasks/${task!.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim() || undefined,
            epicId: epicId || null,
            assigneeId: assigneeId || null,
            priority,
            status,
            isCodeTask,
          }),
        })
      } else {
        await apiFetch('/api/tasks', {
          method: 'POST',
          body: JSON.stringify({
            projectId,
            epicId: epicId || undefined,
            title: title.trim(),
            description: description.trim() || undefined,
            priority,
            isCodeTask,
          }),
        })
      }
      onSaved()
      onClose()
    } catch (err: any) {
      setError(err.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!task?.id) return
    setDeleting(true)
    try {
      await apiFetch(`/api/tasks/${task.id}`, { method: 'DELETE' })
      onSaved()
      onClose()
    } catch (err: any) {
      setError(err.message || 'Failed to delete')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? 'Edit Task' : 'New Task'} size="lg">
      <div className="flex flex-col gap-4">
        {error && (
          <div className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">
            {error}
          </div>
        )}

        {/* Title */}
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What needs to be done?"
            className="w-full bg-white/5 border border-white/[0.08] rounded-lg px-3 py-2.5 text-white text-sm placeholder:text-slate-600 focus:border-primary/50 focus:outline-none transition-colors"
            autoFocus
          />
        </div>

        {/* Description */}
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Additional details..."
            rows={3}
            className="w-full bg-white/5 border border-white/[0.08] rounded-lg px-3 py-2.5 text-white text-sm placeholder:text-slate-600 focus:border-primary/50 focus:outline-none transition-colors resize-none"
          />
        </div>

        {/* Project + Epic row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Project</label>
            <select
              value={projectId}
              onChange={(e) => { setProjectId(e.target.value); setEpicId('') }}
              disabled={isEdit}
              className="w-full bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-3 py-2.5 text-white text-sm focus:border-primary/50 focus:outline-none transition-colors disabled:opacity-50"
            >
              <option value="" className="bg-[#1a1a1a] text-slate-300">Select project...</option>
              {projectsList.map((p) => (
                <option key={p.id} value={p.id} className="bg-[#1a1a1a] text-slate-300">{p.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Epic</label>
            <select
              value={epicId}
              onChange={(e) => setEpicId(e.target.value)}
              className="w-full bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-3 py-2.5 text-white text-sm focus:border-primary/50 focus:outline-none transition-colors"
            >
              <option value="" className="bg-[#1a1a1a] text-slate-300">No epic</option>
              {filteredEpics.map((e) => (
                <option key={e.id} value={e.id} className="bg-[#1a1a1a] text-slate-300">{e.title}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Priority + Status + Assignee row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="w-full bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-3 py-2.5 text-white text-sm focus:border-primary/50 focus:outline-none transition-colors"
            >
              {priorities.map((p) => (
                <option key={p.value} value={p.value} className="bg-[#1a1a1a] text-slate-300">{p.label}</option>
              ))}
            </select>
          </div>

          {isEdit && (
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-3 py-2.5 text-white text-sm focus:border-primary/50 focus:outline-none transition-colors"
              >
                {statuses.map((s) => (
                  <option key={s.value} value={s.value} className="bg-[#1a1a1a] text-slate-300">{s.label}</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Assignee</label>
            <select
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="w-full bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-3 py-2.5 text-white text-sm focus:border-primary/50 focus:outline-none transition-colors"
            >
              <option value="" className="bg-[#1a1a1a] text-slate-300">Unassigned</option>
              {usersList.map((u) => (
                <option key={u.id} value={u.id} className="bg-[#1a1a1a] text-slate-300">{u.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Task Type Toggle */}
        <div className="flex items-center gap-3">
          <label className="block text-xs font-medium text-slate-400">Type</label>
          <div className="flex rounded-lg border border-white/[0.08] overflow-hidden">
            <button
              type="button"
              onClick={() => setIsCodeTask(true)}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors',
                isCodeTask
                  ? 'bg-primary/20 text-primary border-r border-white/[0.08]'
                  : 'bg-white/5 text-slate-400 hover:text-white border-r border-white/[0.08]'
              )}
            >
              <span className="material-symbols-outlined text-[14px]">code</span>
              Code
            </button>
            <button
              type="button"
              onClick={() => setIsCodeTask(false)}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors',
                !isCodeTask
                  ? 'bg-purple-500/20 text-purple-400'
                  : 'bg-white/5 text-slate-400 hover:text-white'
              )}
            >
              <span className="material-symbols-outlined text-[14px]">task</span>
              Non-Code
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between pt-3 border-t border-white/[0.08]">
          <div>
            {isEdit && (
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="flex items-center gap-1.5 px-3 py-2 text-red-400 hover:bg-red-500/10 rounded-lg text-sm transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">delete</span>
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-slate-400 hover:text-white hover:bg-white/5 rounded-lg text-sm transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 px-4 py-2 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-all shadow-[0_0_20px_-5px_rgba(60,131,246,0.5)] disabled:opacity-50"
            >
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
