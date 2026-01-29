'use client'

import { useEffect, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { getAuthToken, clearAuthToken } from '@/lib/auth'
import { apiFetch } from '@/lib/api'

export function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [authed, setAuthed] = useState(false)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    // Skip auth check for public pages
    const publicPaths = ['/login', '/forgot-password', '/reset-password']
    if (publicPaths.includes(pathname)) {
      setChecking(false)
      setAuthed(true)
      return
    }

    const token = getAuthToken()
    if (!token) {
      router.replace('/login')
      return
    }

    apiFetch('/api/auth/me')
      .then(() => setAuthed(true))
      .catch(() => {
        clearAuthToken()
        router.replace('/login')
      })
      .finally(() => setChecking(false))
  }, [pathname, router])

  if (checking) {
    return (
      <div className="h-screen flex items-center justify-center bg-[#0a0a0a]">
        <div className="text-slate-500 text-sm">Loading...</div>
      </div>
    )
  }

  if (!authed) return null

  return <>{children}</>
}
