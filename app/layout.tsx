import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { Sidebar } from '@/components/layout/Sidebar'
import { AmbientBackground } from '@/components/layout/AmbientBackground'
import { MoltBotChat } from '@/components/moltbot/MoltBotChat'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'CodeVier Operations Hub',
  description: 'Internal product development orchestration platform',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="dark">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className={`${inter.className} h-screen overflow-hidden flex selection:bg-primary/30`}>
        <AmbientBackground />

        {/* Left Sidebar - Navigation */}
        <Sidebar />

        {/* Main Content */}
        <main className="flex-1 flex flex-col h-full relative overflow-hidden z-10">
          <div className="flex-1 overflow-y-auto p-8 scroll-smooth">
            {children}
          </div>
        </main>

        {/* Right Sidebar - MoltBot Chat */}
        <MoltBotChat />
      </body>
    </html>
  )
}
