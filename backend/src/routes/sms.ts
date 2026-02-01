import { Router, Request, Response } from 'express'
import * as fs from 'fs'
import * as path from 'path'

export const smsRouter = Router()

const INBOX_BASE = '/home/quint/clawd-shared/inbox'

// POST /api/sms/inbound - Twilio webhook for incoming SMS
smsRouter.post('/inbound', (req: Request, res: Response) => {
  const { From, To, Body, MessageSid, NumMedia } = req.body || {}
  
  console.log(`[SMS] Inbound from ${From}: ${Body?.substring(0, 100)}`)
  
  const smsData = {
    type: 'sms',
    from: From,
    to: To,
    body: Body,
    messageSid: MessageSid,
    numMedia: NumMedia,
    receivedAt: new Date().toISOString(),
  }

  // Save to team inbox (SMS goes to shared number)
  const ts = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19)
  const sender = (From || 'unknown').replace(/\+/g, '').substring(0, 20)
  const filename = `${ts}-sms-${sender}.json`
  
  const teamDir = path.join(INBOX_BASE, 'team')
  try {
    if (!fs.existsSync(teamDir)) fs.mkdirSync(teamDir, { recursive: true })
    fs.writeFileSync(path.join(teamDir, filename), JSON.stringify(smsData, null, 2))
    console.log(`[SMS] Saved to team inbox: ${filename}`)
  } catch (err) {
    console.error('[SMS] Failed to save:', err)
  }

  // Respond with TwiML (empty response = no auto-reply)
  res.type('text/xml')
  res.send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>')
})
