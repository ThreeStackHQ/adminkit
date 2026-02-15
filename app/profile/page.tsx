'use client'

import { useState, useEffect } from 'react'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'
import { usePageContext } from '@/lib/usePageContext'

interface UserProfile {
  id: string
  name: string
  email: string
  role: string
  profileColor: string | null
}

const PRESET_COLORS = [
  '#FF5733', // Red-Orange
  '#33FF57', // Green
  '#3357FF', // Blue
  '#FF33F5', // Magenta
  '#F5FF33', // Yellow
  '#33FFF5', // Cyan
  '#FF8C33', // Orange
  '#8C33FF', // Purple
  '#FF3386', // Pink
  '#33FF86', // Light Green
  '#3386FF', // Sky Blue
  '#FFB533', // Gold
]

export default function ProfilePage() {
  usePageContext({}, [])

  const [user, setUser] = useState<UserProfile | null>(null)
  const [name, setName] = useState('')
  const [profileColor, setProfileColor] = useState('')
  const [customColor, setCustomColor] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadProfile()
  }, [])

  async function loadProfile() {
    try {
      const profile = await apiFetch<UserProfile>('/api/users/me')
      setUser(profile)
      setName(profile.name || '')
      setProfileColor(profile.profileColor || '')
      setCustomColor(profile.profileColor || '#3B82F6')
    } catch (error) {
      console.error('Failed to load profile:', error)
      setMessage({ type: 'error', text: 'Failed to load profile' })
    } finally {
      setLoading(false)
    }
  }

  async function saveProfile() {
    if (!user) return

    setSaving(true)
    setMessage(null)

    try {
      const updated = await apiFetch<UserProfile>('/api/users/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          profileColor: profileColor || null,
        }),
      })

      setUser(updated)
      setMessage({ type: 'success', text: 'Profile saved successfully!' })
      setTimeout(() => setMessage(null), 3000)
    } catch (error: unknown) {
      console.error('Failed to save profile:', error)
      setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Failed to save profile' })
    } finally {
      setSaving(false)
    }
  }

  function selectPresetColor(color: string) {
    setProfileColor(color)
    setCustomColor(color)
  }

  function handleCustomColorChange(e: React.ChangeEvent<HTMLInputElement>) {
    const color = e.target.value
    setCustomColor(color)
    // Validate hex format before setting
    if (/^#[0-9A-Fa-f]{6}$/.test(color)) {
      setProfileColor(color)
    }
  }

  if (loading) {
    return (
      <div className="max-w-[1200px] mx-auto flex items-center justify-center py-20">
        <div className="text-slate-400">Loading profile...</div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="max-w-[1200px] mx-auto flex items-center justify-center py-20">
        <div className="text-red-400">Failed to load profile</div>
      </div>
    )
  }

  return (
    <div className="max-w-[1200px] mx-auto flex flex-col gap-4 sm:gap-6">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-3 sm:gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white">Profile</h1>
          <p className="text-sm text-slate-400">Manage your personal settings and preferences</p>
        </div>
      </header>

      {/* Message Banner */}
      {message && (
        <div
          className={cn(
            'p-4 rounded-lg border text-sm font-medium',
            message.type === 'success'
              ? 'bg-green-500/10 border-green-500/20 text-green-400'
              : 'bg-red-500/10 border-red-500/20 text-red-400'
          )}
        >
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Basic Information */}
        <div className="bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.08] bg-white/[0.02]">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-slate-400">person</span>
              <h3 className="text-white font-medium">Basic Information</h3>
            </div>
          </div>
          <div className="p-5 flex flex-col gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-sm text-white placeholder-slate-500 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Email</label>
              <input
                type="email"
                value={user.email}
                disabled
                className="w-full h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-sm text-slate-500 cursor-not-allowed"
              />
              <p className="text-xs text-slate-600 mt-1">Email cannot be changed</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Role</label>
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border',
                    user.role === 'admin'
                      ? 'bg-purple-500/10 border-purple-500/20 text-purple-400'
                      : 'bg-blue-500/10 border-blue-500/20 text-blue-400'
                  )}
                >
                  <span className="material-symbols-outlined text-[14px]">
                    {user.role === 'admin' ? 'shield_person' : 'person'}
                  </span>
                  {user.role === 'admin' ? 'Admin' : 'Member'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Avatar Color */}
        <div className="bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.08] bg-white/[0.02]">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-slate-400">palette</span>
              <h3 className="text-white font-medium">Avatar Color</h3>
            </div>
          </div>
          <div className="p-5 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-full border-2 border-white/20 flex items-center justify-center text-white font-semibold text-lg"
                style={{ backgroundColor: profileColor || '#3B82F6' }}
              >
                {(name || user.email)[0]?.toUpperCase() || '?'}
              </div>
              <div>
                <p className="text-sm text-white font-medium">Preview</p>
                <p className="text-xs text-slate-500">Your avatar color across the platform</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-2">Preset Colors</label>
              <div className="grid grid-cols-6 gap-2">
                {PRESET_COLORS.map((color) => (
                  <button
                    key={color}
                    onClick={() => selectPresetColor(color)}
                    className={cn(
                      'w-10 h-10 rounded-lg border-2 transition-all hover:scale-110',
                      profileColor === color
                        ? 'border-white ring-2 ring-white/50'
                        : 'border-white/20 hover:border-white/40'
                    )}
                    style={{ backgroundColor: color }}
                    title={color}
                  />
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Custom Color</label>
              <div className="flex gap-2">
                <div className="relative">
                  <input
                    type="color"
                    value={customColor}
                    onChange={handleCustomColorChange}
                    className="w-10 h-9 bg-white/5 border border-white/[0.08] rounded-lg cursor-pointer"
                  />
                </div>
                <input
                  type="text"
                  value={customColor}
                  onChange={handleCustomColorChange}
                  placeholder="#3B82F6"
                  className="flex-1 h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-sm text-white placeholder-slate-500 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all font-mono"
                />
              </div>
              {customColor && !/^#[0-9A-Fa-f]{6}$/.test(customColor) && (
                <p className="text-xs text-red-400 mt-1">Invalid hex color format (use #RRGGBB)</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Save Button */}
      <div className="flex items-center gap-3">
        <button
          onClick={saveProfile}
          disabled={saving || !name.trim() || (customColor && !/^#[0-9A-Fa-f]{6}$/.test(customColor))}
          className="h-10 px-5 bg-primary hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
        >
          {saving ? (
            <>
              <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
              Saving...
            </>
          ) : (
            <>
              <span className="material-symbols-outlined text-[18px]">save</span>
              Save Changes
            </>
          )}
        </button>
      </div>
    </div>
  )
}
