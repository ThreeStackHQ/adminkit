'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { useState, useEffect, useCallback } from 'react'
import { apiFetch } from '@/lib/api'
import { useCurrentUser } from '@/lib/useCurrentUser'
import { QuintStatusWidget } from '@/components/quint/QuintStatusWidget'

interface NavItem {
  name: string
  href: string
  icon: string
  badge?: number
}

interface NavGroup {
  label: string
  icon: string
  items: NavItem[]
}

const topLevelNav: NavItem[] = [
  { name: 'Dashboard', href: '/', icon: 'dashboard' },
  { name: 'Meldingen', href: '/notifications', icon: 'notifications' },
]

const navGroups: NavGroup[] = [
  {
    label: 'Project Management',
    icon: 'folder_open',
    items: [
      { name: 'Projects', href: '/projects', icon: 'folder_open' },
      { name: 'Epics', href: '/epics', icon: 'rocket_launch' },
      { name: 'Tasks', href: '/tasks', icon: 'task_alt' },
      { name: 'Ideas', href: '/ideas', icon: 'lightbulb' },
    ],
  },
  {
    label: 'AI & Agents',
    icon: 'smart_toy',
    items: [
      { name: 'Quint', href: '/quint', icon: 'smart_toy' },
      { name: 'Agents', href: '/agents', icon: 'account_tree' },
      { name: 'Playground', href: '/playground', icon: 'groups' },
    ],
  },
  {
    label: 'Code & Releases',
    icon: 'code',
    items: [
      { name: 'Branches', href: '/branches', icon: 'fork_right' },
      { name: 'Reviews', href: '/reviews', icon: 'rate_review' },
      { name: 'Releases', href: '/releases', icon: 'sell' },
    ],
  },
  {
    label: 'Infrastructure',
    icon: 'dns',
    items: [
      { name: 'Monitoring', href: '/monitoring', icon: 'monitoring' },
      { name: 'Deployments', href: '/deployments', icon: 'deployed_code' },
      { name: 'Webhooks', href: '/webhooks', icon: 'webhook' },
    ],
  },
  {
    label: 'Team',
    icon: 'group',
    items: [
      { name: 'Virtual Office', href: '/office', icon: 'apartment' },
      { name: 'Reports', href: '/reports', icon: 'bug_report' },
      { name: 'Meetings', href: '/meetings', icon: 'mic' },
    ],
  },
  {
    label: 'Settings',
    icon: 'settings',
    items: [
      { name: 'Profile', href: '/profile', icon: 'person' },
      { name: 'Settings', href: '/settings', icon: 'settings' },
      { name: 'Audit Logs', href: '/audit-logs', icon: 'history' },
    ],
  },
]

const SIDEBAR_GROUPS_KEY = 'sidebar-groups'

function isItemActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/'
  if (href === '/settings') return pathname === '/settings'
  return pathname === href || pathname.startsWith(`${href}/`)
}

function isGroupActive(pathname: string, group: NavGroup): boolean {
  return group.items.some((item) => isItemActive(pathname, item.href))
}

interface SidebarProps {
  open?: boolean
  onClose?: () => void
}

