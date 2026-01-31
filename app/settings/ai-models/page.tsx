"use client"

import { useEffect, useState } from 'react'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface AiChannelSetting {
  id: string
  channelType: string
  channelId: string | null
  label: string | null
  primaryModel: string
  fallbackModel: string | null
  enabled: boolean
}

const TYPE_LABELS: Record<string, string> = {
  telegram: 'Telegram',
  discord: 'Discord',
  opshub: 'OpsHub',
  quintcoder: 'QuintCoder',
  webchat: 'Webchat',
}

const KNOWN_MODELS = [
  'anthropic/claude-opus-4-5',
  'anthropic/claude-sonnet-3.5',
  'openai-codex/gpt-5.1',
  'openai/gpt-4.1',
]

export default function AiModelsPage() {
  const [rows, setRows] = useState<AiChannelSetting[]>([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  async function load() {
    setLoading(true)
    try {
      // Bootstrap known channels on first load (idempotent)
      await apiFetch('/api/ai/bootstrap', { method: 'POST' }).catch(() => {})
      const data = await apiFetch<AiChannelSetting[]>('/api/ai/channels')
      setRows(data)
    } catch (err) {
      console.error('Failed to load AI channel settings', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  async function handleToggleEnabled(row: AiChannelSetting) {
    setSavingId(row.id)
    try {
      const updated = await apiFetch<AiChannelSetting>(`/api/ai/channels/${row.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !row.enabled }),
      })
      setRows((prev) => prev.map((r) => (r.id === row.id ? updated : r)))
    } catch (err) {
      console.error('Failed to update', err)
    } finally {
      setSavingId(null)
    }
  }

  async function handleChange(row: AiChannelSetting, patch: Partial<AiChannelSetting>) {
    setSavingId(row.id)
    try {
      const updated = await apiFetch<AiChannelSetting>(`/api/ai/channels/${row.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
      setRows((prev) => prev.map((r) => (r.id === row.id ? updated : r)))
    } catch (err) {
      console.error('Failed to update', err)
    } finally {
      setSavingId(null)
    }
  }

  async function handleCreate() {
    setCreating(true)
    try {
      const created = await apiFetch<AiChannelSetting>('/api/ai/channels', {
        method: 'POST',
        body: JSON.stringify({
          channelType: 'opshub',
          channelId: null,
          label: 'OpsHub backend',
          primaryModel: KNOWN_MODELS[0],
        }),
      })
      setRows((prev) => [...prev, created])
    } catch (err) {
      console.error('Failed to create', err)
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="max-w-5xl mx-auto flex flex-col gap-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
            <span className="material-symbols-outlined text-primary">smart_toy</span>
            AI Models
          </h1>
          <p className="text-sm text-slate-400">
            Stel per kanaal in welk LLM-model primair is en welk fallback gebruikt mag worden.
          </p>
        </div>
        <button
          onClick={handleCreate}
          disabled={creating}
          className="h-8 px-3 rounded-lg bg-primary/20 border border-primary/40 text-xs font-medium text-primary hover:bg-primary/30 disabled:opacity-50 flex items-center gap-1"
        >
          <span className="material-symbols-outlined text-[16px]">add</span>
          Nieuwe regel
        </button>
      </header>

      <div className="bg-[#141414] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center gap-3">
          <span className="material-symbols-outlined text-slate-400 text-[20px]">tune</span>
          <h2 className="text-sm font-semibold text-white">Kanaal instellingen</h2>
        </div>
        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 gap-2">
            <div className="size-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <span className="text-xs text-slate-500">Laden...</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            Nog geen kanaalconfiguraties. Klik op "Nieuwe regel" om te beginnen.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {rows.map((row) => (
              <div key={row.id} className="flex flex-col sm:flex-row items-start sm:items-center gap-3 px-4 py-3 hover:bg-white/[0.02] transition-colors">
                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-300">
                      {TYPE_LABELS[row.channelType] || row.channelType}
                    </span>
                    <input
                      className="text-xs bg-transparent border border-white/[0.12] rounded px-2 py-1 text-slate-200 min-w-[140px] max-w-xs"
                      placeholder="Scope / channel id (bv. 345735817 of global)"
                      value={row.channelId || ''}
                      onChange={(e) => handleChange(row, { channelId: e.target.value || null })}
                    />
                    <input
                      className="text-xs bg-transparent border border-white/[0.12] rounded px-2 py-1 text-slate-200 min-w-[140px] max-w-xs"
                      placeholder="Label (bv. Telegram DM Ruud)"
                      value={row.label || ''}
                      onChange={(e) => handleChange(row, { label: e.target.value || null })}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="text-[10px] uppercase tracking-wide text-slate-500">Primary</span>
                    <select
                      className="bg-transparent border border-white/[0.12] rounded px-2 py-1 text-slate-200 text-xs min-w-[180px]"
                      value={row.primaryModel}
                      onChange={(e) => handleChange(row, { primaryModel: e.target.value })}
                    >
                      {KNOWN_MODELS.map((m) => (
                        <option key={m} value={m} className="bg-[#141414] text-slate-200">
                          {m}
                        </option>
                      ))}
                      <option value={row.primaryModel} className="bg-[#141414] text-slate-200">
                        {KNOWN_MODELS.includes(row.primaryModel) ? 'Custom' : row.primaryModel}
                      </option>
                    </select>
                    <span className="text-[10px] uppercase tracking-wide text-slate-500 ml-4">Fallback</span>
                    <select
                      className="bg-transparent border border-white/[0.12] rounded px-2 py-1 text-slate-200 text-xs min-w-[180px]"
                      value={row.fallbackModel || ''}
                      onChange={(e) => handleChange(row, { fallbackModel: e.target.value || null })}
                    >
                      <option value="" className="bg-[#141414] text-slate-200">
                        (geen)
                      </option>
                      {KNOWN_MODELS.map((m) => (
                        <option key={m} value={m} className="bg-[#141414] text-slate-200">
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <button
                  onClick={() => handleToggleEnabled(row)}
                  disabled={savingId === row.id}
                  className={cn(
                    'h-8 px-3 rounded-lg text-xs font-medium flex items-center gap-1 border transition-colors',
                    row.enabled
                      ? 'bg-green-500/10 border-green-500/30 text-green-400'
                      : 'bg-slate-800 border-slate-600 text-slate-400'
                  )}
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {row.enabled ? 'toggle_on' : 'toggle_off'}
                  </span>
                  {row.enabled ? 'Actief' : 'Uitgeschakeld'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
