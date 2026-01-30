'use client'

import { usePathname } from 'next/navigation'
import { Sidebar } from '@/components/layout/Sidebar'
import { AmbientBackground } from '@/components/layout/AmbientBackground'
import { MoltBotChat } from '@/components/moltbot/MoltBotChat'
import { QuintContextProvider } from '@/lib/quint-context'
import { NotificationBell } from '@/components/layout/NotificationBell'

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const publicPaths = ['/login', '/forgot-password', '/reset-password']
  const isPublic = publicPaths.includes(pathname)

  if (isPublic) {
    return <div className="w-full h-full">{children}</div>
  }

  return (
    <QuintContextProvider>
      <AmbientBackground />
      <Sidebar />
      <main className="flex-1 flex flex-col h-full relative overflow-hidden z-10 min-w-0">
        {/* Top bar with notifications */}
        <div className="h-14 shrink-0 flex items-center justify-end px-6 border-b border-white/[0.06] bg-[#111]/40 backdrop-blur-sm z-20">
          <NotificationBell />
        </div>
        <div className="flex-1 overflow-y-auto p-8 scroll-smooth">
          {children}
        </div>
      </main>
      <MoltBotChat />
    </QuintContextProvider>
  )
}
