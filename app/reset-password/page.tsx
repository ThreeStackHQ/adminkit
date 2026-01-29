'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { apiFetch } from '@/lib/api'
import { AmbientBackground } from '@/components/layout/AmbientBackground'

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-slate-500">Loading...</div>}>
      <ResetPasswordContent />
    </Suspense>
  )
}

function ResetPasswordContent() {
  const searchParams = useSearchParams()
  const token = searchParams.get('token')

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [done, setDone] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (password.length < 6) {
      setError('Password must be at least 6 characters')
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match')
      return
    }

    setLoading(true)
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      })
      setDone(true)
    } catch (err: any) {
      setError(err.message || 'Failed to reset password')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center relative">
      <AmbientBackground />

      <div className="w-full max-w-sm z-10">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center border border-primary/30">
              <span className="material-symbols-outlined text-primary text-[18px]">hub</span>
            </div>
            <span className="text-lg font-bold text-white">CodeVier Ops Hub</span>
          </div>
          <p className="text-sm text-slate-500">Set a new password</p>
        </div>

        {/* Card */}
        <div className="bg-glass-dark backdrop-blur-md border border-white/[0.08] rounded-xl p-6 shadow-glass">
          {!token ? (
            <div className="flex flex-col gap-4 text-center">
              <div className="w-12 h-12 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center mx-auto">
                <span className="material-symbols-outlined text-red-400 text-[24px]">error</span>
              </div>
              <div>
                <h3 className="text-white font-medium mb-1">Invalid link</h3>
                <p className="text-sm text-slate-400">This password reset link is invalid or has expired.</p>
              </div>
              <Link
                href="/forgot-password"
                className="text-xs text-primary hover:text-blue-400 transition-colors mt-2"
              >
                Request a new link
              </Link>
            </div>
          ) : done ? (
            <div className="flex flex-col gap-4 text-center">
              <div className="w-12 h-12 rounded-full bg-green-500/10 border border-green-500/20 flex items-center justify-center mx-auto">
                <span className="material-symbols-outlined text-green-400 text-[24px]">check_circle</span>
              </div>
              <div>
                <h3 className="text-white font-medium mb-1">Password reset</h3>
                <p className="text-sm text-slate-400">Your password has been updated. You can now sign in.</p>
              </div>
              <Link
                href="/login"
                className="h-10 flex items-center justify-center bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-colors shadow-[0_0_20px_-5px_rgba(60,131,246,0.5)] mt-2"
              >
                Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {error && (
                <div className="bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2 text-sm text-red-400">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">New Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoFocus
                  placeholder="At least 6 characters"
                  className="w-full h-10 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-sm text-white placeholder-slate-600 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Confirm Password</label>
                <input
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                  placeholder="Repeat your password"
                  className="w-full h-10 bg-white/5 border border-white/[0.08] rounded-lg px-3 text-sm text-white placeholder-slate-600 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="h-10 bg-primary hover:bg-blue-600 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors shadow-[0_0_20px_-5px_rgba(60,131,246,0.5)]"
              >
                {loading ? 'Resetting...' : 'Reset Password'}
              </button>

              <div className="text-center">
                <Link
                  href="/login"
                  className="text-xs text-slate-500 hover:text-primary transition-colors"
                >
                  Back to sign in
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
