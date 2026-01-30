'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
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

function timeAgo(dateStr: string): string {
  const now = new Date()
  const date = new Date(dateStr)
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000)

  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return date.toLocaleDateString()
}

export function NotificationBell() {
  const [unreadCount, setUnreadCount] = useState(0)
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const router = useRouter()

  // Fetch unread count
  const fetchUnreadCount = useCallback(async () => {
    try {
      const data = await apiFetch<{ count: number }>('/api/notifications/unread-count')
      setUnreadCount(data.count)
    } catch {
      // silently fail
    }
  }, [])

  // Fetch notifications list
  const fetchNotifications = useCallback(async () => {
    setLoading(true)
    try {
      const data = await apiFetch<Notification[]>('/api/notifications')
      setNotifications(data)
    } catch {
      // silently fail
    } finally {
      setLoading(false)
    }
  }, [])

  // Poll unread count every 10 seconds
  useEffect(() => {
    fetchUnreadCount()
    const interval = setInterval(fetchUnreadCount, 10000)
    return () => clearInterval(interval)
  }, [fetchUnreadCount])

  // Load notifications when panel opens
  useEffect(() => {
    if (isOpen) {
      fetchNotifications()
    }
  }, [isOpen, fetchNotifications])

  // Close panel on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        panelRef.current &&
        !panelRef.current.contains(event.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Mark single as read
  const markAsRead = async (notification: Notification) => {
    if (!notification.read) {
      try {
        await apiFetch(`/api/notifications/${notification.id}/read`, { method: 'PATCH' })
        setNotifications((prev) =>
          prev.map((n) => (n.id === notification.id ? { ...n, read: true } : n))
        )
        setUnreadCount((prev) => Math.max(0, prev - 1))
      } catch {
        // silently fail
      }
    }

    if (notification.sourceUrl) {
      setIsOpen(false)
      // Navigate to source — just close the panel if URL is empty/invalid
      const url = notification.sourceUrl.startsWith('/') ? notification.sourceUrl : `/${notification.sourceUrl}`
      router.push(url)
    } else {
      // No source URL — just close panel after marking as read
      setIsOpen(false)
    }
  }

  // Mark all as read
  const markAllAsRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' })
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
      setUnreadCount(0)
    } catch {
      // silently fail
    }
  }

  return (
    <div className="relative">
      {/* Bell button */}
      <button
        ref={buttonRef}
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-lg hover:bg-white/5 transition-colors group"
        title="Notifications"
      >
        <span className="material-symbols-outlined text-slate-400 group-hover:text-white transition-colors text-[22px]">
          notifications
        </span>
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[10px] font-bold min-w-[18px] h-[18px] flex items-center justify-center rounded-full px-1 shadow-lg shadow-red-500/30">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown panel */}
      {isOpen && (
        <div
          ref={panelRef}
          className="absolute right-0 top-full mt-2 w-[380px] max-h-[480px] flex flex-col bg-[#1a1a1a]/95 backdrop-blur-xl border border-white/[0.08] rounded-xl shadow-2xl shadow-black/50 z-50 overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08]">
            <h3 className="text-sm font-semibold text-white">Meldingen</h3>
            <div className="flex items-center gap-3">
              {unreadCount > 0 && (
                <button
                  onClick={markAllAsRead}
                  className="text-xs text-primary hover:text-primary/80 transition-colors font-medium"
                >
                  Alles gelezen
                </button>
              )}
              <button
                onClick={() => { setIsOpen(false); router.push('/notifications') }}
                className="text-xs text-slate-400 hover:text-white transition-colors"
              >
                Bekijk alles
              </button>
            </div>
          </div>

          {/* Notification list */}
          <div className="flex-1 overflow-y-auto">
            {loading && notifications.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-sm">Loading...</div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center">
                <span className="material-symbols-outlined text-slate-600 text-4xl mb-2 block">
                  notifications_off
                </span>
                <p className="text-slate-500 text-sm">No notifications yet</p>
              </div>
            ) : (
              notifications.map((notification) => (
                <button
                  key={notification.id}
                  onClick={() => markAsRead(notification)}
                  className={cn(
                    'w-full text-left px-4 py-3 flex gap-3 hover:bg-white/[0.04] transition-colors border-b border-white/[0.04] last:border-b-0',
                    !notification.read && 'bg-white/[0.02]'
                  )}
                >
                  {/* Type icon */}
                  <span
                    className={cn(
                      'material-symbols-outlined text-[20px] mt-0.5 shrink-0',
                      typeColors[notification.type] || typeColors.info
                    )}
                  >
                    {typeIcons[notification.type] || typeIcons.info}
                  </span>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={cn(
                          'text-sm font-medium truncate',
                          notification.read ? 'text-slate-400' : 'text-white'
                        )}
                      >
                        {notification.title}
                      </p>
                      {!notification.read && (
                        <span className="size-2 rounded-full bg-primary shrink-0 mt-1.5" />
                      )}
                    </div>
                    <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">
                      {notification.message}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      {notification.source && (
                        <span className="text-[10px] text-slate-600 uppercase font-medium tracking-wider">
                          {notification.source}
                        </span>
                      )}
                      <span className="text-[10px] text-slate-600">
                        {timeAgo(notification.createdAt)}
                      </span>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
