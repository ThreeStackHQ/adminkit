import { Router } from 'express'
import crypto from 'crypto'
import { eq } from 'drizzle-orm'
import { db, users } from '../db/index.js'
import { verifyToken } from '../middleware/auth.js'
import { quintAuth } from '../middleware/quint-auth.js'

export const platformLinksRouter = Router()

// In-memory store for link codes (TTL 10 minutes)
const linkCodes = new Map<string, { userId: string; platform: string; expiresAt: number }>()

// Cleanup expired codes every minute
setInterval(() => {
  const now = Date.now()
  for (const [code, data] of linkCodes) {
    if (data.expiresAt < now) linkCodes.delete(code)
  }
}, 60_000)

// JWT auth middleware
function requireJwt(req: any, res: any, next: any) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ') || header.slice(7).startsWith('qk_')) {
    return res.status(401).json({ error: 'JWT authentication required' })
  }
  try {
    req.user = verifyToken(header.slice(7))
    next()
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' })
  }
}

// POST /generate — Generate a link code (user calls from dashboard)
platformLinksRouter.post('/generate', requireJwt, async (req, res) => {
  try {
    const { platform } = req.body
    if (!['telegram', 'discord'].includes(platform)) {
      return res.status(400).json({ error: 'Platform must be telegram or discord' })
    }

    // Generate code: CV-XXXX (uppercase alphanumeric)
    const code = 'CV-' + crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 4)
    
    linkCodes.set(code, {
      userId: req.user!.id,
      platform,
      expiresAt: Date.now() + 10 * 60 * 1000, // 10 minutes
    })

    const botUsername = platform === 'telegram' ? 'QuintC4Bot' : 'Quint'
    const deepLink = platform === 'telegram' 
      ? `https://t.me/QuintC4Bot?start=link_${code}`
      : null

    res.json({
      code,
      platform,
      expiresIn: 600,
      instruction: platform === 'telegram'
        ? `Stuur /link ${code} naar @${botUsername} op Telegram`
        : `Stuur /link ${code} naar Quint op Discord`,
      deepLink,
    })
  } catch (error) {
    console.error('Error generating link code:', error)
    res.status(500).json({ error: 'Failed to generate link code' })
  }
})

// POST /verify — Quint verifies a link code
platformLinksRouter.post('/verify', quintAuth, async (req: any, res) => {
  try {
    const { code, platformId } = req.body
    
    if (!code || !platformId) {
      return res.status(400).json({ error: 'code and platformId are required' })
    }

    const linkData = linkCodes.get(code)
    if (!linkData) {
      return res.status(404).json({ error: 'Invalid or expired link code' })
    }

    if (linkData.expiresAt < Date.now()) {
      linkCodes.delete(code)
      return res.status(410).json({ error: 'Link code expired' })
    }

    // Update the user's platform ID
    const updateData: any = { updatedAt: new Date() }
    if (linkData.platform === 'telegram') {
      updateData.telegramId = platformId
    } else if (linkData.platform === 'discord') {
      updateData.discordId = platformId
    }

    const [updated] = await db
      .update(users)
      .set(updateData)
      .where(eq(users.id, linkData.userId))
      .returning()

    // Clean up used code
    linkCodes.delete(code)

    if (!updated) {
      return res.status(404).json({ error: 'User not found' })
    }

    res.json({
      success: true,
      userId: updated.id,
      name: updated.name,
      platform: linkData.platform,
      platformId,
    })
  } catch (error) {
    console.error('Error verifying link code:', error)
    res.status(500).json({ error: 'Failed to verify link code' })
  }
})

// GET /status — Get current user's linked platforms (JWT auth)
platformLinksRouter.get('/status', requireJwt, async (req: any, res) => {
  try {
    const user = await db.query.users.findFirst({
      where: eq(users.id, req.user!.id),
    })

    if (!user) {
      return res.status(404).json({ error: 'User not found' })
    }

    res.json({
      telegram: user.telegramId ? { linked: true, id: user.telegramId } : { linked: false },
      discord: user.discordId ? { linked: true, id: user.discordId } : { linked: false },
      github: user.githubUsername ? { linked: true, username: user.githubUsername } : { linked: false },
    })
  } catch (error) {
    console.error('Error fetching link status:', error)
    res.status(500).json({ error: 'Failed to fetch link status' })
  }
})

// DELETE /:platform — Unlink a platform (JWT auth)
platformLinksRouter.delete('/:platform', requireJwt, async (req: any, res) => {
  try {
    const { platform } = req.params
    if (!['telegram', 'discord'].includes(platform)) {
      return res.status(400).json({ error: 'Platform must be telegram or discord' })
    }

    const updateData: any = { updatedAt: new Date() }
    if (platform === 'telegram') updateData.telegramId = null
    if (platform === 'discord') updateData.discordId = null

    await db
      .update(users)
      .set(updateData)
      .where(eq(users.id, req.user!.id))

    res.json({ success: true, platform, unlinked: true })
  } catch (error) {
    console.error('Error unlinking platform:', error)
    res.status(500).json({ error: 'Failed to unlink platform' })
  }
})