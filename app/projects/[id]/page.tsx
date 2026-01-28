'use client'

import { useParams } from 'next/navigation'
import Link from 'next/link'
import { cn } from '@/lib/utils'

// Mock data
const mockProject = {
  id: 'CV-ALPHA-01',
  name: 'CodeVier Analytics Platform',
  status: 'live',
  lastDeployed: '2h ago',
  frontendUrl: 'https://app.codevier.io',
  backendUrl: 'https://api.codevier.io/docs',
  githubUrl: 'https://github.com/CodeVier/analytics-platform',
  infrastructure: [
    { name: 'Repository Connected', detail: 'master branch synced', status: 'ok', icon: 'link' },
    { name: 'DNS Configuration', detail: 'app.codevier.io propagated', status: 'ok', icon: 'settings_ethernet' },
    { name: 'SSL Certificates', detail: 'Valid until Dec 2024', status: 'ok', icon: 'lock' },
    { name: 'Coolify Instance', detail: 'v4.0.0-beta.12', status: 'ok', icon: 'rocket_launch' },
    { name: 'Database Backups', detail: 'Last backup > 24h ago', status: 'warning', icon: 'warning' },
  ],
  epics: [
    { name: 'User Authentication', detail: 'Feature Set A • 12/15 tasks', progress: 80 },
    { name: 'Payment Gateway Integration', detail: 'Stripe API • 4/8 tasks', progress: 50 },
    { name: 'Reporting Dashboard', detail: 'Chart.js implementation • 1/10 tasks', progress: 10 },
    { name: 'Mobile Responsiveness', detail: 'Scheduled for Q4', progress: 0 },
  ],
  developers: 5,
}

