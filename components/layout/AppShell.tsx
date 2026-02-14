'use client'

import { useState, useCallback } from 'react'
import { usePathname } from 'next/navigation'
import { Sidebar } from '@/components/layout/Sidebar'
import { AmbientBackground } from '@/components/layout/AmbientBackground'
import { MoltBotChat } from '@/components/moltbot/MoltBotChat'
import { QuintContextProvider } from '@/lib/quint-context'
import { NotificationBell } from '@/components/layout/NotificationBell'
import { CommandPalette } from '@/components/search/CommandPalette'

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const publicPaths = ['/login', '/forgot-password', '/reset-password']
  const isPublic = publicPaths.includes(pathname)

  const handleCloseSidebar = useCallback(() => setSidebarOpen(false), [])
  const handleOpenSidebar = useCallback(() => setSidebarOpen(true), [])

  if (isPublic) {
    return <div className="w-full h-full">{children}</div>
  }

  return (
    <QuintContextProvider>
      <AmbientBackground />
      <Sidebar open={sidebarOpen} onClose={handleCloseSidebar} />
      <main className="flex-1 flex flex-col h-full relative overflow-hidden z-10 min-w-0">
        {/* Top bar with notifications */}
        <div className="h-14 shrink-0 flex items-center px-4 sm:px-6 border-b border-white/[0.06] bg-[#111]/40 backdrop-blur-sm z-20">
          {/* Hamburger — mobile only */}
          <button
            onClick={handleOpenSidebar}
            className="lg:hidden p-2 -ml-1 mr-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
            aria-label="Open sidebar"
          >
            <span className="material-symbols-outlined text-xl">menu</span>
          </button>
          <div className="flex-1" />
          <NotificationBell />
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 scroll-smooth">
          {children}
        </div>
      </main>
      <MoltBotChat />
      <CommandPalette />
    </QuintContextProvider>
  )
}
