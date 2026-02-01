import { Router, Request, Response } from 'express'
import * as fs from 'fs'
import * as path from 'path'

export const emailRouter = Router()

const INBOX_BASE = '/home/quint/clawd-shared/inbox'
const WEBHOOK_SECRET = 'cv-email-webhook-2026'

const AGENT_EMAILS: Record<string, string> = {
  'sage@codevier.com': 'sage',
  'bolt@codevier.com': 'bolt',
  'wren@codevier.com': 'wren',
  'agents@codevier.com': 'team',
}

// Ensure inbox directories exist
for (const dir of ['sage', 'bolt', 'wren', 'team']) {
  const p = path.join(INBOX_BASE, dir)
  if (!fs.existsSync(p)) {
    try { fs.mkdirSync(p, { recursive: true }) } catch (e) {}
  }
}

// POST /api/email/inbound - general email webhook (log only)
emailRouter.post('/inbound', (req: Request, res: Response) => {
  console.log(`[Email] Inbound from ${req.body?.from} to ${req.body?.to}: ${req.body?.subject}`)
  res.json({ ok: true })
})

// POST /api/email/agent-inbox - save email for agents
emailRouter.post('/agent-inbox', (req: Request, res: Response) => {
  const secret = req.headers['x-webhook-secret']
  if (secret !== WEBHOOK_SECRET) {
    res.status(401).json({ error: 'Unauthorized' })
    return
  }

  const emailData = req.body
  if (!emailData || !emailData.from) {
    res.status(400).json({ error: 'Invalid email data' })
    return
  }

  // Determine which agent's inbox
  const toAddr = (emailData.to || '').toLowerCase()
  const agentDir = AGENT_EMAILS[toAddr] || 'team'

  const ts = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19)
  const sender = (emailData.from || 'unknown')
    .replace(/@/g, '_at_')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .substring(0, 30)
  const filename = `${ts}-${sender}.json`
  const filepath = path.join(INBOX_BASE, agentDir, filename)

  try {
    fs.writeFileSync(filepath, JSON.stringify(emailData, null, 2))
    console.log(`[Email] Saved to ${agentDir} inbox: ${filename} (from: ${emailData.from}, subject: ${emailData.subject})`)
    res.json({ ok: true, file: filename, inbox: agentDir })
  } catch (err) {
    console.error('[Email] Failed to save:', err)
    res.status(500).json({ error: 'Failed to save email' })
  }
})
