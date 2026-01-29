import { Resend } from 'resend'
import { PasswordResetEmail } from '../emails/password-reset.js'

let resend: Resend | null = null

function getResend(): Resend | null {
  if (!resend && process.env.RESEND_API_KEY) {
    resend = new Resend(process.env.RESEND_API_KEY)
  }
  return resend
}

export async function sendPasswordResetEmail(
  email: string,
  name: string,
  token: string
) {
  const client = getResend()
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
