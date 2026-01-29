'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'

const tabs = ['Overview', 'Skills', 'Channels']

const stats = [
  { label: 'Commands Today', value: '47', icon: 'terminal', iconBg: 'bg-blue-500/10', iconColor: 'text-blue-400' },
  { label: 'Success Rate', value: '98.2%', icon: 'check_circle', iconBg: 'bg-green-500/10', iconColor: 'text-green-400' },
  { label: 'Avg Response', value: '1.2s', icon: 'speed', iconBg: 'bg-orange-500/10', iconColor: 'text-orange-400' },
  { label: 'Active Sessions', value: '3', icon: 'forum', iconBg: 'bg-purple-500/10', iconColor: 'text-purple-400' },
]

const skills = [
  {
    name: 'create-project',
    description: 'Create a new project with full infrastructure provisioning',
    status: 'active' as const,
    usageCount: 12,
    lastUsed: '2h ago',
  },
  {
    name: 'list-projects',
    description: 'List all projects, optionally filtered by business unit',
    status: 'active' as const,
    usageCount: 89,
    lastUsed: '10m ago',
  },
  {
    name: 'get-project-status',
    description: 'Returns project details including deployment URLs and health',
    status: 'active' as const,
    usageCount: 156,
    lastUsed: '5m ago',
  },
  {
    name: 'create-task',
    description: 'Create a task and sync to GitHub issue',
    status: 'active' as const,
    usageCount: 34,
    lastUsed: '1h ago',
  },
  {
    name: 'update-task',
    description: 'Update task status, description, or assignee',
    status: 'active' as const,
    usageCount: 67,
    lastUsed: '30m ago',
  },
  {
    name: 'trigger-deployment',
    description: 'Trigger a new deployment for frontend or backend',
    status: 'active' as const,
    usageCount: 8,
    lastUsed: '4h ago',
  },
  {
    name: 'generate-prd',
    description: 'Generate a Product Requirements Document from an idea',
    status: 'planned' as const,
    usageCount: 0,
    lastUsed: null,
  },
  {
    name: 'review-code',
    description: 'AI-powered code review on pull requests',
    status: 'planned' as const,
    usageCount: 0,
    lastUsed: null,
  },
]

const channels = [
  {
    name: 'Web Dashboard',
    description: 'Embedded chat in CodeVier Ops Hub',
    icon: 'public',
    iconBg: 'bg-blue-500/10',
    iconColor: 'text-blue-400',
    status: 'connected' as const,
    detail: 'Built-in sidebar panel',
  },
  {
    name: 'Slack',
    description: 'Team workspace integration',
    icon: 'tag',
    iconBg: 'bg-purple-500/10',
    iconColor: 'text-purple-400',
    status: 'planned' as const,
    detail: 'Workspace: CodeVier',
  },
  {
    name: 'WhatsApp',
    description: 'Mobile notifications and quick commands',
    icon: 'chat',
    iconBg: 'bg-green-500/10',
    iconColor: 'text-green-400',
    status: 'planned' as const,
    detail: null,
  },
  {
    name: 'Discord',
    description: 'Community and development channel',
    icon: 'headset_mic',
    iconBg: 'bg-indigo-500/10',
    iconColor: 'text-indigo-400',
    status: 'planned' as const,
    detail: null,
  },
]

const recentCommands = [
  { command: 'list-projects --unit CodeVier', status: 'success' as const, time: '5m ago', duration: '0.8s' },
  { command: 'get-project-status analytics-platform', status: 'success' as const, time: '12m ago', duration: '1.1s' },
  { command: 'create-task "Fix auth timeout" --project customer-portal', status: 'success' as const, time: '1h ago', duration: '2.3s' },
  { command: 'trigger-deployment customer-portal --target frontend', status: 'success' as const, time: '2h ago', duration: '45s' },
  { command: 'create-project test-service --unit ServeMatiq', status: 'failed' as const, time: '3h ago', duration: '12s' },
]

