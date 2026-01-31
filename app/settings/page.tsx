'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import { clearAuthToken } from '@/lib/auth'

const tabs = ['General', 'Credentials', 'Integrations', 'Business Units']

import { TelegramIcon, DiscordIcon, GitHubIcon } from '@/components/icons/BrandIcons'
import { usePageContext } from '@/lib/usePageContext'
import { useAutoRefresh } from '@/lib/useAutoRefresh'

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

const brandIconMap = { github: GitHubIcon, telegram: TelegramIcon, discord: DiscordIcon } as const

const integrationMeta: Record<string, { description: string; icon: string; iconBg: string; iconColor: string; brandIcon?: keyof typeof brandIconMap }> = {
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

  usePageContext({ filters: { tab: activeTab } }, [activeTab])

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
    <div className="max-w-[1200px] mx-auto flex flex-col gap-4 sm:gap-6">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-3 sm:gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white">Settings</h1>
          <p className="text-sm text-slate-400">
            Configure your account and integrations
          </p>
        </div>
      </header>

      {/* Tabs */}
      <div className="border-b border-white/[0.08] overflow-x-auto">
        <div className="flex gap-4 sm:gap-6">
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
                      <TelegramIcon />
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
                      <DiscordIcon />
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
                      <GitHubIcon />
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
                    {meta.brandIcon ? (() => { const Icon = brandIconMap[meta.brandIcon!]; return <Icon /> })() : (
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
