'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'

// ────────────────────────────────────────────
// Types
// ────────────────────────────────────────────

interface ApiKey {
  id: string
  name: string
  keyPrefix: string
  lastUsedAt: string | null
  expiresAt: string | null
  createdAt: string
}

interface CreatedKey extends ApiKey {
  /** Plaintext key — shown exactly once. */
  key: string
}

// ────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────

function timeAgo(dateStr: string | null) {
  if (!dateStr) return 'Never'
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  return new Date(dateStr).toLocaleDateString()
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function isExpired(dateStr: string | null): boolean {
  if (!dateStr) return false
  return new Date(dateStr) < new Date()
}

// ────────────────────────────────────────────
// Page
// ────────────────────────────────────────────

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<ApiKey[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Create-form state
  const [showCreate, setShowCreate] = useState(false)
  const [formName, setFormName] = useState('')
  const [formExpiry, setFormExpiry] = useState<string>('none')
  const [creating, setCreating] = useState(false)

  // Newly-created key (shown once)
  const [newKey, setNewKey] = useState<CreatedKey | null>(null)
  const [copied, setCopied] = useState(false)

  // Revoke state
  const [revoking, setRevoking] = useState<string | null>(null)

  // ── Data fetching ──

  const loadKeys = useCallback(async () => {
    try {
      const data = await apiFetch<ApiKey[]>('/api/quint/keys')
      setKeys(data)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadKeys()
  }, [loadKeys])

  // ── Create ──

  function resetForm() {
    setFormName('')
    setFormExpiry('none')
    setShowCreate(false)
    setError(null)
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setCreating(true)
    setError(null)

    try {
      const body: { name: string; expiresInDays?: number } = { name: formName }
      if (formExpiry !== 'none') {
        body.expiresInDays = Number(formExpiry)
      }

      const created = await apiFetch<CreatedKey>('/api/quint/keys', {
        method: 'POST',
        body: JSON.stringify(body),
      })

      setNewKey(created)
      setCopied(false)
      resetForm()
      await loadKeys()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setCreating(false)
    }
  }

  // ── Copy ──

  async function handleCopy() {
    if (!newKey) return
    await navigator.clipboard.writeText(newKey.key)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  // ── Revoke ──

  async function handleRevoke(id: string, name: string) {
    if (!confirm(`Revoke API key "${name}"? Any application using this key will stop working immediately.`)) {
      return
    }
    setRevoking(id)
    try {
      await apiFetch(`/api/quint/keys/${id}`, { method: 'DELETE' })
      setKeys((prev) => prev.filter((k) => k.id !== id))
    } catch (err: any) {
      setError(err.message)
    } finally {
      setRevoking(null)
    }
  }

  // ── Render ──

  return (
    <div className="max-w-[1200px] mx-auto flex flex-col gap-4 sm:gap-6">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-1.5 text-sm">
        <Link href="/settings" className="text-slate-500 hover:text-white transition-colors">
          Settings
        </Link>
        <span className="material-symbols-outlined text-[16px] text-slate-600">chevron_right</span>
        <span className="text-white font-medium">API Keys</span>
      </div>

      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[24px] text-primary">vpn_key</span>
            <h1 className="text-xl sm:text-2xl font-bold text-white">API Keys</h1>
          </div>
          <p className="text-sm text-slate-400">
            Manage API keys for QuintCoder and other integrations. Keys authenticate as your user account.
          </p>
        </div>
        <button
          onClick={() => {
            resetForm()
            setShowCreate(true)
          }}
          className="flex items-center gap-1.5 h-9 px-4 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          Generate New Key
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

      {/* ── Newly Created Key Modal ── */}
      {newKey && (
        <div className="bg-glass-dark backdrop-blur-md rounded-xl border border-green-500/30 overflow-hidden">
          <div className="px-5 py-4 border-b border-green-500/20 bg-green-500/5">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-green-400">check_circle</span>
              <h3 className="text-white font-medium">API Key Created</h3>
            </div>
          </div>
          <div className="p-5 flex flex-col gap-4">
            <div className="flex items-start gap-2 px-3 py-2.5 bg-yellow-500/5 border border-yellow-500/20 rounded-lg">
              <span className="material-symbols-outlined text-[18px] text-yellow-400 mt-0.5 shrink-0">warning</span>
              <p className="text-sm text-yellow-300">
                Copy this key now — it will <strong>not</strong> be shown again. If you lose it, you'll
                need to generate a new one.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Your API Key</label>
              <div className="flex gap-2">
                <code className="flex-1 h-10 bg-white/5 border border-white/[0.08] rounded-lg px-3 flex items-center text-sm text-green-300 font-mono select-all overflow-x-auto whitespace-nowrap">
                  {newKey.key}
                </code>
                <button
                  onClick={handleCopy}
                  className={cn(
                    'h-10 px-4 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 shrink-0',
                    copied
                      ? 'bg-green-500/20 border border-green-500/30 text-green-400'
                      : 'bg-primary hover:bg-blue-600 text-white'
                  )}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {copied ? 'check' : 'content_copy'}
                  </span>
                  {copied ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="text-xs text-slate-500">
              <p className="mb-3">
                <strong className="text-slate-400">Name:</strong> {newKey.name}
              </p>
              <div className="bg-white/5 border border-white/[0.08] rounded-lg px-3 py-2.5">
                <p className="text-slate-300 font-medium mb-2">Your API key works for all CodeVier tools:</p>
                <ul className="space-y-1.5 text-slate-400">
                  <li className="flex items-start gap-2">
                    <span className="shrink-0">🧩</span>
                    <span>
                      <strong>QuintCoder (VS Code)</strong> → Settings → <code className="text-xs bg-white/10 px-1 py-0.5 rounded text-slate-300">quintcoder.apiKey</code>
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="shrink-0">🌐</span>
                    <span>
                      <strong>Chrome Extension</strong> → Options → API Key
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="shrink-0">🔧</span>
                    <span>
                      <strong>MCP Toolkit</strong> → <code className="text-xs bg-white/10 px-1 py-0.5 rounded text-slate-300">OPSHUB_API_KEY</code> env var
                    </span>
                  </li>
                </ul>
                <p className="text-yellow-300 mt-3 text-xs">
                  Save this key securely — it won't be shown again.
                </p>
              </div>
            </div>

            <button
              onClick={() => setNewKey(null)}
              className="self-start h-8 px-4 bg-white/5 hover:bg-white/10 text-slate-400 rounded-lg text-xs font-medium transition-colors"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* ── Create Form ── */}
      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="bg-glass-dark backdrop-blur-md rounded-xl border border-primary/30 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-white/[0.08] bg-primary/5">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-primary">add_circle</span>
              <h3 className="text-white font-medium">Generate New API Key</h3>
            </div>
          </div>
          <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Key Name</label>
              <input
                type="text"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. QuintCoder — Roland's laptop"
                required
                className="w-full h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-sm text-white placeholder-slate-600 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all"
              />
              <p className="text-xs text-slate-600 mt-1">
                A descriptive name so you remember what this key is for.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Expiration</label>
              <select
                value={formExpiry}
                onChange={(e) => setFormExpiry(e.target.value)}
                className="w-full h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-sm text-white focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all"
              >
                <option value="none" className="bg-slate-900">No expiration</option>
                <option value="30" className="bg-slate-900">30 days</option>
                <option value="90" className="bg-slate-900">90 days</option>
                <option value="180" className="bg-slate-900">180 days</option>
                <option value="365" className="bg-slate-900">1 year</option>
              </select>
            </div>
          </div>
          <div className="px-5 py-3 border-t border-white/[0.08] flex items-center gap-3 bg-white/[0.01]">
            <button
              type="submit"
              disabled={creating || !formName.trim()}
              className="h-8 px-4 bg-primary hover:bg-blue-600 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors"
            >
              {creating ? 'Generating...' : 'Generate Key'}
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

      {/* ── Keys Table ── */}
      <div className="bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.02]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-slate-400">key</span>
            <h3 className="text-white font-medium">
              Your API Keys
              {keys.length > 0 && (
                <span className="ml-2 text-xs text-slate-500 font-normal">({keys.length})</span>
              )}
            </h3>
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-slate-500 text-sm">Loading keys...</div>
        ) : keys.length === 0 ? (
          <div className="py-12 text-center">
            <span className="material-symbols-outlined text-[48px] text-slate-700 mb-3 block">
              vpn_key_off
            </span>
            <p className="text-slate-400 text-sm mb-1">No API keys yet</p>
            <p className="text-slate-600 text-xs">
              Generate a key to connect QuintCoder or other integrations.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {keys.map((k) => {
              const expired = isExpired(k.expiresAt)
              const isRevoking = revoking === k.id

              return (
                <div
                  key={k.id}
                  className="px-3 py-3 sm:px-5 sm:py-4 flex items-center gap-3 sm:gap-4 hover:bg-white/[0.02] transition-colors group"
                >
                  {/* Icon */}
                  <div
                    className={cn(
                      'w-10 h-10 rounded-lg flex items-center justify-center border flex-shrink-0',
                      expired
                        ? 'bg-red-500/10 border-red-500/20'
                        : 'bg-blue-500/10 border-blue-500/20'
                    )}
                  >
                    <span
                      className={cn(
                        'material-symbols-outlined text-[20px]',
                        expired ? 'text-red-400' : 'text-blue-400'
                      )}
                    >
                      {expired ? 'vpn_key_off' : 'vpn_key'}
                    </span>
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-white">{k.name}</span>
                      {expired && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded border font-medium bg-red-500/10 border-red-500/20 text-red-400">
                          Expired
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-0.5">
                      <code className="text-xs text-slate-500 font-mono">{k.keyPrefix}…</code>
                      <span className="text-slate-700">·</span>
                      <span className="text-xs text-slate-600">
                        Created {formatDate(k.createdAt)}
                      </span>
                      {k.expiresAt && !expired && (
                        <>
                          <span className="text-slate-700">·</span>
                          <span className="text-xs text-slate-600">
                            Expires {formatDate(k.expiresAt)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Last used */}
                  <div className="text-right flex-shrink-0 hidden md:block">
                    <p className="text-xs text-slate-600">Last used</p>
                    <p className="text-xs text-slate-400">{timeAgo(k.lastUsedAt)}</p>
                  </div>

                  {/* Revoke button */}
                  <div className="flex-shrink-0 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => handleRevoke(k.id, k.name)}
                      disabled={isRevoking}
                      title="Revoke this key"
                      className="h-8 px-3 rounded-lg flex items-center gap-1.5 text-xs font-medium text-red-400 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 transition-colors disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        {isRevoking ? 'hourglass_empty' : 'delete'}
                      </span>
                      {isRevoking ? 'Revoking...' : 'Revoke'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Integration setup instructions */}
      <div className="bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] bg-white/[0.02]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-slate-400">integration_instructions</span>
            <h3 className="text-white font-medium">Setup Instructions</h3>
          </div>
          <p className="text-xs text-slate-500 mt-1">Your API key works with all CodeVier integrations</p>
        </div>
        
        <div className="divide-y divide-white/[0.06]">
          {/* QuintCoder */}
          <div className="p-5">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-lg">🧩</span>
              <h4 className="text-sm font-medium text-white">QuintCoder (VS Code Extension)</h4>
            </div>
            <ol className="text-sm text-slate-400 list-decimal list-inside flex flex-col gap-2 ml-6">
              <li>
                Open VS Code settings (<code className="text-xs bg-white/5 px-1.5 py-0.5 rounded text-slate-300 font-mono">Ctrl+,</code>)
              </li>
              <li>
                Search for <code className="text-xs bg-white/5 px-1.5 py-0.5 rounded text-slate-300 font-mono">quintcoder</code>
              </li>
              <li>
                Set <code className="text-xs bg-white/5 px-1.5 py-0.5 rounded text-slate-300 font-mono">quintcoder.opsHubUrl</code> to{' '}
                <code className="text-xs bg-white/5 px-1.5 py-0.5 rounded text-slate-300 font-mono">https://api.codevier.com</code>
              </li>
              <li>
                Paste your API key into <code className="text-xs bg-white/5 px-1.5 py-0.5 rounded text-slate-300 font-mono">quintcoder.apiKey</code>
              </li>
            </ol>
          </div>

          {/* Chrome Extension */}
          <div className="p-5">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-lg">🌐</span>
              <h4 className="text-sm font-medium text-white">Chrome Meeting Extension</h4>
            </div>
            <ol className="text-sm text-slate-400 list-decimal list-inside flex flex-col gap-2 ml-6">
              <li>Click the extension icon in your Chrome toolbar</li>
              <li>Go to <strong className="text-slate-300">Options</strong> or <strong className="text-slate-300">Settings</strong></li>
              <li>Paste your API key in the <strong className="text-slate-300">API Key</strong> field</li>
              <li>Click <strong className="text-slate-300">Save</strong></li>
            </ol>
          </div>

          {/* MCP Toolkit */}
          <div className="p-5">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-lg">🔧</span>
              <h4 className="text-sm font-medium text-white">MCP Toolkit (@codevier/toolkit)</h4>
            </div>
            <ol className="text-sm text-slate-400 list-decimal list-inside flex flex-col gap-3 ml-6">
              <li>
                <strong className="text-slate-300">One-time npm setup</strong> — configure access to private GitHub Packages:
                <div className="mt-1.5 bg-white/5 border border-white/[0.08] rounded-lg p-3 font-mono text-xs leading-relaxed">
                  <div><span className="text-slate-500"># Add to ~/.npmrc</span></div>
                  <div><span className="text-green-300">@codevier:registry</span><span className="text-slate-500">=</span><span className="text-slate-300">https://npm.pkg.github.com</span></div>
                  <div><span className="text-green-300">//npm.pkg.github.com/:_authToken</span><span className="text-slate-500">=</span><span className="text-slate-300">YOUR_GITHUB_TOKEN</span></div>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Need a GitHub token with <code className="bg-white/5 px-1 py-0.5 rounded text-slate-300">read:packages</code> scope.
                  Ask Ruud for the shared token if needed.
                </p>
              </li>
              <li>
                <strong className="text-slate-300">Add to your IDE MCP config</strong>
                <div className="mt-1.5 bg-white/5 border border-white/[0.08] rounded-lg p-3 font-mono text-xs leading-relaxed">
                  <pre className="text-slate-300">{`{
  "mcpServers": {
    "codevier": {
      "command": "npx",
      "args": ["-y", "@codevier/toolkit@latest"],
      "env": {
        "OPSHUB_API_KEY": "your-qk-key-here"
      }
    }
  }
}`}</pre>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Works with Claude Code, Cursor, Windsurf, and other MCP-compatible tools.
                </p>
              </li>
            </ol>
          </div>

        </div>
      </div>

      {/* Security notice */}
      <div className="flex items-start gap-3 px-4 py-3 bg-blue-500/5 border border-blue-500/10 rounded-xl text-xs text-slate-500">
        <span className="material-symbols-outlined text-[16px] text-blue-500/50 mt-0.5">info</span>
        <div>
          <p className="text-slate-400 font-medium mb-0.5">Security</p>
          <p>
            API keys authenticate as your user account and have the same permissions you do.
            Keys are hashed with bcrypt — we only store the prefix for identification.
            Revoke any key immediately if you suspect it has been compromised.
          </p>
        </div>
      </div>
    </div>
  )
}
