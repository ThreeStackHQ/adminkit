import { getAuthToken } from './auth'

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL || 'http://localhost:3001'

export async function apiFetch<T = any>(path: string, options?: RequestInit): Promise<T> {
  const token = getAuthToken()

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options?.headers,
    },
  })

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error(body.error || `API error ${res.status}`)
  }

  return res.json()
}
