'use client'

import { useEffect, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { apiFetch } from '@/lib/api'

interface Project {
  id: string
  name: string
}

interface EpicData {
  id?: string
  title: string
  description?: string | null
  projectId: string
  status: string
}

interface EpicDialogProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  epic?: EpicData | null
}

const statuses = [
  { value: 'planned', label: 'Planned' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
]

export function EpicDialog({ open, onClose, onSaved, epic }: EpicDialogProps) {
  const isEdit = !!epic?.id
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [projectId, setProjectId] = useState('')
  const [status, setStatus] = useState('planned')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const [projectsList, setProjectsList] = useState<Project[]>([])

  useEffect(() => {
    if (!open) return
    apiFetch<Project[]>('/api/projects').then(setProjectsList)
  }, [open])

  useEffect(() => {
    if (epic) {
      setTitle(epic.title || '')
      setDescription(epic.description || '')
      setProjectId(epic.projectId || '')
      setStatus(epic.status || 'planned')
    } else {
      setTitle('')
      setDescription('')
      setProjectId('')
      setStatus('planned')
    }
    setError('')
  }, [epic, open])

  async function handleSave() {
    if (!title.trim()) { setError('Title is required'); return }
    if (!projectId) { setError('Project is required'); return }

    setSaving(true)
    setError('')

    try {
      if (isEdit) {
        await apiFetch(`/api/epics/${epic!.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim() || undefined,
            status,
          }),
        })
      } else {
        await apiFetch('/api/epics', {
          method: 'POST',
          body: JSON.stringify({
            projectId,
            title: title.trim(),
            description: description.trim() || undefined,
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
    if (!epic?.id) return
    setDeleting(true)
    try {
      await apiFetch(`/api/epics/${epic.id}`, { method: 'DELETE' })
      onSaved()
      onClose()
    } catch (err: any) {
      setError(err.message || 'Failed to delete')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? 'Edit Epic' : 'New Epic'}>
      <div className="flex flex-col gap-4">
        {error && (
          <div className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Epic title..."
            className="w-full bg-white/5 border border-white/[0.08] rounded-lg px-3 py-2.5 text-white text-sm placeholder:text-slate-600 focus:border-primary/50 focus:outline-none transition-colors"
            autoFocus
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What does this epic cover?"
            rows={3}
            className="w-full bg-white/5 border border-white/[0.08] rounded-lg px-3 py-2.5 text-white text-sm placeholder:text-slate-600 focus:border-primary/50 focus:outline-none transition-colors resize-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Project</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              disabled={isEdit}
              className="w-full bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-3 py-2.5 text-white text-sm focus:border-primary/50 focus:outline-none transition-colors disabled:opacity-50"
            >
              <option value="" className="bg-[#1a1a1a] text-slate-300">Select project...</option>
              {projectsList.map((p) => (
                <option key={p.id} value={p.id} className="bg-[#1a1a1a] text-slate-300">{p.name}</option>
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
        </div>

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
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Epic'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