export function Sidebar({ open = false, onClose }: SidebarProps) {
  const pathname = usePathname()
  const { user, loading: userLoading } = useCurrentUser()
  const [pendingReportsCount, setPendingReportsCount] = useState(0)
  const [unreadNotifCount, setUnreadNotifCount] = useState(0)
  const [pendingReviewsCount, setPendingReviewsCount] = useState(0)
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})

  // Load collapsed state from localStorage
  useEffect(() => {
    const stored = localStorage.getItem(SIDEBAR_GROUPS_KEY)
    if (stored) {
      try {
        setCollapsedGroups(JSON.parse(stored))
      } catch {
        // ignore malformed data
      }
    }
  }, [])

  // Fetch pending reports count + unread notifications + pending reviews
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
      try {
        const reviews = await apiFetch<{ count: number }>('/api/reviews/pending-count')
        setPendingReviewsCount(reviews.count)
      } catch {}
    }

    fetchCounts()
    const interval = setInterval(fetchCounts, 10000)
    return () => clearInterval(interval)
  }, [])

  // Close sidebar on route change (mobile)
  useEffect(() => {
    if (open && onClose) {
      onClose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  const toggleGroup = useCallback((label: string) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [label]: !prev[label] }
      localStorage.setItem(SIDEBAR_GROUPS_KEY, JSON.stringify(next))
      return next
    })
  }, [])

  const isGroupCollapsed = useCallback(
    (group: NavGroup): boolean => {
      if (isGroupActive(pathname, group)) return false
      return !!collapsedGroups[group.label]
    },
    [pathname, collapsedGroups]
  )

  function getBadge(href: string): number | undefined {
    if (href === '/notifications' && unreadNotifCount > 0) return unreadNotifCount
    if (href === '/reports' && pendingReportsCount > 0) return pendingReportsCount
    if (href === '/reviews' && pendingReviewsCount > 0) return pendingReviewsCount
    return undefined
  }

  return (
    <>
      {/* Backdrop overlay — mobile only */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          // Base styles
          'w-56 h-full bg-[#1a1a1a]/80 backdrop-blur-xl border-r border-white/[0.08] flex flex-col shrink-0',
          // Desktop: static in flex flow, always visible
          'lg:relative lg:translate-x-0 lg:z-30',
          // Mobile: fixed drawer with slide animation
          'max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:z-50 max-lg:transition-transform max-lg:duration-300 max-lg:ease-in-out',
          open ? 'max-lg:translate-x-0' : 'max-lg:-translate-x-full'
        )}
      >
        {/* Logo + mobile close button */}
        <div className="h-16 flex items-center px-6 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 flex-1">
            <img src="/codevier-logo.png" alt="CodeVier" className="size-9 rounded-lg shadow-[0_0_10px_rgba(60,131,246,0.2)]" />
            <div className="flex flex-col">
              <h1 className="text-white text-base font-bold leading-none tracking-tight">
                CodeVier
              </h1>
              <p className="text-slate-400 text-xs font-medium mt-1">Ops Hub</p>
            </div>
          </div>
          {/* Close button — mobile only */}
          <button
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
            aria-label="Close sidebar"
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-4 px-3 flex flex-col gap-0.5">
        {/* Top-level items */}
        {topLevelNav.map((item) => {
          const active = isItemActive(pathname, item.href)
          const badge = getBadge(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all group relative',
                active
                  ? 'bg-primary/20 border border-primary/20 text-white shadow-glow-blue backdrop-blur-sm'
                  : 'hover:bg-white/5 text-slate-400 hover:text-white border border-transparent'
              )}
            >
              <span
                className={cn(
                  'material-symbols-outlined transition-colors',
                  active ? 'fill text-primary' : 'group-hover:text-primary'
                )}
              >
                {item.icon}
              </span>
              <span className="text-sm font-medium flex-1">{item.name}</span>
              {badge != null && (
                <span className="bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full font-medium min-w-[18px] text-center">
                  {badge > 99 ? '99+' : badge}
                </span>
              )}
            </Link>
          )
        })}

        {/* Grouped sections */}
        <div className="mt-3 flex flex-col gap-0.5">
          {navGroups.map((group) => {
            const collapsed = isGroupCollapsed(group)
            const groupActive = isGroupActive(pathname, group)

            return (
              <div key={group.label}>
                {/* Group header */}
                <button
                  onClick={() => toggleGroup(group.label)}
                  className={cn(
                    'flex w-full items-center gap-2 px-3 py-2 rounded-lg transition-colors',
                    groupActive
                      ? 'text-primary'
                      : 'text-slate-500 hover:text-slate-300'
                  )}
                >
                  <span className="material-symbols-outlined text-base">{group.icon}</span>
                  <span className="text-xs font-semibold uppercase tracking-wider flex-1 text-left">
                    {group.label}
                  </span>
                  <span
                    className={cn(
                      'material-symbols-outlined text-sm transition-transform duration-200',
                      collapsed && '-rotate-90'
                    )}
                  >
                    expand_more
                  </span>
                </button>

                {/* Group items */}
                {!collapsed && (
                  <div className="flex flex-col gap-0.5">
                    {group.items.map((item) => {
                      const active = isItemActive(pathname, item.href)
                      const badge = getBadge(item.href)
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={cn(
                            'flex items-center gap-3 pl-8 pr-3 py-2 rounded-lg transition-all group',
                            active
                              ? 'bg-primary/20 border border-primary/20 text-white shadow-glow-blue backdrop-blur-sm'
                              : 'hover:bg-white/5 text-slate-400 hover:text-white border border-transparent'
                          )}
                        >
                          <span
                            className={cn(
                              'material-symbols-outlined text-xl transition-colors',
                              active ? 'fill text-primary' : 'group-hover:text-primary'
                            )}
                          >
                            {item.icon}
                          </span>
                          <span className="text-sm font-medium flex-1">{item.name}</span>
                          {badge != null && (
                            <span className="bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full font-medium min-w-[18px] text-center">
                              {badge > 99 ? '99+' : badge}
                            </span>
                          )}
                        </Link>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </nav>

      {/* Quint Status */}
      <div className="px-3 py-2 border-t border-white/[0.08]">
        <QuintStatusWidget compact />
      </div>

      {/* User Profile */}
      <div className="p-4 border-t border-white/[0.08] bg-black/20">
        <div className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-white/5 cursor-pointer transition-colors">
          {userLoading ? (
            <div className="size-9 rounded-full bg-white/10 animate-pulse ring-2 ring-white/10" />
          ) : (
            <div
              className="size-9 rounded-full bg-cover bg-center ring-2 ring-white/10"
              style={{
                backgroundImage: `url("https://ui-avatars.com/api/?name=${encodeURIComponent(user?.name ?? 'User')}&background=3c83f6&color=fff")`,
              }}
            />
          )}
          <div className="flex flex-col min-w-0">
            {userLoading ? (
              <>
                <div className="h-4 w-20 bg-white/10 rounded animate-pulse" />
                <div className="h-3 w-12 bg-white/10 rounded animate-pulse mt-1" />
              </>
            ) : (
              <>
                <p className="text-sm font-medium text-white truncate">{user?.name ?? 'User'}</p>
                <p className="text-xs text-slate-400 truncate capitalize">{user?.role ?? 'member'}</p>
              </>
            )}
          </div>
        </div>
      </div>
    </aside>
    </>
  )
}
