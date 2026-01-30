'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import { clearAuthToken } from '@/lib/auth'

const tabs = ['General', 'Credentials', 'Integrations', 'Business Units']

// Brand SVG icons
const BrandIcons = {
  telegram: (className?: string) => (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
    </svg>
  ),
  discord: (className?: string) => (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
    </svg>
  ),
  github: (className?: string) => (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/>
    </svg>
  ),
}

interface SettingField {
  key: string
  label: string
  category: string
  sensitive: boolean
  configured: boolean
  value: string | null
  source?: string | null
  updatedAt: string | null
}

interface IntegrationStatus {
  name: string
  status: 'connected' | 'partial' | 'disconnected'
  configured: number
  total: number
}

const integrationMeta: Record<string, { description: string; icon: string; iconBg: string; iconColor: string; brandIcon?: keyof typeof BrandIcons }> = {
  github: {
    description: 'Sync repositories, issues, and pull requests',
    icon: 'code',
    iconBg: 'bg-white/10',
    iconColor: 'text-white',
    brandIcon: 'github',
  },
  coolify: {
    description: 'Deploy applications and manage infrastructure',
    icon: 'rocket_launch',
    iconBg: 'bg-purple-500/10',
    iconColor: 'text-purple-400',
  },
  cloudflare: {
    description: 'DNS management and domain routing',
    icon: 'public',
    iconBg: 'bg-orange-500/10',
    iconColor: 'text-orange-400',
  },
  quint: {
    description: 'AI assistant for project management via chat',
    icon: 'smart_toy',
    iconBg: 'bg-blue-500/10',
    iconColor: 'text-blue-400',
  },
}

const categoryLabels: Record<string, string> = {
  github: 'GitHub',
  coolify: 'Coolify',
  cloudflare: 'Cloudflare',
  moltbot: 'Quint',
}

const businessUnits = [
  { name: 'CodeVier Operations Hub', slug: 'codevier', projects: 1 },
  { name: 'SolveMatiq', slug: 'solvematiq', projects: 2 },
  { name: 'ServeMatiq', slug: 'servematiq', projects: 0 },
]

