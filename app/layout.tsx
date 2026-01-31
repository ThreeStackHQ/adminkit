import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { AuthGate } from '@/components/layout/AuthGate'
import { AppShell } from '@/components/layout/AppShell'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'CodeVier Operations Hub',
  description: 'Internal product development orchestration platform',
  icons: {
    icon: '/codevier-logo.png',
    apple: '/codevier-logo.png',
  },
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
      <body className={`${inter.className} h-screen overflow-hidden flex selection:bg-primary/30 touch-manipulation`}>
        <AuthGate>
          <AppShell>{children}</AppShell>
        </AuthGate>
      </body>
    </html>
  )
}
