'use client'

import { useEffect } from 'react'
import { cn } from '@/lib/utils'
import { useQuintContext } from '@/lib/quint-context'
import type { AgentProfile } from './agent-data'
import { quint } from './agent-data'
import type { AgentStatusType } from './AgentTreeNode'

interface AgentDetailPanelProps {
  agent: AgentProfile | typeof quint
  status: AgentStatusType
  onClose: () => void
}

const statusConfig: Record<AgentStatusType, { color: string; bg: string; label: string }> = {
  online: { color: 'text-green-400', bg: 'bg-green-500/10 border-green-500/20', label: 'Online' },
  busy: { color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/20', label: 'Busy' },
  offline: { color: 'text-slate-400', bg: 'bg-white/5 border-white/[0.08]', label: 'Offline' },
}

export function AgentDetailPanel({ agent, status, onClose }: AgentDetailPanelProps) {
  const { isOpen: quintOpen } = useQuintContext()
  const { color, bg, label } = statusConfig[status]
  const isQuint = agent.id === 'quint'
  const profile = agent as AgentProfile

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/40 z-40" onClick={onClose} />

      {/* Panel — offset right when Quint sidebar is open */}
      <div className={cn(
        "fixed top-0 h-full w-full sm:w-[480px] sm:max-w-full bg-[#1a1a1a] border-l border-white/[0.08] z-50 flex flex-col shadow-2xl overflow-y-auto animate-slide-in-right transition-[right] duration-300",
        quintOpen ? 'right-80' : 'right-0'
      )}>
        {/* Header */}
        <div className="sticky top-0 z-10 bg-[#1a1a1a]/95 backdrop-blur-md border-b border-white/[0.08] px-6 py-5">
          <div className="flex items-start gap-4">
            <span className="text-4xl">{agent.emoji}</span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <h2 className="text-xl font-bold text-white">{agent.name}</h2>
                <span className={cn(
                  'px-2 py-0.5 rounded text-xs font-medium border',
                  agent.model === 'opus'
                    ? 'bg-primary/10 text-primary border-primary/20'
                    : 'bg-purple-500/10 text-purple-400 border-purple-500/20',
                )}>
                  {agent.model === 'opus' ? 'Opus 4.6' : 'Sonnet 4.5'}
                </span>
              </div>
              <p className="text-sm text-slate-400">{agent.role}</p>
              <div className={cn('inline-flex items-center gap-1.5 mt-2 px-2 py-1 rounded-full text-xs font-medium border', bg)}>
                <span className={cn('size-1.5 rounded-full', status === 'online' ? 'bg-green-500' : status === 'busy' ? 'bg-amber-500' : 'bg-slate-500')} />
                <span className={color}>{label}</span>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
            >
              <span className="material-symbols-outlined text-xl">close</span>
            </button>
          </div>
        </div>

        <div className="px-6 py-5 flex flex-col gap-5">
          {/* Bio */}
          <section>
            <SectionHeader icon="person" title="Bio" />
            <div className="bg-[#141414] border border-white/[0.08] rounded-xl p-4">
              <p className="text-sm text-slate-300 leading-relaxed">{agent.bio}</p>
            </div>
          </section>

          {/* Skills */}
          <section>
            <SectionHeader icon="build" title="Skills" />
            <div className="flex flex-wrap gap-2">
              {agent.skills.map((skill) => (
                <span
                  key={skill}
                  className="px-2.5 py-1 bg-primary/10 text-primary text-xs font-medium rounded-full border border-primary/20"
                >
                  {skill}
                </span>
              ))}
            </div>
          </section>

          {/* Infrastructure */}
          <section>
            <SectionHeader icon="dns" title="Infrastructure" />
            <div className="bg-[#141414] border border-white/[0.08] rounded-xl p-4 space-y-3">
              <InfoRow label="Gateway" value={agent.gateway.name} mono />
              <InfoRow label="Port" value={String(agent.gateway.port)} mono />
              {!isQuint && profile.branch && (
                <InfoRow label="Branch" value={profile.branch} />
              )}
              {agent.links.workspace && (
                <InfoRow label="Workspace" value={agent.links.workspace} mono />
              )}
            </div>
          </section>

          {/* Born */}
          <section>
            <SectionHeader icon="calendar_today" title="Born" />
            <div className="bg-[#141414] border border-white/[0.08] rounded-xl p-4">
              <p className="text-sm text-slate-300 font-mono">
                {new Date(agent.bornAt).toLocaleDateString('nl-NL', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </p>
            </div>
          </section>

          {/* Personality */}
          <section>
            <SectionHeader icon="psychology" title="Personality" />
            <div className="bg-[#141414] border border-white/[0.08] rounded-xl p-4">
              <ul className="space-y-2">
                {agent.personality.map((fact, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-slate-400">
                    <span className="text-slate-600 mt-0.5 shrink-0">&#x2022;</span>
                    {fact}
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Links */}
          {agent.links.telegram && (
            <section>
              <SectionHeader icon="link" title="Links" />
              <a
                href={`https://t.me/${agent.links.telegram}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#141414] border border-white/[0.08] rounded-xl text-sm text-slate-300 hover:text-white hover:border-white/[0.15] transition-all"
              >
                <span className="material-symbols-outlined text-[16px] text-blue-400">send</span>
                Telegram DM
              </a>
            </section>
          )}
        </div>
      </div>

      {/* Slide-in animation */}
      <style jsx global>{`
        @keyframes slide-in-right {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
        .animate-slide-in-right {
          animation: slide-in-right 0.25s ease-out;
        }
      `}</style>
    </>
  )
}

function SectionHeader({ icon, title }: { icon: string; title: string }) {
  return (
    <div className="flex items-center gap-2 mb-2">
      <span className="material-symbols-outlined text-[16px] text-slate-500">{icon}</span>
      <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{title}</h3>
    </div>
  )
}

function InfoRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-slate-500">{label}</span>
      <span className={cn('text-xs text-slate-300', mono && 'font-mono')}>{value}</span>
    </div>
  )
}
