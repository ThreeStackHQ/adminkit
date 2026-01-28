import { cn } from '@/lib/utils'

interface StatCardProps {
  title: string
  value: string
  change: string
  changeType: 'positive' | 'negative' | 'warning' | 'neutral'
  icon: string
  chartColor: string
  chartPath: string
}

export function StatCard({
  title,
  value,
  change,
  changeType,
  icon,
  chartColor,
  chartPath,
}: StatCardProps) {
  const changeColors = {
    positive: 'text-emerald-400',
    negative: 'text-red-400',
    warning: 'text-amber-500',
    neutral: 'text-slate-500',
  }

  const gradientId = `grad-${title.replace(/\s+/g, '-').toLowerCase()}`

  return (
    <div className="relative overflow-hidden flex flex-col justify-between p-5 rounded-xl bg-glass-dark backdrop-blur-md border border-white/[0.08] shadow-lg group hover:bg-[#252525]/80 transition-all duration-300">
      {/* Background Icon */}
      <div className="absolute top-0 right-0 p-4 opacity-50">
        <span className="material-symbols-outlined text-slate-500" style={{ fontSize: 24 }}>
          {icon}
        </span>
      </div>

      {/* Content */}
      <div>
        <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider mb-1">
          {title}
        </p>
        <div className="flex items-end gap-2">
          <span className="text-3xl font-bold text-white tracking-tight">{value}</span>
          <span className={cn('text-xs font-medium mb-1.5', changeColors[changeType])}>
            {change}
          </span>
        </div>
      </div>

      {/* Sparkline Chart */}
      <div className="mt-4 h-10 w-full">
        <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 100 40">
          <defs>
            <linearGradient id={gradientId} x1="0%" x2="0%" y1="0%" y2="100%">
              <stop offset="0%" style={{ stopColor: chartColor, stopOpacity: 1 }} />
              <stop offset="100%" style={{ stopColor: chartColor, stopOpacity: 0 }} />
            </linearGradient>
          </defs>
          {/* Line */}
          <path
            d={chartPath}
            fill="none"
            stroke={chartColor}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`drop-shadow-[0_0_8px_${chartColor}60]`}
          />
          {/* Fill */}
          <path
            d={`${chartPath} V 40 H 0 Z`}
            fill={`url(#${gradientId})`}
            opacity="0.2"
          />
        </svg>
      </div>
    </div>
  )
}
