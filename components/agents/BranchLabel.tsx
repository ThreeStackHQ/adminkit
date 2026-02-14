'use client'

interface BranchLabelProps {
  name: string
  icon: string
  description: string
}

export function BranchLabel({ name, icon, description }: BranchLabelProps) {
  return (
    <div className="flex flex-col items-center gap-1 mb-3">
      <div className="flex items-center gap-2 px-3 py-1.5 bg-white/[0.03] border border-white/[0.06] rounded-lg">
        <span className="text-sm">{icon}</span>
        <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">{name}</span>
      </div>
      <span className="text-[10px] text-slate-500">{description}</span>
    </div>
  )
}
