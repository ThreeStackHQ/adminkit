'use client'

import { cn } from '@/lib/utils'

interface Container {
  name: string
  image: string
  status: string
  state: string
  ports: string
  created: string
}

const stateColors: Record<string, string> = {
  running: 'bg-emerald-500',
  exited: 'bg-slate-500',
  restarting: 'bg-red-500',
  paused: 'bg-amber-500',
  created: 'bg-blue-500',
  dead: 'bg-red-500',
}

const stateBadgeColors: Record<string, string> = {
  running: 'bg-emerald-500/10 text-emerald-400',
  exited: 'bg-slate-500/10 text-slate-400',
  restarting: 'bg-red-500/10 text-red-400',
  paused: 'bg-amber-500/10 text-amber-400',
  created: 'bg-blue-500/10 text-blue-400',
  dead: 'bg-red-500/10 text-red-400',
}

export function ContainerTable({ containers }: { containers: Container[] }) {
  return (
    <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-white/[0.06] flex items-center gap-2">
        <span className="material-symbols-outlined text-primary text-lg">deployed_code</span>
        <h2 className="text-sm font-semibold text-white">Docker Containers</h2>
        <span className="text-xs text-slate-500 ml-auto">{containers.length} total</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-white/[0.06] text-xs text-slate-500">
              <th className="text-left px-4 py-2 font-medium">Container</th>
              <th className="text-left px-4 py-2 font-medium">Image</th>
              <th className="text-left px-4 py-2 font-medium">State</th>
              <th className="text-left px-4 py-2 font-medium">Status</th>
              <th className="text-left px-4 py-2 font-medium">Ports</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {containers.map((c) => (
              <tr key={c.name} className="hover:bg-white/[0.02] transition-colors">
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <div
                      className={cn(
                        'size-2 rounded-full shrink-0',
                        stateColors[c.state] || 'bg-slate-500'
                      )}
                    />
                    <span className="text-sm text-white font-medium truncate max-w-[200px]">
                      {c.name}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-2.5">
                  <span className="text-xs text-slate-400 truncate max-w-[200px] block">
                    {c.image}
                  </span>
                </td>
                <td className="px-4 py-2.5">
                  <span
                    className={cn(
                      'text-xs px-2 py-0.5 rounded-full font-medium',
                      stateBadgeColors[c.state] || 'bg-slate-500/10 text-slate-400'
                    )}
                  >
                    {c.state}
                  </span>
                </td>
                <td className="px-4 py-2.5">
                  <span className="text-xs text-slate-400">{c.status}</span>
                </td>
                <td className="px-4 py-2.5">
                  <span className="text-xs text-slate-500 truncate max-w-[200px] block">
                    {c.ports || '—'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
