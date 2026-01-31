'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'

interface Credential {
  id: string
  name: string
  key: string
  description: string | null
  category: string
  hasValue: boolean
  createdAt: string
  updatedAt: string
}

const categoryConfig: Record<string, { label: string; icon: string; bg: string; text: string }> = {
  api_key: { label: 'API Key', icon: 'key', bg: 'bg-blue-500/10 border-blue-500/20', text: 'text-blue-400' },
  token: { label: 'Token', icon: 'token', bg: 'bg-purple-500/10 border-purple-500/20', text: 'text-purple-400' },
  secret: { label: 'Secret', icon: 'lock', bg: 'bg-red-500/10 border-red-500/20', text: 'text-red-400' },
  certificate: { label: 'Certificate', icon: 'verified_user', bg: 'bg-green-500/10 border-green-500/20', text: 'text-green-400' },
  other: { label: 'Other', icon: 'more_horiz', bg: 'bg-slate-500/10 border-slate-500/20', text: 'text-slate-400' },
}

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

export default function CredentialsPage() {
  const [credentials, setCredentials] = useState<Credential[]>([])
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [revealedValues, setRevealedValues] = useState<Record<string, string>>({})
  const [revealing, setRevealing] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Form state
  const [formName, setFormName] = useState('')
  const [formKey, setFormKey] = useState('')
  const [formValue, setFormValue] = useState('')
  const [formDescription, setFormDescription] = useState('')
  const [formCategory, setFormCategory] = useState('api_key')

  const loadCredentials = useCallback(async () => {
    try {
      const data = await apiFetch<Credential[]>('/api/credentials')
      setCredentials(data)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadCredentials()
  }, [loadCredentials])

  function resetForm() {
    setFormName('')
    setFormKey('')
    setFormValue('')
    setFormDescription('')
    setFormCategory('api_key')
    setShowAdd(false)
    setEditId(null)
    setError(null)
  }

  function startEdit(cred: Credential) {
    setEditId(cred.id)
    setFormName(cred.name)
    setFormKey(cred.key)
    setFormValue('') // Don't pre-fill value
    setFormDescription(cred.description || '')
    setFormCategory(cred.category)
    setShowAdd(true)
  }

  // Auto-generate key from name
  function handleNameChange(name: string) {
    setFormName(name)
    if (!editId) {
      // Only auto-generate for new credentials
      const slug = name
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
      setFormKey(slug)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)

    try {
      if (editId) {
        // Update
        const body: any = { name: formName, category: formCategory, description: formDescription || null }
        if (formValue) body.value = formValue
        await apiFetch(`/api/credentials/${editId}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        })
      } else {
        // Create
        await apiFetch('/api/credentials', {
          method: 'POST',
          body: JSON.stringify({
            name: formName,
            key: formKey,
            value: formValue,
            description: formDescription || undefined,
            category: formCategory,
          }),
        })
      }

      resetForm()
      await loadCredentials()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Are you sure you want to delete this credential? This cannot be undone.')) return
    setDeleting(id)
    try {
      await apiFetch(`/api/credentials/${id}`, { method: 'DELETE' })
      setCredentials((prev) => prev.filter((c) => c.id !== id))
      // Clear revealed value if any
      setRevealedValues((prev) => {
        const next = { ...prev }
        delete next[id]
        return next
      })
    } catch (err: any) {
      setError(err.message)
    } finally {
      setDeleting(null)
    }
  }

  async function handleReveal(id: string) {
    if (revealedValues[id]) {
      // Toggle off
      setRevealedValues((prev) => {
        const next = { ...prev }
        delete next[id]
        return next
      })
      return
    }

    setRevealing(id)
    try {
      const data = await apiFetch<{ value: string }>(`/api/credentials/${id}/reveal`)
      setRevealedValues((prev) => ({ ...prev, [id]: data.value }))
      // Auto-hide after 30 seconds
      setTimeout(() => {
        setRevealedValues((prev) => {
          const next = { ...prev }
          delete next[id]
          return next
        })
      }, 30000)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setRevealing(null)
    }
  }

  return (
    <div className="max-w-[1200px] mx-auto flex flex-col gap-4 sm:gap-6">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-1.5 text-sm">
        <Link href="/settings" className="text-slate-500 hover:text-white transition-colors">
          Settings
        </Link>
        <span className="material-symbols-outlined text-[16px] text-slate-600">chevron_right</span>
        <span className="text-white font-medium">Credentials Vault</span>
      </div>

      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[24px] text-primary">shield_lock</span>
            <h1 className="text-xl sm:text-2xl font-bold text-white">Credentials Vault</h1>
          </div>
          <p className="text-sm text-slate-400">
            Manage organization-wide API keys, tokens, and secrets. All values are AES-256 encrypted.
          </p>
        </div>
        <button
          onClick={() => {
            resetForm()
            setShowAdd(true)
          }}
          className="flex items-center gap-1.5 h-9 px-4 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          Add Credential
        </button>
      </header>

      {/* Error banner */}
      {error && (
        <div className="flex items-center gap-2 px-4 py-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">
          <span className="material-symbols-outlined text-[18px]">error</span>
          {error}
          <button onClick={() => setError(null)} className="ml-auto text-red-400 hover:text-white">
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}

      {/* Add/Edit Form */}
      {showAdd && (
        <form
          onSubmit={handleSubmit}
          className="bg-glass-dark backdrop-blur-md rounded-xl border border-primary/30 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-white/[0.08] bg-primary/5">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-primary">
                {editId ? 'edit' : 'add_circle'}
              </span>
              <h3 className="text-white font-medium">
                {editId ? 'Edit Credential' : 'New Credential'}
              </h3>
            </div>
          </div>
          <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Name</label>
              <input
                type="text"
                value={formName}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Resend API Key"
                required
                className="w-full h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-sm text-white placeholder-slate-600 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Key (UPPER_SNAKE_CASE)</label>
              <input
                type="text"
                value={formKey}
                onChange={(e) => setFormKey(e.target.value.toUpperCase())}
                placeholder="e.g. RESEND_API_KEY"
                required
                disabled={!!editId}
                className={cn(
                  'w-full h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-sm text-white placeholder-slate-600 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all font-mono',
                  editId && 'opacity-50 cursor-not-allowed'
                )}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Value {editId && <span className="text-slate-600">(leave empty to keep current)</span>}
              </label>
              <input
                type="password"
                value={formValue}
                onChange={(e) => setFormValue(e.target.value)}
                placeholder={editId ? '••••••••' : 'Enter secret value'}
                required={!editId}
                className="w-full h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-sm text-white placeholder-slate-600 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Category</label>
              <select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value)}
                className="w-full h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-sm text-white focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all"
              >
                {Object.entries(categoryConfig).map(([value, cfg]) => (
                  <option key={value} value={value} className="bg-slate-900">
                    {cfg.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Description (optional)</label>
              <input
                type="text"
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="What is this credential used for?"
                className="w-full h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-sm text-white placeholder-slate-600 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all"
              />
            </div>
          </div>
          <div className="px-5 py-3 border-t border-white/[0.08] flex items-center gap-3 bg-white/[0.01]">
            <button
              type="submit"
              disabled={saving}
              className="h-8 px-4 bg-primary hover:bg-blue-600 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors"
            >
              {saving ? 'Saving...' : editId ? 'Update Credential' : 'Create Credential'}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="h-8 px-4 bg-white/5 hover:bg-white/10 text-slate-400 rounded-lg text-xs font-medium transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Credentials Table */}
      <div className="bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.02]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-slate-400">vpn_key</span>
            <h3 className="text-white font-medium">
              Credentials
              {credentials.length > 0 && (
                <span className="ml-2 text-xs text-slate-500 font-normal">
                  ({credentials.length})
                </span>
              )}
            </h3>
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-slate-500 text-sm">Loading credentials...</div>
        ) : credentials.length === 0 ? (
          <div className="py-12 text-center">
            <span className="material-symbols-outlined text-[48px] text-slate-700 mb-3 block">lock</span>
            <p className="text-slate-400 text-sm mb-1">No credentials yet</p>
            <p className="text-slate-600 text-xs">
              Add your first org-wide API key or secret to the vault.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {credentials.map((cred) => {
              const cat = categoryConfig[cred.category] || categoryConfig.other
              const isRevealed = !!revealedValues[cred.id]
              const isRevealing = revealing === cred.id
              const isDeleting = deleting === cred.id

              return (
                <div
                  key={cred.id}
                  className="px-3 py-3 sm:px-5 sm:py-4 flex items-center gap-3 sm:gap-4 hover:bg-white/[0.02] transition-colors group"
                >
                  {/* Category icon */}
                  <div
                    className={cn(
                      'w-10 h-10 rounded-lg flex items-center justify-center border flex-shrink-0',
                      cat.bg
                    )}
                  >
                    <span className={cn('material-symbols-outlined text-[20px]', cat.text)}>
                      {cat.icon}
                    </span>
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-white">{cred.name}</span>
                      <span className={cn('text-[10px] px-1.5 py-0.5 rounded border font-medium', cat.bg, cat.text)}>
                        {cat.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <code className="text-xs text-slate-500 font-mono">{cred.key}</code>
                      {cred.description && (
                        <>
                          <span className="text-slate-700">·</span>
                          <span className="text-xs text-slate-600 truncate">{cred.description}</span>
                        </>
                      )}
                    </div>

                    {/* Revealed value */}
                    {isRevealed && (
                      <div className="mt-2 flex items-center gap-2">
                        <code className="text-xs text-yellow-300 font-mono bg-yellow-500/10 border border-yellow-500/20 rounded px-2 py-1 break-all">
                          {revealedValues[cred.id]}
                        </code>
                      </div>
                    )}
                  </div>

                  {/* Updated time */}
                  <span className="text-xs text-slate-600 flex-shrink-0 hidden md:block">
                    {timeAgo(cred.updatedAt)}
                  </span>

                  {/* Actions */}
                  <div className="flex items-center gap-1 flex-shrink-0 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => handleReveal(cred.id)}
                      disabled={isRevealing}
                      title={isRevealed ? 'Hide value' : 'Reveal value'}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-yellow-400 hover:bg-yellow-500/10 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {isRevealing ? 'hourglass_empty' : isRevealed ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                    <button
                      onClick={() => startEdit(cred)}
                      title="Edit credential"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-white hover:bg-white/10 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px]">edit</span>
                    </button>
                    <button
                      onClick={() => handleDelete(cred.id)}
                      disabled={isDeleting}
                      title="Delete credential"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {isDeleting ? 'hourglass_empty' : 'delete'}
                      </span>
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Security notice */}
      <div className="flex items-start gap-3 px-4 py-3 bg-blue-500/5 border border-blue-500/10 rounded-xl text-xs text-slate-500">
        <span className="material-symbols-outlined text-[16px] text-blue-500/50 mt-0.5">info</span>
        <div>
          <p className="text-slate-400 font-medium mb-0.5">Security</p>
          <p>
            All credential values are encrypted with AES-256-GCM. Revealing a value is audit-logged.
            Values auto-hide after 30 seconds.
          </p>
        </div>
      </div>
    </div>
  )
}
