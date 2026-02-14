import { Router } from 'express'
import { eventBus } from '../services/eventBus.js'

export const deploymentsRouter = Router()

const COOLIFY_API = process.env.COOLIFY_API_URL || 'http://localhost:8000'
const COOLIFY_TOKEN = process.env.COOLIFY_API_TOKEN || ''

function coolifyHeaders() {
  return {
    Authorization: `Bearer ${COOLIFY_TOKEN}`,
    'Content-Type': 'application/json',
  }
}

// GET /api/deployments/apps — All Coolify apps with status
deploymentsRouter.get('/apps', async (_req, res) => {
  try {
    const response = await fetch(`${COOLIFY_API}/api/v1/applications`, {
      headers: coolifyHeaders(),
      signal: AbortSignal.timeout(10_000),
    })

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Coolify API error' })
    }

    const apps = (await response.json()) as any[]

    res.json(
      apps.map((app: any) => ({
        uuid: app.uuid,
        name: app.name || app.uuid,
        fqdn: app.fqdn || null,
        status: app.status || 'unknown',
        repository: app.git_repository || null,
        branch: app.git_branch || null,
        lastDeployedAt: app.last_deployed_at || null,
        description: app.description || null,
      }))
    )
  } catch (error: any) {
    console.error('Error fetching Coolify apps:', error.message)
    res.status(500).json({ error: 'Failed to fetch applications' })
  }
})

// GET /api/deployments/apps/:uuid/history — Deploy history
deploymentsRouter.get('/apps/:uuid/history', async (req, res) => {
  try {
    const response = await fetch(
      `${COOLIFY_API}/api/v1/applications/${req.params.uuid}/deployments`,
      {
        headers: coolifyHeaders(),
        signal: AbortSignal.timeout(10_000),
      }
    )

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Coolify API error' })
    }

    const deployments = (await response.json()) as any[]

    res.json(
      (Array.isArray(deployments) ? deployments : []).slice(0, 20).map((d: any) => ({
        id: d.id || d.deployment_uuid,
        deploymentUuid: d.deployment_uuid,
        status: d.status,
        commitSha: d.commit?.substring(0, 7) || null,
        commitMessage: d.commit_message || null,
        createdAt: d.created_at,
        updatedAt: d.updated_at,
      }))
    )
  } catch (error: any) {
    console.error('Error fetching deploy history:', error.message)
    res.status(500).json({ error: 'Failed to fetch deploy history' })
  }
})

// POST /api/deployments/apps/:uuid/restart — Restart app
deploymentsRouter.post('/apps/:uuid/restart', async (req, res) => {
  try {
    const response = await fetch(
      `${COOLIFY_API}/api/v1/applications/${req.params.uuid}/restart`,
      {
        method: 'POST',
        headers: coolifyHeaders(),
        signal: AbortSignal.timeout(10_000),
      }
    )

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Restart failed' })
    }

    eventBus.emit('deploys', {
      deploy: {
        app: req.params.uuid,
        status: 'started',
        timestamp: new Date().toISOString(),
      },
    })

    res.json({ ok: true })
  } catch (error: any) {
    console.error('Error restarting app:', error.message)
    res.status(500).json({ error: 'Failed to restart application' })
  }
})

// POST /api/deployments/apps/:uuid/deploy — Full redeploy
deploymentsRouter.post('/apps/:uuid/deploy', async (req, res) => {
  try {
    const response = await fetch(
      `${COOLIFY_API}/api/v1/deploy?uuid=${req.params.uuid}`,
      {
        headers: coolifyHeaders(),
        signal: AbortSignal.timeout(10_000),
      }
    )

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Deploy failed' })
    }

    const data = await response.json()

    eventBus.emit('deploys', {
      deploy: {
        app: req.params.uuid,
        status: 'started',
        timestamp: new Date().toISOString(),
      },
    })

    res.json({ ok: true, data })
  } catch (error: any) {
    console.error('Error deploying app:', error.message)
    res.status(500).json({ error: 'Failed to deploy application' })
  }
})
