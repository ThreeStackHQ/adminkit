'use client'

interface LiveIndicatorProps {
  connected: boolean
}

export function LiveIndicator({ connected }: LiveIndicatorProps) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={`inline-block w-2 h-2 rounded-full ${
          connected
            ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)] animate-pulse-live'
            : 'bg-slate-500'
        }`}
      />
      <span className={`text-xs font-medium ${connected ? 'text-emerald-400' : 'text-slate-500'}`}>
        {connected ? 'Live' : 'Connecting...'}
      </span>
    </div>
  )
}
