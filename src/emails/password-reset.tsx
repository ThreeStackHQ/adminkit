import {
  Html,
  Head,
  Preview,
  Body,
  Container,
  Section,
  Text,
  Button,
  Hr,
} from '@react-email/components'
import * as React from 'react'

interface PasswordResetEmailProps {
  name: string
  resetUrl: string
}

export function PasswordResetEmail({ name, resetUrl }: PasswordResetEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>Reset your CodeVier Ops Hub password</Preview>
      <Body style={body}>
        <Container style={container}>
          <Section style={header}>
            <Text style={logo}>CodeVier Ops Hub</Text>
          </Section>

          <Section style={content}>
            <Text style={heading}>Reset your password</Text>
            <Text style={paragraph}>
              Hi {name || 'there'},
            </Text>
            <Text style={paragraph}>
              We received a request to reset your password. Click the button below to choose a new one. This link expires in 1 hour.
            </Text>

            <Section style={buttonContainer}>
              <Button style={button} href={resetUrl}>
                Reset Password
              </Button>
            </Section>

            <Text style={paragraphSmall}>
              If you didn't request this, you can safely ignore this email.
            </Text>
          </Section>

          <Hr style={hr} />

          <Text style={footer}>
            CodeVier Ops Hub
          </Text>
        </Container>
      </Body>
    </Html>
  )
}

const body = {
  backgroundColor: '#0a0a0a',
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  margin: '0',
  padding: '40px 0',
}

const container = {
  backgroundColor: '#141414',
  border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: '12px',
  margin: '0 auto',
  maxWidth: '480px',
  overflow: 'hidden' as const,
}

const header = {
  backgroundColor: 'rgba(255,255,255,0.02)',
  borderBottom: '1px solid rgba(255,255,255,0.08)',
  padding: '20px 32px',
}

const logo = {
  color: '#3c83f6',
  fontSize: '16px',
  fontWeight: '700' as const,
  margin: '0',
}

const content = {
  padding: '32px',
}

const heading = {
  color: '#ffffff',
  fontSize: '20px',
  fontWeight: '600' as const,
  margin: '0 0 16px',
}

const paragraph = {
  color: '#a1a1aa',
  fontSize: '14px',
  lineHeight: '24px',
  margin: '0 0 12px',
}

const paragraphSmall = {
  color: '#71717a',
  fontSize: '12px',
  lineHeight: '20px',
  margin: '16px 0 0',
}

const buttonContainer = {
  textAlign: 'center' as const,
  margin: '24px 0',
}

const button = {
  backgroundColor: '#3c83f6',
  borderRadius: '8px',
  color: '#ffffff',
  display: 'inline-block',
  fontSize: '14px',
  fontWeight: '600' as const,
  padding: '10px 24px',
  textDecoration: 'none',
}

const hr = {
  borderColor: 'rgba(255,255,255,0.08)',
  margin: '0',
}

const footer = {
  color: '#52525b',
  fontSize: '12px',
  padding: '16px 32px',
  margin: '0',
}

export default PasswordResetEmail
