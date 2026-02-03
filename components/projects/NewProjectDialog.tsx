'use client'

import { useState, useEffect } from 'react'
import { Modal } from '@/components/ui/Modal'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface BusinessUnit {
  id: string
  name: string
  slug: string
}

interface NewProjectDialogProps {
  open: boolean
  onClose: () => void
  onCreated: () => void
}

const businessUnitOptions = [
  { value: 'codevier', label: 'CodeVier' },
  { value: 'solvematiq', label: 'SolveMatiq' },
  { value: 'servematiq', label: 'ServeMatiq' },
]

export function NewProjectDialog({ open, onClose, onCreated }: NewProjectDialogProps) {
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [description, setDescription] = useState('')
  const [businessUnit, setBusinessUnit] = useState('codevier')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // Auto-generate slug from name
  useEffect(() => {
    const generated = name
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 100)
    setSlug(generated)
  }, [name])

  // Reset form when dialog opens
  useEffect(() => {
    if (open) {
      setName('')
      setSlug('')
      setDescription('')
      setBusinessUnit('codevier')
      setError('')
    }
  }, [open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !slug.trim()) {
      setError('Name and slug are required')
      return
    }

    setSaving(true)
    setError('')

    try {
      await apiFetch('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim(),
          description: description.trim() || undefined,
          businessUnit,
        }),
      })
      onCreated()
      onClose()
    } catch (err: any) {
      setError(err.message || 'Failed to create project')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="New Project" size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">
            {error}
          </div>
        )}

        {/* Name */}
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1.5">
            Project Name <span className="text-red-400">*</span>
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="My Awesome Project"
            className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary"
            autoFocus
          />
        </div>

        {/* Slug */}
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1.5">
            Slug <span className="text-red-400">*</span>
          </label>
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
            placeholder="my-awesome-project"
            className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary font-mono text-sm"
          />
          <p className="mt-1 text-xs text-slate-500">Used in URLs. Lowercase letters, numbers, and hyphens only.</p>
        </div>

        {/* Business Unit */}
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1.5">
            Business Unit
          </label>
          <select
            value={businessUnit}
            onChange={(e) => setBusinessUnit(e.target.value)}
            className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary"
          >
            {businessUnitOptions.map((bu) => (
              <option key={bu.value} value={bu.value} className="bg-[#1a1a1a]">
                {bu.label}
              </option>
            ))}
          </select>
        </div>

        {/* Description */}
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1.5">
            Description
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this project about?"
            rows={3}
            className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary resize-none"
          />
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white hover:bg-white/5 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !name.trim() || !slug.trim()}
            className={cn(
              'px-4 py-2 text-sm font-medium rounded-lg transition-all',
              saving || !name.trim() || !slug.trim()
                ? 'bg-primary/50 text-white/50 cursor-not-allowed'
                : 'bg-primary hover:bg-blue-600 text-white'
            )}
          >
            {saving ? 'Creating...' : 'Create Project'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
