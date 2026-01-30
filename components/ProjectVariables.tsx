'use client'

import { useState, useEffect, useCallback } from 'react'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'

interface Variable {
  id: string
  projectId: string
  key: string
  value: string // masked if isSecret
  description: string | null
  isSecret: boolean
  createdAt: string
  updatedAt: string
}

interface ProjectVariablesProps {
  projectId: string
  projectName: string
}

export default function ProjectVariables({ projectId, projectName }: ProjectVariablesProps) {
  const [variables, setVariables] = useState<Variable[]>([])
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Form state
  const [formKey, setFormKey] = useState('')
  const [formValue, setFormValue] = useState('')
  const [formDescription, setFormDescription] = useState('')
  const [formIsSecret, setFormIsSecret] = useState(true)

  const loadVariables = useCallback(async () => {
    try {
      const data = await apiFetch<Variable[]>(`/api/projects/${projectId}/variables`)
      setVariables(data)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => {
    loadVariables()
  }, [loadVariables])

  function resetForm() {
    setFormKey('')
    setFormValue('')
    setFormDescription('')
    setFormIsSecret(true)
    setShowAdd(false)
    setEditId(null)
    setError(null)
  }

  function startEdit(v: Variable) {
    setEditId(v.id)
    setFormKey(v.key)
    setFormValue('')
    setFormDescription(v.description || '')
    setFormIsSecret(v.isSecret)
    setShowAdd(true)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)

    try {
      if (editId) {
        const body: any = {
          description: formDescription || null,
          isSecret: formIsSecret,
        }
        if (formKey) body.key = formKey
        if (formValue) body.value = formValue
        await apiFetch(`/api/projects/${projectId}/variables/${editId}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        })
      } else {
        await apiFetch(`/api/projects/${projectId}/variables`, {
          method: 'POST',
          body: JSON.stringify({
            key: formKey,
            value: formValue,
            description: formDescription || undefined,
            isSecret: formIsSecret,
          }),
        })
      }

      resetForm()
      await loadVariables()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Delete this variable?')) return
    setDeleting(id)
    try {
      await apiFetch(`/api/projects/${projectId}/variables/${id}`, { method: 'DELETE' })
      setVariables((prev) => prev.filter((v) => v.id !== id))
    } catch (err: any) {
      setError(err.message)
    } finally {
      setDeleting(null)
    }
  }

  return (
    <div className="bg-glass-dark rounded-xl border border-white/[0.08] overflow-hidden">
      <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.02]">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[20px] text-slate-400">data_object</span>
          <h3 className="text-white font-medium">
            Variables
            {variables.length > 0 && (
              <span className="ml-2 text-xs text-slate-500 font-normal">({variables.length})</span>
            )}
          </h3>
        </div>
        <button
          onClick={() => {
            resetForm()
            setShowAdd(true)
          }}
          className="flex items-center gap-1 h-7 px-3 bg-primary/10 hover:bg-primary/20 border border-primary/20 text-primary rounded-lg text-xs font-medium transition-colors"
        >
          <span className="material-symbols-outlined text-[14px]">add</span>
          Add Variable
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="mx-5 mt-4 flex items-center gap-2 px-3 py-2 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-xs">
          <span className="material-symbols-outlined text-[14px]">error</span>
          {error}
          <button onClick={() => setError(null)} className="ml-auto">
            <span className="material-symbols-outlined text-[14px]">close</span>
          </button>
        </div>
      )}

      {/* Add/Edit Form */}
      {showAdd && (
        <form onSubmit={handleSubmit} className="px-5 py-4 border-b border-white/[0.08] bg-primary/[0.02]">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Key</label>
              <input
                type="text"
                value={formKey}
                onChange={(e) => setFormKey(e.target.value)}
                placeholder="e.g. DATABASE_URL"
                required
                className="w-full h-8 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-xs text-white placeholder-slate-600 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Value {editId && <span className="text-slate-600">(leave empty to keep)</span>}
              </label>
              <input
                type="password"
                value={formValue}
                onChange={(e) => setFormValue(e.target.value)}
                placeholder={editId ? '••••••••' : 'Enter value'}
                required={!editId}
                className="w-full h-8 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-xs text-white placeholder-slate-600 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Description (optional)</label>
              <input
                type="text"
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="What is this variable for?"
                className="w-full h-8 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-xs text-white placeholder-slate-600 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none"
              />
            </div>
            <div className="flex items-end gap-3">
              <label className="flex items-center gap-2 cursor-pointer h-8">
                <input
                  type="checkbox"
                  checked={formIsSecret}
                  onChange={(e) => setFormIsSecret(e.target.checked)}
                  className="rounded border-white/[0.08] bg-white/5 text-primary focus:ring-primary/50"
                />
                <span className="text-xs text-slate-400">Secret (mask in UI)</span>
              </label>
            </div>
          </div>
          <div className="flex items-center gap-2 mt-3">
            <button
              type="submit"
              disabled={saving}
              className="h-7 px-3 bg-primary hover:bg-blue-600 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors"
            >
              {saving ? 'Saving...' : editId ? 'Update' : 'Add Variable'}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="h-7 px-3 bg-white/5 hover:bg-white/10 text-slate-400 rounded-lg text-xs font-medium transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Variables list */}
      {loading ? (
        <div className="py-8 text-center text-slate-500 text-sm">Loading variables...</div>
      ) : variables.length === 0 && !showAdd ? (
        <div className="py-8 text-center">
          <span className="material-symbols-outlined text-[32px] text-slate-700 mb-2 block">data_object</span>
          <p className="text-slate-500 text-xs">No variables configured for this project.</p>
        </div>
      ) : (
        <div className="divide-y divide-white/[0.06]">
          {variables.map((v) => (
            <div
              key={v.id}
              className="px-5 py-3 flex items-center gap-3 hover:bg-white/[0.02] transition-colors group"
            >
              <div className={cn(
                'w-7 h-7 rounded flex items-center justify-center flex-shrink-0',
                v.isSecret ? 'bg-red-500/10' : 'bg-green-500/10'
              )}>
                <span className={cn(
                  'material-symbols-outlined text-[14px]',
                  v.isSecret ? 'text-red-400' : 'text-green-400'
                )}>
                  {v.isSecret ? 'lock' : 'lock_open'}
                </span>
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <code className="text-xs text-white font-mono font-medium">{v.key}</code>
                  <span className="text-slate-700">=</span>
                  <code className="text-xs text-slate-500 font-mono truncate">
                    {v.value}
                  </code>
                </div>
                {v.description && (
                  <p className="text-[10px] text-slate-600 mt-0.5">{v.description}</p>
                )}
              </div>

              <div className="flex items-center gap-1 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={() => startEdit(v)}
                  className="w-7 h-7 rounded flex items-center justify-center text-slate-500 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">edit</span>
                </button>
                <button
                  onClick={() => handleDelete(v.id)}
                  disabled={deleting === v.id}
                  className="w-7 h-7 rounded flex items-center justify-center text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {deleting === v.id ? 'hourglass_empty' : 'delete'}
                  </span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
