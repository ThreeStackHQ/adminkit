'use client'

import { useState, useEffect } from 'react'
import { apiFetch } from '@/lib/api'
import { isLoggedIn } from '@/lib/auth'

interface CurrentUser {
  id: string
  email: string
  name: string
  role: string
}

interface UseCurrentUserResult {
  user: CurrentUser | null
  loading: boolean
}

export function useCurrentUser(): UseCurrentUserResult {
  const [user, setUser] = useState<CurrentUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!isLoggedIn()) {
      setLoading(false)
      return
    }

    apiFetch<CurrentUser>('/api/auth/me')
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  return { user, loading }
}
