import { Request, Response, NextFunction } from 'express'
import bcrypt from 'bcryptjs'
import { db, quintApiKeys, users } from '../db/index.js'
import { eq } from 'drizzle-orm'
import type { AuthUser } from './auth.js'

/**
 * Extract the raw API key from the request.
 * Supports:
 *   - X-Quint-Key header
 *   - Authorization: Bearer qk_...
 */
function extractKey(req: Request): string | null {
  // Check X-Quint-Key header first
  const quintKey = req.headers['x-quint-key'] as string | undefined
  if (quintKey?.startsWith('qk_')) return quintKey

  // Fall back to Authorization: Bearer qk_...
  const authHeader = req.headers.authorization
  if (authHeader?.startsWith('Bearer qk_')) {
    return authHeader.slice(7) // Remove "Bearer "
  }

  return null
}

/**
 * Quint API key authentication middleware.
 * Validates the API key and sets req.user from the linked user.
 * Returns 401 if no valid key is found.
 */
export async function quintAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const rawKey = extractKey(req)

    if (!rawKey) {
      return res.status(401).json({ error: 'Missing API key. Provide X-Quint-Key header or Authorization: Bearer qk_...' })
    }

    // Extract prefix (first 7 chars after "qk_")
    const prefix = rawKey.slice(0, 11) // "qk_" + 8 hex chars = 11
    if (prefix.length < 11) {
      return res.status(401).json({ error: 'Invalid API key format' })
    }

    // Look up keys by prefix
    const keyRecords = await db.query.quintApiKeys.findMany({
      where: eq(quintApiKeys.keyPrefix, prefix),
      with: {
        user: true,
      },
    })

    if (keyRecords.length === 0) {
      return res.status(401).json({ error: 'Invalid API key' })
    }

    // Check each matching key (should usually be just one)
    for (const record of keyRecords) {
      // Check if key is expired
      if (record.expiresAt && record.expiresAt < new Date()) {
        continue
      }

      const valid = await bcrypt.compare(rawKey, record.keyHash)
      if (valid) {
        // Set req.user from the linked user
        const user = record.user
        req.user = {
          id: user.id,
          email: user.email,
          name: user.name,
        } as AuthUser

        // Update lastUsedAt (async, non-blocking)
        db.update(quintApiKeys)
          .set({ lastUsedAt: new Date() } as any)
          .where(eq(quintApiKeys.id, record.id))
          .then(() => {})
          .catch(() => {})

        return next()
      }
    }

    return res.status(401).json({ error: 'Invalid API key' })
  } catch (error) {
    console.error('Quint auth error:', error)
    return res.status(500).json({ error: 'Authentication failed' })
  }
}
