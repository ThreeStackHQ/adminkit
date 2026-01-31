import { db, aiChannelSettings } from '../db/index.js'
import { eq, and, isNull } from 'drizzle-orm'
import fs from 'fs'
import path from 'path'

export interface ResolvedModel {
  primary: string
  fallback?: string | null
}

// Very small helper to read default model from clawdbot config if present
function readDefaultModel(): string {
  try {
    const configPath = path.join(process.env.HOME || process.env.USERPROFILE || '', '.clawdbot', 'clawdbot.json')
    const raw = fs.readFileSync(configPath, 'utf8')
    const parsed = JSON.parse(raw)
    return parsed?.agents?.defaults?.model?.primary || 'anthropic/claude-opus-4-5'
  } catch {
    return 'anthropic/claude-opus-4-5'
  }
}

const DEFAULT_MODEL = readDefaultModel()

/**
 * Resolve primary/fallback model for a given channel type + id.
 * Resolution order:
 * 1) Exact match on (channelType, channelId, enabled=true)
 * 2) Match on (channelType, channelId IS NULL) as type-wide default
 * 3) Global default from clawdbot.json (or hardcoded Claude)
 */
export async function resolveModelForChannel(channelType: string, channelId?: string | null): Promise<ResolvedModel> {
  // 1) Exact match
  if (channelId) {
    const exact = await db.query.aiChannelSettings.findFirst({
      where: and(eq(aiChannelSettings.channelType, channelType), eq(aiChannelSettings.channelId, channelId), eq(aiChannelSettings.enabled, true)),
    })
    if (exact) return { primary: exact.primaryModel, fallback: exact.fallbackModel }
  }

  // 2) Type default (NULL channelId)
  const typeDefault = await db.query.aiChannelSettings.findFirst({
    where: and(eq(aiChannelSettings.channelType, channelType), isNull(aiChannelSettings.channelId), eq(aiChannelSettings.enabled, true)),
  })
  if (typeDefault) return { primary: typeDefault.primaryModel, fallback: typeDefault.fallbackModel }

  // 3) Global default
  return { primary: DEFAULT_MODEL, fallback: null }
}
