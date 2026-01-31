'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface Notification {
  id: string
  userId: string
  title: string
  message: string
  type: 'info' | 'warning' | 'success' | 'error'
  source: string | null
  sourceUrl: string | null
  read: boolean
  createdAt: string
}

const typeIcons: Record<string, string> = {
  info: 'info',
  warning: 'warning',
  success: 'check_circle',
  error: 'error',
}

const typeColors: Record<string, string> = {
  info: 'text-blue-400',
  warning: 'text-amber-400',
  success: 'text-emerald-400',
  error: 'text-red-400',
}

const typeBg: Record<string, string> = {
  info: 'bg-blue-500/10 border-blue-500/20',
  warning: 'bg-amber-500/10 border-amber-500/20',
  success: 'bg-emerald-500/10 border-emerald-500/20',
  error: 'bg-red-500/10 border-red-500/20',
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMin = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMin / 60)
  const diffDays = Math.floor(diffHours / 24)

  if (diffMin < 1) return 'Zojuist'
  if (diffMin < 60) return `${diffMin} min geleden`
  if (diffHours < 24) return `${diffHours} uur geleden`
  if (diffDays < 7) return `${diffDays} ${diffDays === 1 ? 'dag' : 'dagen'} geleden`

  return date.toLocaleDateString('nl-NL', {
    day: 'numeric',
    month: 'long',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const router = useRouter()

  const fetchNotifications = useCallback(async () => {
    try {
      const data = await apiFetch<Notification[]>('/api/notifications')
      setNotifications(data)
    } catch {
      // silently fail
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchNotifications()
    const interval = setInterval(fetchNotifications, 10000)
    return () => clearInterval(interval)
  }, [fetchNotifications])

  const markAsRead = async (notification: Notification) => {
    if (!notification.read) {
      try {
        await apiFetch(`/api/notifications/${notification.id}/read`, { method: 'PATCH' })
        setNotifications((prev) =>
          prev.map((n) => (n.id === notification.id ? { ...n, read: true } : n))
        )
      } catch {}
    }
    if (notification.sourceUrl) {
      router.push(notification.sourceUrl)
    }
  }

  const markAllAsRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' })
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
    } catch {}
  }

  const filtered = filter === 'unread'
    ? notifications.filter((n) => !n.read)
    : notifications

  const unreadCount = notifications.filter((n) => !n.read).length

  return (
    <div className="max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 sm:mb-8">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2 sm:gap-3">
            <span className="material-symbols-outlined text-primary text-2xl sm:text-3xl">notifications</span>
            Meldingen
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            {unreadCount > 0
              ? `${unreadCount} ongelezen ${unreadCount === 1 ? 'melding' : 'meldingen'}`
              : 'Alles gelezen'}
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {/* Filter tabs */}
          <div className="flex bg-white/[0.04] rounded-lg p-0.5 border border-white/[0.06]">
            <button
              onClick={() => setFilter('all')}
              className={cn(
                'px-3 py-1.5 text-xs font-medium rounded-md transition-colors',
                filter === 'all'
                  ? 'bg-white/[0.08] text-white'
                  : 'text-slate-400 hover:text-white'
              )}
            >
              Alles
            </button>
            <button
              onClick={() => setFilter('unread')}
              className={cn(
                'px-3 py-1.5 text-xs font-medium rounded-md transition-colors',
                filter === 'unread'
                  ? 'bg-white/[0.08] text-white'
                  : 'text-slate-400 hover:text-white'
              )}
            >
              Ongelezen{unreadCount > 0 && ` (${unreadCount})`}
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              className="px-3 py-1.5 text-xs font-medium text-primary hover:text-primary/80 bg-primary/10 hover:bg-primary/15 rounded-lg transition-colors border border-primary/20"
            >
              Alles gelezen
            </button>
          )}
        </div>
      </div>

      {/* Notification list */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20">
          <span className="material-symbols-outlined text-slate-600 text-5xl mb-4 block">
            {filter === 'unread' ? 'done_all' : 'notifications_off'}
          </span>
          <p className="text-slate-400 text-lg">
            {filter === 'unread' ? 'Geen ongelezen meldingen' : 'Nog geen meldingen'}
          </p>
          <p className="text-slate-500 text-sm mt-1">
            {filter === 'unread'
              ? 'Je bent helemaal bij!'
              : 'Meldingen van Quint en het systeem verschijnen hier'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((notification) => (
            <button
              key={notification.id}
              onClick={() => markAsRead(notification)}
              className={cn(
                'w-full text-left p-3 sm:p-5 rounded-xl border transition-all duration-200 group',
                notification.read
                  ? 'bg-white/[0.02] border-white/[0.06] hover:bg-white/[0.04]'
                  : `${typeBg[notification.type] || typeBg.info} hover:brightness-110`
              )}
            >
              <div className="flex gap-4">
                {/* Icon */}
                <div
                  className={cn(
                    'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
                    notification.read ? 'bg-white/[0.04]' : 'bg-white/[0.08]'
                  )}
                >
                  <span
                    className={cn(
                      'material-symbols-outlined text-[22px]',
                      notification.read ? 'text-slate-500' : typeColors[notification.type] || typeColors.info
                    )}
                  >
                    {typeIcons[notification.type] || typeIcons.info}
                  </span>
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <h3
                      className={cn(
                        'text-sm font-semibold',
                        notification.read ? 'text-slate-400' : 'text-white'
                      )}
                    >
                      {notification.title}
                    </h3>
                    <div className="flex items-center gap-2 shrink-0">
                      {!notification.read && (
                        <span className="size-2 rounded-full bg-primary shadow-lg shadow-primary/30" />
                      )}
                      <span className="text-xs text-slate-500">
                        {formatDate(notification.createdAt)}
                      </span>
                    </div>
                  </div>

                  <p
                    className={cn(
                      'text-sm mt-1.5 leading-relaxed',
                      notification.read ? 'text-slate-500' : 'text-slate-300'
                    )}
                  >
                    {notification.message}
                  </p>

                  <div className="flex items-center gap-3 mt-3">
                    {notification.source && (
                      <span
                        className={cn(
                          'text-[10px] uppercase font-semibold tracking-wider px-2 py-0.5 rounded',
                          notification.read
                            ? 'text-slate-600 bg-white/[0.03]'
                            : 'text-slate-400 bg-white/[0.06]'
                        )}
                      >
                        {notification.source}
                      </span>
                    )}
                    {notification.sourceUrl && (
                      <span className="text-xs text-slate-500 group-hover:text-primary transition-colors flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                        Bekijken
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
