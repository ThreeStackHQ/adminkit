'use client'

import { useParams } from 'next/navigation'
import Link from 'next/link'
import { cn } from '@/lib/utils'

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
      <div className="flex items-center gap-1.5 text-sm">
        <Link href="/" className="text-slate-500 hover:text-white transition-colors">
          Dashboard
        </Link>
        <span className="material-symbols-outlined text-[16px] text-slate-600">chevron_right</span>
        <Link href="/projects" className="text-slate-500 hover:text-white transition-colors">
          Projects
        </Link>
        <span className="material-symbols-outlined text-[16px] text-slate-600">chevron_right</span>
        <span className="text-white font-medium bg-white/5 px-1.5 py-0.5 rounded border border-white/[0.08]">
          {mockProject.id}
        </span>
      </div>

      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold text-white">{mockProject.name}</h1>
          <div className="flex items-center gap-3 text-sm text-slate-500">
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">fingerprint</span>
              ID: {mockProject.id}
            </span>
            <span>•</span>
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">schedule</span>
              Last deployed {mockProject.lastDeployed}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button className="flex items-center gap-2 h-9 px-4 bg-white/5 border border-white/[0.08] hover:border-primary/50 text-white text-sm font-medium rounded-lg transition-all">
            <span className="material-symbols-outlined text-[18px]">edit</span>
            Edit Config
          </button>
          <div className="flex items-center gap-2 h-9 px-4 bg-green-500/10 border border-green-500/20 text-green-400 text-sm font-medium rounded-lg">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
            </span>
            Live
          </div>
        </div>
      </header>

      {/* Quick Links */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <a
          href={mockProject.frontendUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-glass-dark p-4 hover:border-primary/50 transition-all"
        >
          <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-400 group-hover:bg-blue-500 group-hover:text-white transition-colors">
            <span className="material-symbols-outlined text-[20px]">public</span>
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-white font-medium text-sm">Frontend App</h3>
            <p className="text-slate-500 text-xs truncate">{mockProject.frontendUrl}</p>
          </div>
          <span className="material-symbols-outlined text-[18px] text-slate-600 group-hover:text-white group-hover:translate-x-0.5 transition-all">
            arrow_forward
          </span>
        </a>

        <a
          href={mockProject.backendUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-glass-dark p-4 hover:border-primary/50 transition-all"
        >
          <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center text-purple-400 group-hover:bg-purple-500 group-hover:text-white transition-colors">
            <span className="material-symbols-outlined text-[20px]">dns</span>
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-white font-medium text-sm">Backend API</h3>
            <p className="text-slate-500 text-xs truncate">{mockProject.backendUrl}</p>
          </div>
          <span className="material-symbols-outlined text-[18px] text-slate-600 group-hover:text-white group-hover:translate-x-0.5 transition-all">
            arrow_forward
          </span>
        </a>

        <a
          href={mockProject.githubUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-glass-dark p-4 hover:border-primary/50 transition-all"
        >
          <div className="w-10 h-10 rounded-lg bg-gray-500/10 flex items-center justify-center text-gray-400 group-hover:bg-white group-hover:text-black transition-colors">
            <span className="material-symbols-outlined text-[20px]">code</span>
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-white font-medium text-sm">GitHub Repo</h3>
            <p className="text-slate-500 text-xs truncate">{mockProject.githubUrl}</p>
          </div>
          <span className="material-symbols-outlined text-[18px] text-slate-600 group-hover:text-white group-hover:translate-x-0.5 transition-all">
            arrow_forward
          </span>
        </a>
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Infrastructure Checklist */}
        <div className="bg-glass-dark rounded-xl border border-white/[0.08] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.02]">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-slate-400">verified_user</span>
              <h3 className="text-white font-medium">Infrastructure</h3>
            </div>
            <span className="text-xs font-medium px-2 py-0.5 rounded bg-green-500/10 text-green-400 border border-green-500/20">
              All Systems OK
            </span>
          </div>
          <div className="p-4 flex flex-col gap-1">
            {mockProject.infrastructure.map((item, index) => (
              <div
                key={index}
                className={cn(
                  'flex items-center gap-3 p-3 rounded-lg hover:bg-white/[0.02] transition-colors group',
                  item.status === 'warning' && 'mt-2 pt-4 border-t border-dashed border-white/[0.08]'
                )}
              >
                <div
                  className={cn(
                    'w-7 h-7 rounded-full flex items-center justify-center',
                    item.status === 'ok'
                      ? 'bg-green-500/10 text-green-400'
                      : 'bg-amber-500/10 text-amber-400'
                  )}
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {item.status === 'ok' ? 'check' : 'warning'}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-sm text-white">{item.name}</span>
                  <p className="text-xs text-slate-500">{item.detail}</p>
                </div>
                {item.status === 'warning' ? (
                  <button className="text-xs bg-amber-500/10 text-amber-400 hover:bg-amber-500 hover:text-white px-2 py-1 rounded border border-amber-500/20 transition-all">
                    Fix
                  </button>
                ) : (
                  <span className="material-symbols-outlined text-[16px] text-slate-700 group-hover:text-slate-400 transition-colors">
                    {item.icon}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Active Epics */}
        <div className="bg-glass-dark rounded-xl border border-white/[0.08] overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.02]">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-slate-400">rocket</span>
              <h3 className="text-white font-medium">Active Epics</h3>
            </div>
            <Link
              href="/epics"
              className="text-primary hover:text-white text-xs font-medium transition-colors"
            >
              View All
            </Link>
          </div>
          <div className="p-5 flex flex-col gap-5 flex-1">
            {mockProject.epics.map((epic, index) => (
              <div
                key={index}
                className={cn('flex flex-col gap-1.5', epic.progress === 0 && 'opacity-50')}
              >
                <div className="flex justify-between items-end">
                  <div>
                    <span className="text-sm text-white">{epic.name}</span>
                    <p className="text-xs text-slate-500">{epic.detail}</p>
                  </div>
                  <span
                    className={cn(
                      'text-xs font-medium',
                      epic.progress > 0 ? 'text-primary' : 'text-slate-600'
                    )}
                  >
                    {epic.progress}%
                  </span>
                </div>
                <div className="w-full bg-white/5 rounded-full h-1.5">
                  <div
                    className="bg-primary h-1.5 rounded-full transition-all"
                    style={{ width: `${epic.progress}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Footer */}
          <div className="mt-auto border-t border-white/[0.08] bg-white/[0.02] px-5 py-3">
            <div className="flex items-center gap-2">
              <div className="flex -space-x-1.5">
                <div
                  className="w-6 h-6 rounded-full ring-2 ring-[#141414]"
                  style={{ background: 'linear-gradient(135deg, #667eea, #764ba2)' }}
                />
                <div
                  className="w-6 h-6 rounded-full ring-2 ring-[#141414]"
                  style={{ background: 'linear-gradient(135deg, #f093fb, #f5576c)' }}
                />
                <div
                  className="w-6 h-6 rounded-full ring-2 ring-[#141414]"
                  style={{ background: 'linear-gradient(135deg, #84fab0, #8fd3f4)' }}
                />
              </div>
              <span className="text-xs text-slate-500">
                {mockProject.developers} developers active
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
