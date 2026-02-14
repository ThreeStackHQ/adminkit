'use client'

import { founders } from './agent-data'

export function FounderNode() {
  return (
    <div className="flex flex-col items-center">
      <div className="bg-[#141414] border border-white/[0.08] rounded-xl px-6 py-4 flex items-center gap-4 hover:border-white/[0.15] transition-all duration-300">
        <img
          src="/codevier-logo.png"
          alt="CodeVier"
          className="size-10 rounded-lg shadow-[0_0_10px_rgba(60,131,246,0.2)]"
        />
        <div>
          <h3 className="text-base font-bold text-white">CodeVier</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {founders.join(', ')}
          </p>
        </div>
      </div>
      {/* Connector line down */}
      <div className="w-px h-8 bg-white/[0.08]" />
    </div>
  )
}
