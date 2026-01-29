'use client'

import { usePathname } from 'next/navigation'
import { Sidebar } from '@/components/layout/Sidebar'
import { AmbientBackground } from '@/components/layout/AmbientBackground'
import { MoltBotChat } from '@/components/moltbot/MoltBotChat'

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const publicPaths = ['/login', '/forgot-password', '/reset-password']
  const isPublic = publicPaths.includes(pathname)

  if (isPublic) {
    return <div className="w-full h-full">{children}</div>
  }

  return (
    <>
      <AmbientBackground />
      <Sidebar />
      <main className="flex-1 flex flex-col h-full relative overflow-hidden z-10">
        <div className="flex-1 overflow-y-auto p-8 scroll-smooth">
          {children}
        </div>
      </main>
      <MoltBotChat />
    </>
  )
}
