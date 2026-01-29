import { db, platformSettings } from '../db/index.js'
import { eq } from 'drizzle-orm'
import { encrypt, decrypt, mask } from '../utils/encryption.js'

// All platform-level config keys with their metadata
export const PLATFORM_KEYS = {
  // GitHub
  GITHUB_ORG_TOKEN: { category: 'github', label: 'GitHub Organization Token', sensitive: true },
  GITHUB_WEBHOOK_SECRET: { category: 'github', label: 'Webhook Secret', sensitive: true },
  GITHUB_ORG: { category: 'github', label: 'GitHub Organization', sensitive: false },

  // Coolify
  COOLIFY_API_URL: { category: 'coolify', label: 'Coolify API URL', sensitive: false },
  COOLIFY_API_TOKEN: { category: 'coolify', label: 'API Token', sensitive: true },
  COOLIFY_SERVER_ID: { category: 'coolify', label: 'Server ID', sensitive: false },
  COOLIFY_GITHUB_APP_UUID: { category: 'coolify', label: 'GitHub App UUID', sensitive: false },
  COOLIFY_SERVER_IP: { category: 'coolify', label: 'Server IP', sensitive: false },

  // Cloudflare
  CLOUDFLARE_API_TOKEN: { category: 'cloudflare', label: 'API Token', sensitive: true },
  CLOUDFLARE_ZONE_ID: { category: 'cloudflare', label: 'Zone ID', sensitive: false },

  // MoltBot
  MOLTBOT_GATEWAY_URL: { category: 'moltbot', label: 'Gateway URL', sensitive: false },
  MOLTBOT_WEBHOOK_SECRET: { category: 'moltbot', label: 'Webhook Secret', sensitive: true },
} as const

export type PlatformKey = keyof typeof PLATFORM_KEYS

// In-memory cache to avoid DB hits on every request
let settingsCache: Map<string, string> | null = null
let cacheTimestamp = 0
const CACHE_TTL = 60_000 // 1 minute

// Get a single setting value
// Priority: DB → env var → null
export async function get(key: PlatformKey): Promise<string | null> {
  // Try DB first (cached)
  const cached = await getCached(key)
  if (cached !== null) return cached

  // Fallback to env var
  const envValue = process.env[key]
  return envValue || null
}

// Get a setting, throw if not found
export async function getRequired(key: PlatformKey): Promise<string> {
  const value = await get(key)
  if (!value) {
    throw new Error(`Missing required setting: ${key}. Configure it in Settings → Integrations.`)
  }
  return value
}

// Set a setting value (encrypted for sensitive keys)
export async function set(key: PlatformKey, value: string): Promise<void> {
  const meta = PLATFORM_KEYS[key]
  const storedValue = meta.sensitive ? encrypt(value) : value

  const existing = await db.query.platformSettings.findFirst({
    where: eq(platformSettings.key, key),
  })

  if (existing) {
    await db
      .update(platformSettings)
      .set({
        value: storedValue,
        updatedAt: new Date(),
      } as any)
      .where(eq(platformSettings.key, key))
  } else {
    await db.insert(platformSettings).values({
      key,
      value: storedValue,
      sensitive: meta.sensitive,
      category: meta.category,
      label: meta.label,
    } as any)
  }

  // Invalidate cache
  settingsCache = null
}

// Delete a setting
export async function remove(key: PlatformKey): Promise<void> {
  await db.delete(platformSettings).where(eq(platformSettings.key, key))
  settingsCache = null
}

// Get all settings for a category (for UI display)
export async function getByCategory(category: string) {
  const allSettings = await db.query.platformSettings.findMany({
    where: eq(platformSettings.category, category),
  })

  // Include keys that exist in PLATFORM_KEYS but not yet in DB
  const dbKeys = new Set(allSettings.map((s) => s.key))
  const allKeys = Object.entries(PLATFORM_KEYS)
    .filter(([_, meta]) => meta.category === category)

  return allKeys.map(([key, meta]) => {
    const dbSetting = allSettings.find((s) => s.key === key)

    if (dbSetting) {
      const rawValue = meta.sensitive ? decrypt(dbSetting.value) : dbSetting.value
      return {
        key,
        label: meta.label,
        category: meta.category,
        sensitive: meta.sensitive,
        configured: true,
        value: meta.sensitive ? mask(rawValue) : rawValue,
        updatedAt: dbSetting.updatedAt,
      }
    }

    // Check env var fallback
    const envValue = process.env[key]
    return {
      key,
      label: meta.label,
      category: meta.category,
      sensitive: meta.sensitive,
      configured: !!envValue,
      value: envValue ? (meta.sensitive ? mask(envValue) : envValue) : null,
      source: envValue ? 'env' : null,
      updatedAt: null,
    }
  })
}

// Get all settings grouped by category (for Settings page)
export async function getAllGrouped() {
  const categories = [...new Set(Object.values(PLATFORM_KEYS).map((m) => m.category))]

  const result: Record<string, any[]> = {}
  for (const cat of categories) {
    result[cat] = await getByCategory(cat)
  }

  return result
}

// Check integration health status
export async function getIntegrationStatus() {
  const categories = ['github', 'coolify', 'cloudflare', 'moltbot']

  const statuses = []
  for (const cat of categories) {
    const settings = await getByCategory(cat)
    const requiredKeys = settings.filter((s) => s.sensitive) // tokens are required
    const allConfigured = requiredKeys.every((s) => s.configured)

    statuses.push({
      name: cat,
      status: allConfigured ? 'connected' : requiredKeys.some((s) => s.configured) ? 'partial' : 'disconnected',
      configured: settings.filter((s) => s.configured).length,
      total: settings.length,
    })
  }

  return statuses
}

// Internal: get cached settings from DB
async function getCached(key: string): Promise<string | null> {
  if (!settingsCache || Date.now() - cacheTimestamp > CACHE_TTL) {
    await refreshCache()
  }

  return settingsCache?.get(key) ?? null
}

async function refreshCache() {
  const allSettings = await db.query.platformSettings.findMany()

  settingsCache = new Map()
  for (const setting of allSettings) {
    const key = setting.key as string
    const value = setting.value as string
    const meta = PLATFORM_KEYS[key as PlatformKey]
    if (meta?.sensitive) {
      try {
        settingsCache.set(key, decrypt(value))
      } catch {
        console.error(`Failed to decrypt setting: ${key}`)
      }
    } else {
      settingsCache.set(key, value)
    }
  }

  cacheTimestamp = Date.now()
}