export default function SettingsPage() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState('General')
  const [darkMode, setDarkMode] = useState(true)
  const [notifications, setNotifications] = useState(true)

  // Profile state
  const [user, setUser] = useState<{ id: string; name: string; email: string } | null>(null)
  const [profileName, setProfileName] = useState('')
  const [profileEmail, setProfileEmail] = useState('')
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileMsg, setProfileMsg] = useState('')
  const [githubToken, setGithubToken] = useState('')
  const [tokenSaving, setTokenSaving] = useState(false)
  const [tokenMsg, setTokenMsg] = useState('')

  // Integration state
  const [settingsData, setSettingsData] = useState<Record<string, SettingField[]>>({})
  const [statuses, setStatuses] = useState<IntegrationStatus[]>([])
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null)
  const [editValues, setEditValues] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<string | null>(null)
  const [testing, setTesting] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<Record<string, { ok: boolean; error?: string } | null>>({})
  const [loading, setLoading] = useState(false)

  // Platform linking state
  const [linkStatus, setLinkStatus] = useState<{
    telegram: { linked: boolean; id?: string }
    discord: { linked: boolean; id?: string }
    github: { linked: boolean; username?: string }
  } | null>(null)
  const [linkCode, setLinkCode] = useState<string | null>(null)
  const [linkPlatform, setLinkPlatform] = useState<'telegram' | 'discord' | null>(null)
  const [linkExpiry, setLinkExpiry] = useState<number | null>(null)
  const [linkGenerating, setLinkGenerating] = useState(false)
  const [linkMsg, setLinkMsg] = useState('')

  // Load user profile
  useEffect(() => {
    apiFetch<{ id: string; name: string; email: string }>('/api/auth/me')
      .then((u) => {
        setUser(u)
        setProfileName(u.name || '')
        setProfileEmail(u.email)
      })
      .catch(() => {})
  }, [])

  // Load platform link status
  useEffect(() => {
    loadPlatformStatus()
  }, [])

  const loadPlatformStatus = useCallback(async () => {
    try {
      const status = await apiFetch<{
        telegram: { linked: boolean; id?: string }
        discord: { linked: boolean; id?: string }
        github: { linked: boolean; username?: string }
      }>('/api/platform-link/status')
      setLinkStatus(status)
    } catch {
      // Ignore errors - feature may not be available
    }
  }, [])

  const loadSettings = useCallback(async () => {
    setLoading(true)
    try {
      const [grouped, statusList] = await Promise.all([
        apiFetch<Record<string, SettingField[]>>('/api/settings'),
        apiFetch<IntegrationStatus[]>('/api/settings/status'),
      ])
      setSettingsData(grouped)
      setStatuses(statusList)
    } catch {
      // API not available - use empty state
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (activeTab === 'Integrations') {
      loadSettings()
    }
  }, [activeTab, loadSettings])

  async function saveProfile() {
    if (!user) return
    setProfileSaving(true)
    setProfileMsg('')
    try {
      const updated = await apiFetch<{ id: string; name: string; email: string }>(
        `/api/users/${user.id}`,
        { method: 'PATCH', body: JSON.stringify({ name: profileName, email: profileEmail }) }
      )
      setUser(updated)
      setProfileMsg('Saved')
      setTimeout(() => setProfileMsg(''), 2000)
    } catch (err: any) {
      setProfileMsg(err.message || 'Failed to save')
    } finally {
      setProfileSaving(false)
    }
  }

  async function saveGithubToken() {
    if (!user) return
    setTokenSaving(true)
    setTokenMsg('')
    try {
      await apiFetch(`/api/users/${user.id}/github-token`, {
        method: 'PATCH',
        body: JSON.stringify({ githubToken }),
      })
      setTokenMsg('Saved')
      setGithubToken('')
      setTimeout(() => setTokenMsg(''), 2000)
    } catch (err: any) {
      setTokenMsg(err.message || 'Failed to save')
    } finally {
      setTokenSaving(false)
    }
  }

  function handleSignOut() {
    clearAuthToken()
    router.push('/login')
  }

  // Platform linking functions
  async function generateLinkCode(platform: 'telegram' | 'discord') {
    setLinkGenerating(true)
    setLinkMsg('')
    setLinkCode(null)
    setLinkPlatform(null)
    setLinkExpiry(null)

    try {
      const response = await apiFetch<{
        code: string
        platform: string
        expiresIn: number
        instruction: string
        deepLink?: string
      }>('/api/platform-link/generate', {
        method: 'POST',
        body: JSON.stringify({ platform }),
      })

      setLinkCode(response.code)
      setLinkPlatform(platform)
      setLinkExpiry(Date.now() + response.expiresIn * 1000)
      setLinkMsg(`Code generated! ${response.instruction}`)

      // Auto-refresh status every 2 seconds to detect when linking is complete
      const interval = setInterval(async () => {
        try {
          await loadPlatformStatus()
        } catch {
          // Ignore errors
        }
      }, 2000)

      // Clear after 10 minutes
      setTimeout(() => {
        clearInterval(interval)
        setLinkCode(null)
        setLinkPlatform(null)
        setLinkExpiry(null)
        setLinkMsg('')
      }, 10 * 60 * 1000)

      // Open deep link for Telegram
      if (platform === 'telegram' && response.deepLink) {
        window.open(response.deepLink, '_blank')
      }
    } catch (err: any) {
      setLinkMsg(err.message || 'Failed to generate link code')
    } finally {
      setLinkGenerating(false)
    }
  }

  async function unlinkPlatform(platform: 'telegram' | 'discord') {
    try {
      await apiFetch(`/api/platform-link/${platform}`, { method: 'DELETE' })
      setLinkMsg(`${platform === 'telegram' ? 'Telegram' : 'Discord'} unlinked`)
      await loadPlatformStatus()
      setTimeout(() => setLinkMsg(''), 2000)
    } catch (err: any) {
      setLinkMsg(err.message || 'Failed to unlink platform')
    }
  }

  async function saveSetting(key: string) {
    const value = editValues[key]
    if (!value) return

    setSaving(key)
    try {
      await apiFetch(`/api/settings/${key}`, {
        method: 'PUT',
        body: JSON.stringify({ value }),
      })
      setEditValues((prev) => {
        const next = { ...prev }
        delete next[key]
        return next
      })
      await loadSettings()
    } catch (err: any) {
      console.error('Failed to save setting:', err)
    } finally {
      setSaving(null)
    }
  }

  async function testConnection(category: string) {
    setTesting(category)
    setTestResult((prev) => ({ ...prev, [category]: null }))
    try {
      const result = await apiFetch<{ ok: boolean; error?: string; details?: any }>(
        `/api/settings/test/${category}`,
        { method: 'POST' }
      )
      setTestResult((prev) => ({ ...prev, [category]: result }))
    } catch {
      setTestResult((prev) => ({ ...prev, [category]: { ok: false, error: 'Connection failed' } }))
    } finally {
      setTesting(null)
    }
  }

  function getStatusForCategory(category: string): IntegrationStatus | undefined {
    return statuses.find((s) => s.name === category)
  }

  function getStatusBadge(status?: IntegrationStatus) {
    if (!status) return { label: 'Unknown', bgClass: 'bg-slate-500/10 border-slate-500/20 text-slate-400', dotClass: 'bg-slate-500' }

    switch (status.status) {
      case 'connected':
        return { label: 'Connected', bgClass: 'bg-green-500/10 border-green-500/20 text-green-400', dotClass: 'bg-green-500' }
      case 'partial':
        return { label: 'Partial', bgClass: 'bg-yellow-500/10 border-yellow-500/20 text-yellow-400', dotClass: 'bg-yellow-500' }
      default:
        return { label: 'Not Configured', bgClass: 'bg-red-500/10 border-red-500/20 text-red-400', dotClass: 'bg-red-500' }
    }
  }

  return (
    <div className="max-w-[1200px] mx-auto flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold text-white">Settings</h1>
          <p className="text-sm text-slate-400">
            Configure your account and integrations
          </p>
        </div>
      </header>

      {/* Tabs */}
      <div className="border-b border-white/[0.08]">
        <div className="flex gap-6">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                'pb-3 pt-1 px-1 text-sm font-medium border-b-2 transition-colors',
                activeTab === tab
                  ? 'border-primary text-white'
                  : 'border-transparent text-slate-400 hover:text-white'
              )}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* General Settings */}
      {activeTab === 'General' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Profile Section */}
          <div className="bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.08] bg-white/[0.02]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-slate-400">person</span>
                <h3 className="text-white font-medium">Profile</h3>
              </div>
            </div>
            <div className="p-5 flex flex-col gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Name</label>
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-sm text-white placeholder-slate-500 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Email</label>
                <input
                  type="email"
                  value={profileEmail}
                  onChange={(e) => setProfileEmail(e.target.value)}
                  className="w-full h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-sm text-white placeholder-slate-500 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all"
                />
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={saveProfile}
                  disabled={profileSaving}
                  className="h-8 px-3 bg-primary hover:bg-blue-600 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors"
                >
                  {profileSaving ? 'Saving...' : 'Save Profile'}
                </button>
                {profileMsg && (
                  <span className={cn('text-xs font-medium', profileMsg === 'Saved' ? 'text-green-400' : 'text-red-400')}>
                    {profileMsg}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Preferences Section */}
          <div className="bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.08] bg-white/[0.02]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-slate-400">tune</span>
                <h3 className="text-white font-medium">Preferences</h3>
              </div>
            </div>
            <div className="p-5 flex flex-col gap-2">
              <div className="flex items-center justify-between p-3 rounded-lg hover:bg-white/5 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-slate-500/10 flex items-center justify-center">
                    <span className="material-symbols-outlined text-[18px] text-slate-400">dark_mode</span>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">Dark Mode</p>
                    <p className="text-xs text-slate-500">Enable dark theme</p>
                  </div>
                </div>
                <button
                  onClick={() => setDarkMode(!darkMode)}
                  className={cn('w-10 h-5 rounded-full relative transition-colors', darkMode ? 'bg-primary' : 'bg-white/10')}
                >
                  <div className={cn('w-4 h-4 bg-white rounded-full absolute top-0.5 shadow transition-all', darkMode ? 'right-0.5' : 'left-0.5')} />
                </button>
              </div>
              <div className="flex items-center justify-between p-3 rounded-lg hover:bg-white/5 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center">
                    <span className="material-symbols-outlined text-[18px] text-blue-400">notifications</span>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">Notifications</p>
                    <p className="text-xs text-slate-500">Task update alerts</p>
                  </div>
                </div>
                <button
                  onClick={() => setNotifications(!notifications)}
                  className={cn('w-10 h-5 rounded-full relative transition-colors', notifications ? 'bg-primary' : 'bg-white/10')}
                >
                  <div className={cn('w-4 h-4 bg-white rounded-full absolute top-0.5 shadow transition-all', notifications ? 'right-0.5' : 'left-0.5')} />
                </button>
              </div>
            </div>
          </div>

          {/* GitHub Token Section */}
          <div className="bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.08] bg-white/[0.02]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-slate-400">key</span>
                <h3 className="text-white font-medium">GitHub Token</h3>
              </div>
            </div>
            <div className="p-5 flex flex-col gap-3">
              <p className="text-xs text-slate-500">Personal access token for GitHub API access</p>
              <input
                type="password"
                value={githubToken}
                onChange={(e) => setGithubToken(e.target.value)}
                placeholder="ghp_..."
                className="w-full h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-sm text-white placeholder-slate-600 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all font-mono"
              />
              <div className="flex items-center gap-3">
                <button
                  onClick={saveGithubToken}
                  disabled={tokenSaving || !githubToken}
                  className="h-8 px-3 bg-primary hover:bg-blue-600 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors"
                >
                  {tokenSaving ? 'Saving...' : 'Save Token'}
                </button>
                {tokenMsg && (
                  <span className={cn('text-xs font-medium', tokenMsg === 'Saved' ? 'text-green-400' : 'text-red-400')}>
                    {tokenMsg}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Platform Links Section */}
          <div className="bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] overflow-hidden lg:col-span-2">
            <div className="px-5 py-4 border-b border-white/[0.08] bg-white/[0.02]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-slate-400">link</span>
                <h3 className="text-white font-medium">Platform Connections</h3>
              </div>
            </div>
            <div className="p-5">
              {linkMsg && (
                <div className={cn('mb-4 p-3 rounded-lg text-sm', linkMsg.includes('unlinked') || linkMsg.includes('generated') ? 'bg-green-500/10 text-green-400 border border-green-500/20' : 'bg-red-500/10 text-red-400 border border-red-500/20')}>
                  {linkMsg}
                </div>
              )}

              {linkCode && linkPlatform && (
                <div className="mb-4 p-4 bg-blue-500/10 border border-blue-500/20 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="material-symbols-outlined text-[20px] text-blue-400">qr_code</span>
                    <h4 className="text-white font-medium">Link Code Generated</h4>
                  </div>
                  <div className="flex items-center gap-3 mb-2">
                    <code className="bg-black/20 px-3 py-2 rounded text-lg font-mono text-white tracking-wider">
                      {linkCode}
                    </code>
                    <button
                      onClick={() => navigator.clipboard.writeText(linkCode)}
                      className="h-8 px-2 bg-white/10 hover:bg-white/20 text-white rounded text-xs transition-colors"
                      title="Copy code"
                    >
                      <span className="material-symbols-outlined text-[16px]">content_copy</span>
                    </button>
                  </div>
                  <p className="text-xs text-blue-300">
                    {linkPlatform === 'telegram' 
                      ? 'Send /link ' + linkCode + ' to @QuintC4Bot on Telegram'
                      : 'Send /link ' + linkCode + ' to Quint on Discord'
                    }
                  </p>
                  {linkExpiry && (
                    <p className="text-xs text-slate-500 mt-1">
                      Expires in {Math.max(0, Math.ceil((linkExpiry - Date.now()) / 60000))} minutes
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Telegram */}
                <div className="flex items-center justify-between p-3 rounded-lg bg-white/5 border border-white/[0.08]">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#26A5E4]/10 flex items-center justify-center text-[#26A5E4]">
                      {BrandIcons.telegram()}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">Telegram</p>
                      <p className="text-xs text-slate-500">
                        {linkStatus?.telegram?.linked ? `ID: ${linkStatus.telegram.id}` : 'Not connected'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {linkStatus?.telegram?.linked ? (
                      <span className="w-2 h-2 bg-green-400 rounded-full"></span>
                    ) : (
                      <button
                        onClick={() => generateLinkCode('telegram')}
                        disabled={linkGenerating}
                        className="h-7 px-2 bg-blue-500/20 hover:bg-blue-500/30 text-blue-400 rounded text-xs font-medium transition-colors disabled:opacity-50"
                      >
                        {linkGenerating ? '...' : 'Connect'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Discord */}
                <div className="flex items-center justify-between p-3 rounded-lg bg-white/5 border border-white/[0.08]">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#5865F2]/10 flex items-center justify-center text-[#5865F2]">
                      {BrandIcons.discord()}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">Discord</p>
                      <p className="text-xs text-slate-500">
                        {linkStatus?.discord?.linked ? `ID: ${linkStatus.discord.id}` : 'Not connected'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {linkStatus?.discord?.linked ? (
                      <span className="w-2 h-2 bg-green-400 rounded-full"></span>
                    ) : (
                      <button
                        onClick={() => generateLinkCode('discord')}
                        disabled={linkGenerating}
                        className="h-7 px-2 bg-purple-500/20 hover:bg-purple-500/30 text-purple-400 rounded text-xs font-medium transition-colors disabled:opacity-50"
                      >
                        {linkGenerating ? '...' : 'Connect'}
                      </button>
                    )}
                  </div>
                </div>

                {/* GitHub */}
                <div className="flex items-center justify-between p-3 rounded-lg bg-white/5 border border-white/[0.08]">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-white">
                      {BrandIcons.github()}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">GitHub</p>
                      <p className="text-xs text-slate-500">
                        {linkStatus?.github?.linked ? `@${linkStatus.github.username}` : 'Not connected'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {linkStatus?.github?.linked ? (
                      <span className="w-2 h-2 bg-green-400 rounded-full"></span>
                    ) : (
                      <span className="text-xs text-slate-500">Via token</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Unlink options */}
              {(linkStatus?.telegram?.linked || linkStatus?.discord?.linked) && (
                <div className="mt-4 pt-4 border-t border-white/[0.08]">
                  <p className="text-xs text-slate-500 mb-2">Disconnect platforms:</p>
                  <div className="flex gap-2">
                    {linkStatus.telegram?.linked && (
                      <button
                        onClick={() => unlinkPlatform('telegram')}
                        className="h-7 px-3 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 rounded text-xs font-medium transition-colors"
                      >
                        Unlink Telegram
                      </button>
                    )}
                    {linkStatus.discord?.linked && (
                      <button
                        onClick={() => unlinkPlatform('discord')}
                        className="h-7 px-3 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 rounded text-xs font-medium transition-colors"
                      >
                        Unlink Discord
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Sign Out Section */}
          <div className="bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] overflow-hidden lg:col-span-2">
            <div className="px-5 py-4 border-b border-white/[0.08] bg-white/[0.02]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-slate-400">logout</span>
                <h3 className="text-white font-medium">Session</h3>
              </div>
            </div>
            <div className="p-5">
              <button
                onClick={handleSignOut}
                className="h-8 px-4 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 rounded-lg text-xs font-medium transition-colors"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Credentials Vault — redirect to dedicated page */}
      {activeTab === 'Credentials' && (
        <div className="flex flex-col items-center gap-4 py-12">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
            <span className="material-symbols-outlined text-[32px] text-primary">shield_lock</span>
          </div>
          <div className="text-center">
            <h3 className="text-white font-medium text-lg mb-1">Credentials Vault</h3>
            <p className="text-slate-400 text-sm max-w-md">
              Manage organization-wide API keys, tokens, and secrets.
              All values are encrypted with AES-256-GCM.
            </p>
          </div>
          <Link
            href="/settings/credentials"
            className="flex items-center gap-2 h-10 px-5 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">lock_open</span>
            Open Credentials Vault
          </Link>
        </div>
      )}

      {/* Integrations */}
      {activeTab === 'Integrations' && (
        <div className="flex flex-col gap-4">
          {loading && (
            <div className="text-center py-8 text-slate-400 text-sm">Loading integrations...</div>
          )}

          {Object.entries(integrationMeta).map(([category, meta]) => {
            const status = getStatusForCategory(category)
            const badge = getStatusBadge(status)
            const isExpanded = expandedCategory === category
            const fields = settingsData[category] || []

            return (
              <div
                key={category}
                className="bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] overflow-hidden transition-all duration-200"
              >
                {/* Integration header - clickable */}
                <button
                  onClick={() => setExpandedCategory(isExpanded ? null : category)}
                  className="w-full px-5 py-4 flex items-center gap-4 hover:bg-white/[0.02] transition-colors"
                >
                  <div className={cn('w-10 h-10 rounded-lg flex items-center justify-center border border-white/[0.08] shrink-0', meta.iconBg, meta.iconColor)}>
                    {meta.brandIcon ? BrandIcons[meta.brandIcon]() : (
                      <span className={cn('material-symbols-outlined text-[20px]', meta.iconColor)}>{meta.icon}</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 text-left">
                    <div className="flex items-center gap-2">
                      <h3 className="text-white font-medium">{categoryLabels[category]}</h3>
                      <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border', badge.bgClass)}>
                        <span className={cn('w-1.5 h-1.5 rounded-full', badge.dotClass)} />
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-slate-500 text-xs mt-0.5">{meta.description}</p>
                    {status && (
                      <p className="text-slate-600 text-xs mt-0.5">
                        {status.configured}/{status.total} settings configured
                      </p>
                    )}
                  </div>
                  <span className={cn('material-symbols-outlined text-[20px] text-slate-500 transition-transform', isExpanded && 'rotate-180')}>
                    expand_more
                  </span>
                </button>

                {/* Expanded settings fields */}
                {isExpanded && (
                  <div className="border-t border-white/[0.08]">
                    <div className="p-5 flex flex-col gap-4">
                      {fields.map((field) => {
                        const isEditing = field.key in editValues
                        const isSaving = saving === field.key

                        return (
                          <div key={field.key} className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-medium text-slate-400">{field.label}</label>
                              {field.source === 'env' && (
                                <span className="text-[10px] px-1.5 py-0.5 bg-blue-500/10 border border-blue-500/20 text-blue-400 rounded">
                                  from .env
                                </span>
                              )}
                            </div>
                            <div className="flex gap-2">
                              <input
                                type={field.sensitive && !isEditing ? 'password' : 'text'}
                                value={isEditing ? editValues[field.key] : (field.value || '')}
                                placeholder={field.configured ? (field.sensitive ? '••••••••' : '') : 'Not configured'}
                                onChange={(e) =>
                                  setEditValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                                }
                                onFocus={() => {
                                  if (!(field.key in editValues)) {
                                    setEditValues((prev) => ({ ...prev, [field.key]: '' }))
                                  }
                                }}
                                className="flex-1 h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-sm text-white placeholder-slate-600 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all font-mono"
                              />
                              {isEditing && (
                                <div className="flex gap-1.5">
                                  <button
                                    onClick={() => saveSetting(field.key)}
                                    disabled={isSaving || !editValues[field.key]}
                                    className="h-9 px-3 bg-primary hover:bg-blue-600 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors"
                                  >
                                    {isSaving ? 'Saving...' : 'Save'}
                                  </button>
                                  <button
                                    onClick={() =>
                                      setEditValues((prev) => {
                                        const next = { ...prev }
                                        delete next[field.key]
                                        return next
                                      })
                                    }
                                    className="h-9 px-3 bg-white/5 hover:bg-white/10 text-slate-400 rounded-lg text-xs font-medium transition-colors"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        )
                      })}

                      {/* Test Connection button */}
                      <div className="flex items-center gap-3 pt-2 border-t border-white/[0.06]">
                        <button
                          onClick={() => testConnection(category)}
                          disabled={testing === category}
                          className="h-8 px-3 bg-white/5 hover:bg-white/10 disabled:opacity-50 text-slate-300 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            {testing === category ? 'hourglass_empty' : 'cable'}
                          </span>
                          {testing === category ? 'Testing...' : 'Test Connection'}
                        </button>
                        {testResult[category] && (
                          <span
                            className={cn(
                              'text-xs font-medium',
                              testResult[category]?.ok ? 'text-green-400' : 'text-red-400'
                            )}
                          >
                            {testResult[category]?.ok
                              ? 'Connection successful'
                              : testResult[category]?.error || 'Connection failed'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Business Units */}
      {activeTab === 'Business Units' && (
        <div className="bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.02]">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-slate-400">corporate_fare</span>
              <h3 className="text-white font-medium">Business Units</h3>
            </div>
            <button className="flex items-center gap-1.5 h-8 px-3 bg-primary hover:bg-blue-600 text-white rounded-lg text-xs font-medium transition-colors">
              <span className="material-symbols-outlined text-[16px]">add</span>
              Add Unit
            </button>
          </div>
          <div className="divide-y divide-white/[0.08]">
            {businessUnits.map((unit) => (
              <div
                key={unit.slug}
                className="px-5 py-4 flex items-center justify-between hover:bg-white/[0.02] transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-purple-500/10 flex items-center justify-center border border-purple-500/20">
                    <span className="material-symbols-outlined text-[18px] text-purple-400">business</span>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">{unit.name}</p>
                    <p className="text-xs text-slate-500">{unit.projects} projects</p>
                  </div>
                </div>
                <button className="text-slate-600 hover:text-white transition-colors opacity-0 group-hover:opacity-100">
                  <span className="material-symbols-outlined text-[18px]">edit</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
