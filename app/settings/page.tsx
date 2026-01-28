'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'

const tabs = ['General', 'Integrations', 'Business Units']

const integrations = [
  {
    name: 'GitHub',
    description: 'Sync repositories, issues, and pull requests',
    icon: 'code',
    iconBg: 'bg-gray-700/30',
    iconColor: 'text-gray-300',
    status: 'connected',
    details: ['Organization: CodeVier', 'GitHub App: codevier-ops-hub'],
  },
  {
    name: 'Coolify',
    description: 'Deploy applications and manage infrastructure',
    icon: 'rocket_launch',
    iconBg: 'bg-purple-500/10',
    iconColor: 'text-purple-400',
    status: 'connected',
    details: ['Server: coolify.codevier.com', 'Server IP: 46.224.238.157'],
  },
  {
    name: 'Cloudflare',
    description: 'DNS management and domain routing',
    icon: 'public',
    iconBg: 'bg-orange-500/10',
    iconColor: 'text-orange-400',
    status: 'connected',
    details: ['Zone: codevier.com'],
  },
  {
    name: 'MoltBot',
    description: 'AI assistant for project management via chat',
    icon: 'smart_toy',
    iconBg: 'bg-blue-500/10',
    iconColor: 'text-blue-400',
    status: 'pending',
    details: [],
  },
]

