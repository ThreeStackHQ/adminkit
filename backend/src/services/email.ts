import { Resend } from 'resend'
import { PasswordResetEmail } from '../emails/password-reset.js'
import * as settings from './platformSettingsService.js'

let resend: Resend | null = null
let _resendKeyUsed: string | null = null

async function getResend(): Promise<Resend | null> {
  const key = await settings.get('RESEND_API_KEY')
  if (!key) return null
  // Re-create client if key changed
  if (!resend || _resendKeyUsed !== key) {
    resend = new Resend(key)
    _resendKeyUsed = key
  }
  return resend
}

export async function sendPasswordResetEmail(
  email: string,
  name: string,
  token: string
) {
  const client = await getResend()
  const baseUrl = process.env.FRONTEND_URL || 'http://localhost:8080'
  const resetUrl = `${baseUrl}/reset-password?token=${token}`

  if (!client) {
    console.log('[Email] Resend not configured. Reset URL:', resetUrl)
    return
  }

  const { error } = await client.emails.send({
    from: 'CodeVier Ops Hub <opshub@codevier.com>',
    to: email,
    subject: 'Reset your password',
    react: PasswordResetEmail({ name, resetUrl }),
  })

  if (error) {
    console.error('[Email] Failed to send password reset:', error)
    throw new Error('Failed to send password reset email')
  }
}
