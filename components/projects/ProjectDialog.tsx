'use client'

import { useEffect, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { apiFetch } from '@/lib/api'

interface ProjectData {
  id?: string
  name: string
  description?: string | null
  businessUnit?: string | null
  status: string
  githubRepo?: string | null
  githubOwner?: string | null
}

interface ProjectDialogProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  project?: ProjectData | null
}

const businessUnits = [
  { value: 'codevier', label: 'CodeVier' },
  { value: 'solvematiq', label: 'SolveMatiq' },
  { value: 'servematiq', label: 'ServeMatiq' },
]

const statuses = [
  { value: 'draft', label: 'Draft' },
  { value: 'provisioning', label: 'Provisioning' },
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
]

export function ProjectDialog({ open, onClose, onSaved, project }: ProjectDialogProps) {
  const isEdit = !!project?.id
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [businessUnit, setBusinessUnit] = useState('codevier')
  const [status, setStatus] = useState('draft')
  const [githubRepo, setGithubRepo] = useState('')
  const [githubOwner, setGithubOwner] = useState('CodeVier')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (project) {
      setName(project.name || '')
      setDescription(project.description || '')
      setBusinessUnit(project.businessUnit || 'codevier')
      setStatus(project.status || 'draft')
      setGithubRepo(project.githubRepo || '')
      setGithubOwner(project.githubOwner || 'CodeVier')
    } else {
      setName('')
      setDescription('')
      setBusinessUnit('codevier')
      setStatus('draft')
      setGithubRepo('')
      setGithubOwner('CodeVier')
    }
    setError('')
  }, [project, open])

  async function handleSave() {
    if (!name.trim()) { setError('Name is required'); return }

    setSaving(true)
    setError('')

    try {
      const payload: Record<string, any> = {
        name: name.trim(),
        description: description.trim() || null,
        businessUnit,
        status,
      }
      
      if (githubRepo.trim()) {
        payload.githubRepo = githubRepo.trim()
        payload.githubOwner = githubOwner.trim() || 'CodeVier'
      }

      if (isEdit) {
        await apiFetch(`/api/projects/${project!.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
      } else {
        await apiFetch('/api/projects', {
          method: 'POST',
          body: JSON.stringify(payload),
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
    if (!project?.id) return
    setDeleting(true)
    try {
      await apiFetch(`/api/projects/${project.id}`, { method: 'DELETE' })
      onSaved()
      onClose()
    } catch (err: any) {
      setError(err.message || 'Failed to delete')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? 'Edit Project' : 'New Project'}>
      <div className="flex flex-col gap-4">
        {error && (
          <div className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Project name..."
            className="w-full bg-white/5 border border-white/[0.08] rounded-lg px-3 py-2.5 text-white text-sm placeholder:text-slate-600 focus:border-primary/50 focus:outline-none transition-colors"
            autoFocus
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this project about?"
            rows={3}
            className="w-full bg-white/5 border border-white/[0.08] rounded-lg px-3 py-2.5 text-white text-sm placeholder:text-slate-600 focus:border-primary/50 focus:outline-none transition-colors resize-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Business Unit</label>
            <select
              value={businessUnit}
              onChange={(e) => setBusinessUnit(e.target.value)}
              className="w-full bg-[#1a1a1a] border border-white/[0.08] rounded-lg px-3 py-2.5 text-white text-sm focus:border-primary/50 focus:outline-none transition-colors"
            >
              {businessUnits.map((bu) => (
                <option key={bu.value} value={bu.value} className="bg-[#1a1a1a] text-slate-300">{bu.label}</option>
              ))}
            </select>
          </div>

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
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">GitHub Owner</label>
            <input
              type="text"
              value={githubOwner}
              onChange={(e) => setGithubOwner(e.target.value)}
              placeholder="CodeVier"
              className="w-full bg-white/5 border border-white/[0.08] rounded-lg px-3 py-2.5 text-white text-sm placeholder:text-slate-600 focus:border-primary/50 focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">GitHub Repo</label>
            <input
              type="text"
              value={githubRepo}
              onChange={(e) => setGithubRepo(e.target.value)}
              placeholder="repository-name"
              className="w-full bg-white/5 border border-white/[0.08] rounded-lg px-3 py-2.5 text-white text-sm placeholder:text-slate-600 focus:border-primary/50 focus:outline-none transition-colors"
            />
          </div>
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
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Project'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