export default function MoltBotPage() {
  const [activeTab, setActiveTab] = useState('Overview')

  return (
    <div className="max-w-[1200px] mx-auto flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-wrap justify-between items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="relative">
            <div className="size-12 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold text-lg shadow-[0_0_20px_rgba(99,102,241,0.4)] border border-white/20">
              MB
            </div>
            <div className="absolute bottom-0 right-0 size-3.5 rounded-full bg-emerald-500 border-2 border-[#0a0a0a] shadow-lg" />
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-bold text-white">MoltBot</h1>
            <p className="text-sm text-slate-400">
              AI assistant for project management and operations
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 h-9 px-4 bg-green-500/10 border border-green-500/20 text-green-400 text-sm font-medium rounded-lg">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
            </span>
            Online
          </div>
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

      {/* Overview Tab */}
      {activeTab === 'Overview' && (
        <>
          {/* Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {stats.map((stat) => (
              <div key={stat.label} className="bg-glass-dark rounded-xl border border-white/[0.08] p-4 flex items-center gap-3">
                <div className={cn('w-10 h-10 rounded-lg flex items-center justify-center', stat.iconBg)}>
                  <span className={cn('material-symbols-outlined text-[20px]', stat.iconColor)}>{stat.icon}</span>
                </div>
                <div>
                  <p className="text-2xl font-bold text-white">{stat.value}</p>
                  <p className="text-xs text-slate-500">{stat.label}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Recent Commands + Connection */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Recent Commands */}
            <div className="bg-glass-dark rounded-xl border border-white/[0.08] overflow-hidden">
              <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.02]">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-slate-400">terminal</span>
                  <h3 className="text-white font-medium">Recent Commands</h3>
                </div>
              </div>
              <div className="p-3 flex flex-col gap-1">
                {recentCommands.map((cmd, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-3 p-3 rounded-lg hover:bg-white/[0.02] transition-colors"
                  >
                    <span
                      className={cn(
                        'material-symbols-outlined text-[16px]',
                        cmd.status === 'success' ? 'text-green-400' : 'text-red-400'
                      )}
                    >
                      {cmd.status === 'success' ? 'check_circle' : 'error'}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-white font-mono truncate">{cmd.command}</p>
                      <p className="text-xs text-slate-500">{cmd.time} &middot; {cmd.duration}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Connection Settings */}
            <div className="bg-glass-dark rounded-xl border border-white/[0.08] overflow-hidden">
              <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.02]">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-slate-400">settings</span>
                  <h3 className="text-white font-medium">Connection</h3>
                </div>
                <span className="text-xs font-medium px-2 py-0.5 rounded bg-green-500/10 text-green-400 border border-green-500/20">
                  Connected
                </span>
              </div>
              <div className="p-5 flex flex-col gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Gateway URL</label>
                  <div className="w-full h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 flex items-center text-sm text-slate-300 font-mono">
                    ws://localhost:18789
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Webhook Secret</label>
                  <div className="w-full h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 flex items-center text-sm text-slate-500">
                    &bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Model</label>
                  <div className="w-full h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 flex items-center text-sm text-slate-300">
                    Claude Opus 4.5
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Latency</label>
                  <div className="w-full h-9 bg-white/5 border border-white/[0.08] rounded-lg px-3 flex items-center gap-2 text-sm">
                    <span className="w-2 h-2 rounded-full bg-green-500" />
                    <span className="text-green-400">12ms</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Skills Tab */}
      {activeTab === 'Skills' && (
        <div className="flex flex-col gap-3">
          {skills.map((skill) => (
            <div
              key={skill.name}
              className={cn(
                'group bg-glass-dark backdrop-blur-md rounded-xl border border-white/[0.08] hover:border-primary/50 transition-all duration-200',
                skill.status === 'planned' && 'opacity-60'
              )}
            >
              <div className="p-5">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-indigo-500/10 flex items-center justify-center flex-shrink-0 border border-indigo-500/20">
                    <span className="material-symbols-outlined text-[20px] text-indigo-400">
                      {skill.status === 'active' ? 'extension' : 'schedule'}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="text-white font-medium font-mono leading-tight group-hover:text-primary transition-colors">
                          {skill.name}
                        </h3>
                        <p className="text-slate-500 text-xs mt-0.5">{skill.description}</p>
                      </div>
                      <span
                        className={cn(
                          'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border shrink-0',
                          skill.status === 'active'
                            ? 'bg-green-500/10 border-green-500/20 text-green-400'
                            : 'bg-slate-500/10 border-slate-500/20 text-slate-400'
                        )}
                      >
                        {skill.status === 'active' ? 'Active' : 'Planned'}
                      </span>
                    </div>
                    {skill.status === 'active' && (
                      <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
                        <span className="flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px]">bar_chart</span>
                          {skill.usageCount} uses
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px]">schedule</span>
                          Last used {skill.lastUsed}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Channels Tab */}
      {activeTab === 'Channels' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {channels.map((channel) => (
            <div
              key={channel.name}
              className="group bg-glass-dark backdrop-blur-md rounded-xl p-5 border border-white/[0.08] hover:border-primary/50 transition-all duration-200"
            >
              <div className="flex items-start gap-4">
                <div
                  className={cn(
                    'w-10 h-10 rounded-lg flex items-center justify-center border border-white/[0.08]',
                    channel.iconBg
                  )}
                >
                  <span className={cn('material-symbols-outlined text-[20px]', channel.iconColor)}>
                    {channel.icon}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-white font-medium">{channel.name}</h3>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border',
                        channel.status === 'connected'
                          ? 'bg-green-500/10 border-green-500/20 text-green-400'
                          : 'bg-slate-500/10 border-slate-500/20 text-slate-400'
                      )}
                    >
                      <span
                        className={cn(
                          'w-1.5 h-1.5 rounded-full',
                          channel.status === 'connected' ? 'bg-green-500' : 'bg-slate-500'
                        )}
                      />
                      {channel.status === 'connected' ? 'Connected' : 'Planned'}
                    </span>
                  </div>
                  <p className="text-slate-500 text-xs mt-1">{channel.description}</p>
                  {channel.detail && (
                    <p className="text-xs text-slate-600 mt-1">{channel.detail}</p>
                  )}
                  {channel.status === 'planned' && (
                    <button className="mt-3 h-8 px-3 text-xs bg-primary hover:bg-blue-600 text-white rounded-lg font-medium transition-colors">
                      Configure
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