const businessUnits = [
  { name: 'CodeVier Operations Hub', slug: 'codevier', projects: 1 },
  { name: 'SolveMatiq', slug: 'solvematiq', projects: 2 },
  { name: 'ServeMatiq', slug: 'servematiq', projects: 0 },
]

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState('General')
  const [darkMode, setDarkMode] = useState(true)
  const [notifications, setNotifications] = useState(true)

  return (
    <div className="max-w-[900px] mx-auto flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-3xl font-black tracking-tight text-white drop-shadow-sm">
            Settings
          </h2>
          <p className="text-slate-400 text-sm">
            Configure your account and integrations
          </p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2.5 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-bold transition-all shadow-[0_0_20px_-5px_rgba(60,131,246,0.5)]">
          <span className="material-symbols-outlined text-[20px]">save</span>
          Save Changes
        </button>
      </header>

      {/* Tabs */}
      <div className="border-b border-white/[0.08]">
        <div className="flex gap-8">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                'flex flex-col items-center justify-center border-b-[3px] pb-3 pt-2 px-1 cursor-pointer transition-colors',
                activeTab === tab
                  ? 'border-primary text-white'
                  : 'border-transparent text-slate-400 hover:text-white'
              )}
            >
              <span className="text-sm font-bold tracking-wide">{tab}</span>
            </button>
          ))}
        </div>
      </div>

      {/* General Settings */}
      {activeTab === 'General' && (
        <div className="flex flex-col gap-6">
          {/* Profile Section */}
          <div className="bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.08] bg-white/5">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-slate-400">person</span>
                <h3 className="text-white font-bold text-lg">Profile</h3>
              </div>
            </div>
            <div className="p-6 flex flex-col gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Name
                </label>
                <input
                  type="text"
                  defaultValue="Ruud"
                  className="w-full h-10 bg-white/5 border border-white/[0.08] rounded-lg px-4 text-sm text-white placeholder-slate-500 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Email
                </label>
                <input
                  type="email"
                  defaultValue="ruud@codevier.com"
                  className="w-full h-10 bg-white/5 border border-white/[0.08] rounded-lg px-4 text-sm text-white placeholder-slate-500 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all"
                />
              </div>
            </div>
          </div>

          {/* Preferences Section */}
          <div className="bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.08] bg-white/5">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-slate-400">tune</span>
                <h3 className="text-white font-bold text-lg">Preferences</h3>
              </div>
            </div>
            <div className="p-6 flex flex-col gap-4">
              {/* Dark Mode Toggle */}
              <div className="flex items-center justify-between p-4 rounded-lg hover:bg-white/5 transition-colors">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-lg bg-slate-500/10 flex items-center justify-center">
                    <span className="material-symbols-outlined text-slate-400">dark_mode</span>
                  </div>
                  <div>
                    <p className="font-medium text-white">Dark Mode</p>
                    <p className="text-sm text-slate-400">
                      Enable dark theme for the interface
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setDarkMode(!darkMode)}
                  className={cn(
                    'w-12 h-6 rounded-full relative transition-colors',
                    darkMode ? 'bg-primary' : 'bg-white/10'
                  )}
                >
                  <div
                    className={cn(
                      'w-5 h-5 bg-white rounded-full absolute top-0.5 shadow transition-all',
                      darkMode ? 'right-0.5' : 'left-0.5'
                    )}
                  />
                </button>
              </div>

              {/* Notifications Toggle */}
              <div className="flex items-center justify-between p-4 rounded-lg hover:bg-white/5 transition-colors">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
                    <span className="material-symbols-outlined text-blue-400">notifications</span>
                  </div>
                  <div>
                    <p className="font-medium text-white">Notifications</p>
                    <p className="text-sm text-slate-400">
                      Receive notifications for task updates
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setNotifications(!notifications)}
                  className={cn(
                    'w-12 h-6 rounded-full relative transition-colors',
                    notifications ? 'bg-primary' : 'bg-white/10'
                  )}
                >
                  <div
                    className={cn(
                      'w-5 h-5 bg-white rounded-full absolute top-0.5 shadow transition-all',
                      notifications ? 'right-0.5' : 'left-0.5'
                    )}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Integrations */}
      {activeTab === 'Integrations' && (
        <div className="flex flex-col gap-4">
          {integrations.map((integration) => (
            <div
              key={integration.name}
              className="group bg-glass-dark backdrop-blur-md rounded-xl p-5 border border-white/[0.08] hover:border-primary/50 transition-all duration-200"
            >
              <div className="flex items-start gap-4">
                <div
                  className={cn(
                    'w-12 h-12 rounded-lg flex items-center justify-center border border-white/[0.08]',
                    integration.iconBg
                  )}
                >
                  <span className={cn('material-symbols-outlined', integration.iconColor)}>
                    {integration.icon}
                  </span>
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h3 className="text-white text-lg font-bold">{integration.name}</h3>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border',
                        integration.status === 'connected'
                          ? 'bg-green-500/10 border-green-500/20 text-green-400'
                          : 'bg-yellow-500/10 border-yellow-500/20 text-yellow-400'
                      )}
                    >
                      <span
                        className={cn(
                          'w-1.5 h-1.5 rounded-full',
                          integration.status === 'connected' ? 'bg-green-500' : 'bg-yellow-500'
                        )}
                      />
                      {integration.status === 'connected' ? 'Connected' : 'Pending Setup'}
                    </span>
                  </div>
                  <p className="text-slate-400 text-sm mt-1">{integration.description}</p>
                  {integration.details.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
                      {integration.details.map((detail, i) => (
                        <span key={i}>{detail}</span>
                      ))}
                    </div>
                  )}
                  {integration.status === 'pending' && (
                    <button className="mt-3 px-4 py-2 text-sm bg-primary hover:bg-blue-600 text-white rounded-lg font-bold transition-colors">
                      Configure {integration.name}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Business Units */}
      {activeTab === 'Business Units' && (
        <div className="bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between bg-white/5">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-slate-400">corporate_fare</span>
              <h3 className="text-white font-bold text-lg">Business Units</h3>
            </div>
            <button className="flex items-center gap-2 px-3 py-1.5 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-bold transition-colors">
              <span className="material-symbols-outlined text-[18px]">add</span>
              Add Unit
            </button>
          </div>
          <div className="divide-y divide-white/[0.08]">
            {businessUnits.map((unit) => (
              <div
                key={unit.slug}
                className="px-6 py-4 flex items-center justify-between hover:bg-white/5 transition-colors group"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center border border-purple-500/20">
                    <span className="material-symbols-outlined text-purple-400">business</span>
                  </div>
                  <div>
                    <p className="font-medium text-white">{unit.name}</p>
                    <p className="text-sm text-slate-500">{unit.projects} projects</p>
                  </div>
                </div>
                <button className="text-sm text-slate-500 hover:text-white transition-colors opacity-0 group-hover:opacity-100">
                  <span className="material-symbols-outlined">edit</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
