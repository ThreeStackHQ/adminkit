// Seed script: Migrate env-only tokens to platform_settings DB
// Run with: tsx src/scripts/seed-tokens.ts
// Only inserts if the key is not already in DB

import { readFileSync } from 'fs'
import * as settings from '../services/platformSettingsService.js'

function readFile(path: string): string | null {
  try { return readFileSync(path, 'utf8').trim() } catch { return null }
}

// Tokens to seed: [settingKey, source]
const tokens: Array<[settings.PlatformKey, string | null]> = [
  // From container env
  ['DISCORD_BOT_TOKEN', process.env.DISCORD_BOT_TOKEN || null],
  ['DISCORD_APP_ID', process.env.DISCORD_APP_ID || null],
  ['DISCORD_PUBLIC_KEY', process.env.DISCORD_PUBLIC_KEY || null],
  ['QUINT_GATEWAY_URL', process.env.QUINT_GATEWAY_URL || null],
  ['QUINT_GATEWAY_TOKEN', process.env.QUINT_GATEWAY_TOKEN || null],
  ['RESEND_API_KEY', process.env.RESEND_API_KEY || null],
  ['WHISPER_SERVICE_URL', process.env.WHISPER_SERVICE_URL || null],
  ['SERVER_IP', '46.62.246.46'],
  ['COOLIFY_SERVER_UUID', process.env.COOLIFY_SERVER_UUID || 'cow0kow8ww0wwg44s40o4ggo'],

  // From files
  ['GITHUB_PAT_CODEVIER', readFile('/home/quint/clawd/.github-pat')],
  ['GITHUB_PAT_THREESTACK', readFile('/home/quint/clawd/.github-pat-threestack')],
]

async function main() {
  console.log('Seeding tokens into platform_settings...')

  let seeded = 0
  let skipped = 0

  for (const [key, value] of tokens) {
    if (!value) {
      console.log(`Skipped ${key} (no value)`)
      skipped++
      continue
    }

    // Check if already in DB
    const existing = await settings.get(key)
    if (existing) {
      console.log(`Already in DB: ${key}`)
      skipped++
      continue
    }

    await settings.set(key, value)
    console.log(`Seeded: ${key}`)
    seeded++
  }

  console.log(`\nDone: ${seeded} seeded, ${skipped} skipped`)
  process.exit(0)
}

main().catch((err) => {
  console.error('Seed failed:', err)
  process.exit(1)
})