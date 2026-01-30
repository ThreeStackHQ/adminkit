import { Router } from 'express'
import { z } from 'zod'
import * as settings from '../services/platformSettingsService.js'

export const settingsRouter = Router()

// GET /api/settings - All settings grouped by category
settingsRouter.get('/', async (req, res) => {
  try {
    const grouped = await settings.getAllGrouped()
    res.json(grouped)
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

// GET /api/settings/status - Integration health status
settingsRouter.get('/status', async (req, res) => {
  try {
    const statuses = await settings.getIntegrationStatus()
    res.json(statuses)
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

// GET /api/settings/:category - Settings for a specific category
settingsRouter.get('/:category', async (req, res) => {
  try {
    const result = await settings.getByCategory(req.params.category)
    res.json(result)
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

// PUT /api/settings/:key - Set a setting value
const setSchema = z.object({
  value: z.string().min(1, 'Value is required'),
})

settingsRouter.put('/:key', async (req, res) => {
  try {
    const key = req.params.key as settings.PlatformKey

    // Validate key exists
    if (!(key in settings.PLATFORM_KEYS)) {
      return res.status(400).json({ error: `Unknown setting key: ${key}` })
    }

    const validation = setSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.issues[0].message })
    }

    await settings.set(key, validation.data.value)
    res.json({ ok: true, key })
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

// DELETE /api/settings/:key - Remove a setting
settingsRouter.delete('/:key', async (req, res) => {
  try {
    const key = req.params.key as settings.PlatformKey

    if (!(key in settings.PLATFORM_KEYS)) {
      return res.status(400).json({ error: `Unknown setting key: ${key}` })
    }

    await settings.remove(key)
    res.json({ ok: true, key })
  } catch (error: any) {
    res.status(500).json({ error: error.message })
  }
})

// POST /api/settings/test/:category - Test an integration connection
settingsRouter.post('/test/:category', async (req, res) => {
  try {
    const { category } = req.params

    switch (category) {
      case 'github': {
        const token = await settings.get('GITHUB_ORG_TOKEN')
        if (!token) return res.json({ ok: false, error: 'Token not configured' })

        const ghRes = await fetch('https://api.github.com/user', {
          headers: { Authorization: `token ${token}` },
        })
        if (!ghRes.ok) return res.json({ ok: false, error: `GitHub API returned ${ghRes.status}` })
        const user = (await ghRes.json()) as any
        return res.json({ ok: true, details: { login: user.login, name: user.name } })
      }

      case 'coolify': {
        const url = await settings.get('COOLIFY_API_URL')
        const token = await settings.get('COOLIFY_API_TOKEN')
        if (!url || !token) return res.json({ ok: false, error: 'URL or token not configured' })

        const cfRes = await fetch(`${url}/healthcheck`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        })
        return res.json({ ok: cfRes.ok, details: { status: cfRes.status } })
      }

      case 'cloudflare': {
        const token = await settings.get('CLOUDFLARE_API_TOKEN')
        if (!token) return res.json({ ok: false, error: 'Token not configured' })

        const cfRes = await fetch('https://api.cloudflare.com/client/v4/user/tokens/verify', {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = (await cfRes.json()) as any
        return res.json({ ok: data.success, details: data.result })
      }

      case 'moltbot': {
        const url = await settings.get('MOLTBOT_GATEWAY_URL')
        if (!url) return res.json({ ok: false, error: 'Gateway URL not configured' })
        // MoltBot uses WebSocket - just check if URL is set
        return res.json({ ok: true, details: { url } })
      }

      default:
        return res.status(400).json({ error: `Unknown category: ${category}` })
    }
  } catch (error: any) {
    res.json({ ok: false, error: error.message })
  }
})