export default function ProjectDetailPage() {
  const params = useParams()

  return (
    <div className="max-w-[1200px] mx-auto flex flex-col gap-6">
      {/* Breadcrumbs */}
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/"
          className="text-slate-400 hover:text-white text-sm font-medium transition-colors"
        >
          Dashboard
        </Link>
        <span className="material-symbols-outlined text-slate-500 text-base">chevron_right</span>
        <Link
          href="/projects"
          className="text-slate-400 hover:text-white text-sm font-medium transition-colors"
        >
          Projects
        </Link>
        <span className="material-symbols-outlined text-slate-500 text-base">chevron_right</span>
        <span className="text-white text-sm font-medium bg-white/5 px-2 py-0.5 rounded border border-white/[0.08]">
          {mockProject.id}
        </span>
      </div>

      {/* Page Heading */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-white text-3xl md:text-4xl font-black tracking-tight">
            {mockProject.name}
          </h1>
          <div className="flex items-center gap-3 text-slate-400 text-sm">
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-base">fingerprint</span>
              <span>ID: {mockProject.id}</span>
            </span>
            <span>•</span>
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-base">schedule</span>
              <span>Last deployed {mockProject.lastDeployed}</span>
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button className="flex items-center gap-2 h-10 px-4 bg-white/5 border border-white/[0.08] hover:border-primary/50 text-white text-sm font-medium rounded-lg transition-all">
            <span className="material-symbols-outlined text-lg">edit</span>
            <span>Edit Config</span>
          </button>
          <div className="flex items-center gap-2 h-10 px-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm font-bold rounded-lg shadow-[0_0_10px_rgba(16,185,129,0.1)]">
            <span className="relative flex h-2.5 w-2.5 mr-1">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
            </span>
            Status: Live
          </div>
        </div>
      </div>

      {/* Quick Links Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Frontend */}
        <a
          href={mockProject.frontendUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center gap-4 rounded-xl border border-white/[0.08] bg-glass-dark backdrop-blur-md p-5 hover:border-primary/50 hover:bg-white/5 transition-all duration-200"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400 group-hover:bg-blue-500 group-hover:text-white transition-colors">
            <span className="material-symbols-outlined">public</span>
          </div>
          <div className="flex flex-col">
            <h3 className="text-white text-base font-bold">Frontend App</h3>
            <p className="text-slate-400 text-xs">Production URL</p>
          </div>
          <span className="material-symbols-outlined ml-auto text-slate-500 group-hover:translate-x-1 group-hover:text-white transition-all">
            arrow_forward
          </span>
        </a>

        {/* Backend */}
        <a
          href={mockProject.backendUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center gap-4 rounded-xl border border-white/[0.08] bg-glass-dark backdrop-blur-md p-5 hover:border-primary/50 hover:bg-white/5 transition-all duration-200"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-purple-500/10 text-purple-400 group-hover:bg-purple-500 group-hover:text-white transition-colors">
            <span className="material-symbols-outlined">dns</span>
          </div>
          <div className="flex flex-col">
            <h3 className="text-white text-base font-bold">Backend API</h3>
            <p className="text-slate-400 text-xs">Swagger / Docs</p>
          </div>
          <span className="material-symbols-outlined ml-auto text-slate-500 group-hover:translate-x-1 group-hover:text-white transition-all">
            arrow_forward
          </span>
        </a>

        {/* GitHub */}
        <a
          href={mockProject.githubUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center gap-4 rounded-xl border border-white/[0.08] bg-glass-dark backdrop-blur-md p-5 hover:border-primary/50 hover:bg-white/5 transition-all duration-200"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-gray-700/30 text-gray-300 group-hover:bg-white group-hover:text-black transition-colors">
            <span className="material-symbols-outlined">code</span>
          </div>
          <div className="flex flex-col">
            <h3 className="text-white text-base font-bold">GitHub Repo</h3>
            <p className="text-slate-400 text-xs">Source Code</p>
          </div>
          <span className="material-symbols-outlined ml-auto text-slate-500 group-hover:translate-x-1 group-hover:text-white transition-all">
            arrow_forward
          </span>
        </a>
      </div>

      {/* Main Content Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pb-8">
        {/* Left Column: Infrastructure Checklist */}
        <div className="flex flex-col rounded-xl border border-white/[0.08] bg-glass-dark backdrop-blur-md overflow-hidden h-full">
          <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between bg-white/5">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-slate-400">verified_user</span>
              <h3 className="text-white font-bold text-lg">Infrastructure Checklist</h3>
            </div>
            <span className="text-xs font-medium px-2 py-1 rounded bg-green-500/10 text-green-400 border border-green-500/20">
              All Systems Normal
            </span>
          </div>
          <div className="p-6 flex flex-col gap-1">
            {mockProject.infrastructure.map((item, index) => (
              <div
                key={index}
                className={cn(
                  'flex items-center gap-4 p-3 rounded-lg hover:bg-white/5 transition-colors group',
                  item.status === 'warning' && 'mt-2 border-t border-dashed border-white/[0.08]'
                )}
              >
                <div
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                    item.status === 'ok'
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-amber-500/20 text-amber-400'
                  )}
                >
                  <span className="material-symbols-outlined text-lg">
                    {item.status === 'ok' ? 'check' : 'warning'}
                  </span>
                </div>
                <div className="flex flex-col flex-1">
                  <span className="text-white text-sm font-medium">{item.name}</span>
                  <span className="text-slate-400 text-xs">{item.detail}</span>
                </div>
                {item.status === 'warning' ? (
                  <button className="text-xs bg-amber-500/10 text-amber-500 hover:bg-amber-500 hover:text-white px-2 py-1 rounded border border-amber-500/20 transition-all">
                    Fix
                  </button>
                ) : (
                  <span className="material-symbols-outlined text-gray-600 group-hover:text-white transition-colors text-lg">
                    {item.icon}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Epics List */}
        <div className="flex flex-col rounded-xl border border-white/[0.08] bg-glass-dark backdrop-blur-md overflow-hidden h-full">
          <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between bg-white/5">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-slate-400">rocket</span>
              <h3 className="text-white font-bold text-lg">Active Epics</h3>
            </div>
            <Link
              href="/epics"
              className="text-primary hover:text-white text-xs font-bold uppercase tracking-wider transition-colors"
            >
              View All
            </Link>
          </div>
          <div className="p-6 flex flex-col gap-6">
            {mockProject.epics.map((epic, index) => (
              <div
                key={index}
                className={cn('flex flex-col gap-2', epic.progress === 0 && 'opacity-60')}
              >
                <div className="flex justify-between items-end">
                  <div className="flex flex-col">
                    <span className="text-white text-sm font-bold">{epic.name}</span>
                    <span className="text-slate-400 text-xs">{epic.detail}</span>
                  </div>
                  <span
                    className={cn(
                      'text-sm font-bold',
                      epic.progress > 0 ? 'text-primary' : 'text-slate-500'
                    )}
                  >
                    {epic.progress}%
                  </span>
                </div>
                <div className="w-full bg-white/5 rounded-full h-2">
                  <div
                    className="bg-primary h-2 rounded-full transition-all"
                    style={{ width: `${epic.progress}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Footer */}
          <div className="mt-auto border-t border-white/[0.08] bg-white/5 p-4">
            <div className="flex items-center gap-3">
              <div className="flex -space-x-2 overflow-hidden">
                <div
                  className="inline-block h-6 w-6 rounded-full ring-2 ring-[#1a1a1a]"
                  style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}
                />
                <div
                  className="inline-block h-6 w-6 rounded-full ring-2 ring-[#1a1a1a]"
                  style={{ background: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)' }}
                />
                <div
                  className="inline-block h-6 w-6 rounded-full ring-2 ring-[#1a1a1a]"
                  style={{ background: 'linear-gradient(135deg, #84fab0 0%, #8fd3f4 100%)' }}
                />
              </div>
              <span className="text-slate-400 text-xs">
                {mockProject.developers} developers active
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
