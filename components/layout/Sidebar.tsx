'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { useState, useEffect } from 'react'
import { apiFetch } from '@/lib/api'
import { QuintStatusWidget } from '@/components/quint/QuintStatusWidget'

interface NavItem {
  name: string
  href: string
  icon: string
}

const platformNav: NavItem[] = [
  { name: 'Dashboard', href: '/', icon: 'dashboard' },
  { name: 'Projects', href: '/projects', icon: 'folder_open' },
  { name: 'Epics', href: '/epics', icon: 'rocket_launch' },
  { name: 'Tasks', href: '/tasks', icon: 'task_alt' },
  { name: 'Reports', href: '/reports', icon: 'bug_report' },
  { name: 'Reviews', href: '/reviews', icon: 'rate_review' },
  { name: 'Branches', href: '/branches', icon: 'fork_right' },
  { name: 'Releases', href: '/releases', icon: 'sell' },
  { name: 'Meetings', href: '/meetings', icon: 'mic' },
  { name: 'Meldingen', href: '/notifications', icon: 'notifications' },
]

const settingsNav: NavItem[] = [
  { name: 'Credentials', href: '/settings/credentials', icon: 'shield_lock' },
  { name: 'API Keys', href: '/settings/api-keys', icon: 'vpn_key' },
  { name: 'Settings', href: '/settings', icon: 'settings' },
]

export function Sidebar() {
  const pathname = usePathname()
  const [pendingReportsCount, setPendingReportsCount] = useState(0)
  const [unreadNotifCount, setUnreadNotifCount] = useState(0)

  // Fetch pending reports count + unread notifications
  useEffect(() => {
    const fetchCounts = async () => {
      try {
        const stats = await apiFetch<{ pendingCount: number }>('/api/reports/stats')
        setPendingReportsCount(stats.pendingCount)
      } catch {}
      try {
        const notif = await apiFetch<{ count: number }>('/api/notifications/unread-count')
        setUnreadNotifCount(notif.count)
      } catch {}
    }

    fetchCounts()
    const interval = setInterval(fetchCounts, 10000)
    return () => clearInterval(interval)
  }, [])

  return (
    <aside className="w-56 h-full bg-[#1a1a1a]/80 backdrop-blur-xl border-r border-white/[0.08] flex flex-col shrink-0 z-30 transition-all duration-300">
      {/* Logo */}
      <div className="h-16 flex items-center px-6 border-b border-white/[0.08]">
        <div className="flex items-center gap-3">
          <img src="/codevier-logo.png" alt="CodeVier" className="size-9 rounded-lg shadow-[0_0_10px_rgba(60,131,246,0.2)]" />
          <div className="flex flex-col">
            <h1 className="text-white text-base font-bold leading-none tracking-tight">
              CodeVier
            </h1>
            <p className="text-slate-400 text-xs font-medium mt-1">Ops Hub</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-6 px-3 flex flex-col gap-1">
        <div className="px-3 mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Platform
        </div>
        {platformNav.map((item) => {
          const isActive = pathname === item.href
          const showBadge = (item.name === 'Reports' && pendingReportsCount > 0) ||
            (item.name === 'Meldingen' && unreadNotifCount > 0)
          const badgeCount = item.name === 'Reports' ? pendingReportsCount : unreadNotifCount
          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all group relative',
                isActive
                  ? 'bg-primary/20 border border-primary/20 text-white shadow-glow-blue backdrop-blur-sm'
                  : 'hover:bg-white/5 text-slate-400 hover:text-white border border-transparent'
              )}
            >
              <span
                className={cn(
                  'material-symbols-outlined transition-colors',
                  isActive ? 'fill text-primary' : 'group-hover:text-primary'
                )}
              >
                {item.icon}
              </span>
              <span className="text-sm font-medium flex-1">{item.name}</span>
              {showBadge && (
                <span className="bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full font-medium min-w-[18px] text-center">
                  {badgeCount > 99 ? '99+' : badgeCount}
                </span>
              )}
            </Link>
          )
        })}

        <div className="px-3 mt-6 mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Settings
        </div>
        {settingsNav.map((item) => {
          const isActive = item.href === '/settings'
            ? pathname === '/settings'
            : pathname.startsWith(item.href)
          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all group',
                isActive
                  ? 'bg-primary/20 border border-primary/20 text-white shadow-glow-blue backdrop-blur-sm'
                  : 'hover:bg-white/5 text-slate-400 hover:text-white border border-transparent'
              )}
            >
              <span
                className={cn(
                  'material-symbols-outlined transition-colors',
                  isActive ? 'fill text-primary' : 'group-hover:text-primary'
                )}
              >
                {item.icon}
              </span>
              <span className="text-sm font-medium">{item.name}</span>
            </Link>
          )
        })}
      </nav>

      {/* Quint Status */}
      <div className="px-3 py-2 border-t border-white/[0.08]">
        <QuintStatusWidget compact />
      </div>

      {/* User Profile */}
      <div className="p-4 border-t border-white/[0.08] bg-black/20">
        <div className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-white/5 cursor-pointer transition-colors">
          <div
            className="size-9 rounded-full bg-cover bg-center ring-2 ring-white/10"
            style={{
              backgroundImage: `url("https://ui-avatars.com/api/?name=Ruud&background=3c83f6&color=fff")`,
            }}
          />
          <div className="flex flex-col min-w-0">
            <p className="text-sm font-medium text-white truncate">Ruud</p>
            <p className="text-xs text-slate-400 truncate">Admin</p>
          </div>
        </div>
      </div>
    </aside>
  )
}
