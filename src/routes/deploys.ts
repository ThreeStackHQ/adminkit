import { Router } from 'express'
import pool from '../db/pool.js'
import * as discordNotifier from '../services/discordNotifier.js'
import { eventBus } from '../services/eventBus.js'

export const deploysRouter = Router()

const COOLIFY_API = process.env.COOLIFY_API_URL || 'http://localhost:8000'
const COOLIFY_TOKEN = process.env.COOLIFY_API_TOKEN || ''

/**
 * POST /api/webhooks/deploy — Generic deploy webhook
 * Accepts deploy events from any source and routes to Discord.
 */
deploysRouter.post('/deploy', async (req, res) => {
  try {
    const { uuid, name, status, commit, url } = req.body
    const appUuid = uuid || ''
    const appName = name || appUuid

    let deployStatus: 'started' | 'success' | 'failed' = 'started'
    if (['finished', 'success', 'running'].includes(status)) deployStatus = 'success'
    else if (['failed', 'error', 'cancelled'].includes(status)) deployStatus = 'failed'

    console.log(`[Deploys] Webhook: ${appName} (${appUuid}) → ${deployStatus}`)

    const project = await findProjectByUuid(appUuid)
    const appLabel = getAppLabel(project, appUuid, appName)

    // Emit to live dashboard
    eventBus.emit('deploys', {
      deploy: {
        app: appLabel,
        status: deployStatus,
        commit: commit?.substring(0, 7),
        projectName: project?.name,
        timestamp: new Date().toISOString(),
      },
    })

    await discordNotifier.notifyDeploy(project, {
      app: appLabel,
      status: deployStatus,
      url,
      commit,
    })

    await discordNotifier.notifyQuintLog(
      `Deploy ${deployStatus}: ${appLabel}`,
      commit ? `Commit: ${commit.substring(0, 7)}` : undefined
    )

    res.json({ ok: true })
  } catch (error: any) {
    console.error('[Deploys] Webhook error:', error.message)
    res.status(500).json({ error: error.message })
  }
})

/**
 * POST /api/webhooks/deploy/manual — Manual deploy notification
 */
deploysRouter.post('/deploy/manual', async (req, res) => {
  try {
    const { projectId, app, status, url, commit, duration } = req.body

    let project = null
    if (projectId) {
      const { rows } = await pool.query(
        `SELECT p.*, bu.name as "businessUnit" FROM projects p LEFT JOIN business_units bu ON p.business_unit_id = bu.id WHERE p.id = $1`,
        [projectId]
      )
      project = rows[0] || null
    }

    await discordNotifier.notifyDeploy(project, {
      app: app || 'Unknown',
      status: status || 'success',
      url, commit, duration,
    })

    res.json({ ok: true })
  } catch (error: any) {
    console.error('[Deploys] Manual notify error:', error.message)
    res.status(500).json({ error: error.message })
  }
})

/**
 * POST /api/webhooks/deploy/trigger — Trigger a deploy and monitor its status
 * Starts a Coolify deploy, posts "Deploying..." to Discord, polls until done.
 */
deploysRouter.post('/deploy/trigger', async (req, res) => {
  try {
    const { appUuid } = req.body
    if (!appUuid) return res.status(400).json({ error: 'appUuid required' })

    const project = await findProjectByUuid(appUuid)
    const appLabel = getAppLabel(project, appUuid, appUuid)

    // 1. Trigger deploy via Coolify API
    const deployRes = await fetch(`${COOLIFY_API}/api/v1/deploy?uuid=${appUuid}`, {
      headers: { 'Authorization': `Bearer ${COOLIFY_TOKEN}` },
      signal: AbortSignal.timeout(10000),
    })
    const deployData = await deployRes.json() as any
    const deployUuid = deployData?.deployments?.[0]?.deployment_uuid

    // 2. Post "Deploying..." to Discord
    await discordNotifier.notifyDeploy(project, { app: appLabel, status: 'started' })

    // 3. Poll deployment status in background
    if (deployUuid) {
      monitorDeploy(deployUuid, appLabel, project).catch(console.error)
    }

    res.json({ ok: true, deployUuid })
  } catch (error: any) {
    console.error('[Deploys] Trigger error:', error.message)
    res.status(500).json({ error: error.message })
  }
})

// ---- Helpers ----

async function findProjectByUuid(appUuid: string) {
  const { rows } = await pool.query(
    `SELECT p.*, bu.name as "businessUnit" FROM projects p LEFT JOIN business_units bu ON p.business_unit_id = bu.id
     WHERE p.coolify_frontend_uuid = $1 OR p.coolify_backend_uuid = $1 OR p.coolify_project_uuid = $1`,
    [appUuid]
  )
  return rows[0] || null
}

function getAppLabel(project: any, appUuid: string, fallback: string): string {
  if (!project) return fallback
  if (project.coolify_frontend_uuid === appUuid) return `${project.name} Frontend`
  if (project.coolify_backend_uuid === appUuid) return `${project.name} Backend`
  return project.name
}

/**
 * Poll Coolify deployment status until finished, then post result to Discord.
 */
async function monitorDeploy(deployUuid: string, appLabel: string, project: any) {
  const maxPolls = 60 // 5 min max
  const pollInterval = 5000 // 5 sec
  const startTime = Date.now()

  for (let i = 0; i < maxPolls; i++) {
    await new Promise(r => setTimeout(r, pollInterval))

    try {
      const res = await fetch(`${COOLIFY_API}/api/v1/deployments/${deployUuid}`, {
        headers: { 'Authorization': `Bearer ${COOLIFY_TOKEN}` },
        signal: AbortSignal.timeout(5000),
      })
      const data = await res.json() as any
      const status = data?.status

      if (status === 'finished' || status === 'running') {
        const duration = `${Math.round((Date.now() - startTime) / 1000)}s`
        await discordNotifier.notifyDeploy(project, { app: appLabel, status: 'success', duration })
        await discordNotifier.notifyQuintLog(`Deploy success: ${appLabel}`, `Duration: ${duration}`)
        return
      }

      if (status === 'failed' || status === 'error' || status === 'cancelled') {
        const duration = `${Math.round((Date.now() - startTime) / 1000)}s`
        await discordNotifier.notifyDeploy(project, { app: appLabel, status: 'failed', duration })
        await discordNotifier.notifyQuintLog(`Deploy FAILED: ${appLabel}`, `Duration: ${duration}`)
        return
      }

      // Still in progress — continue polling
    } catch {
      // Polling error — continue
    }
  }

  // Timeout
  await discordNotifier.notifyDeploy(project, { app: appLabel, status: 'failed' })
  await discordNotifier.notifyQuintLog(`Deploy timeout: ${appLabel}`, 'Exceeded 5 min polling window')
}
