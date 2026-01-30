import { Router } from 'express'
import pool from '../db.js'
import * as discordNotifier from '../services/discordNotifier.js'

export const deploysRouter = Router()

/**
 * POST /api/webhooks/deploy — Coolify deploy webhook
 * Called by Coolify when a deployment starts, succeeds, or fails.
 * Routes notification to the project's #deploys channel.
 */
deploysRouter.post('/deploy', async (req, res) => {
  try {
    const payload = req.body

    // Coolify sends different payloads depending on version
    // We handle the common fields
    const appUuid = payload.uuid || payload.resource_uuid || ''
    const status = payload.status || 'started'
    const appName = payload.name || payload.application_name || appUuid
    const commitSha = payload.commit || payload.git_commit_sha || ''

    // Map Coolify status to our status
    let deployStatus: 'started' | 'success' | 'failed' = 'started'
    if (['finished', 'success', 'running'].includes(status)) deployStatus = 'success'
    else if (['failed', 'error', 'cancelled'].includes(status)) deployStatus = 'failed'
    else deployStatus = 'started'

    console.log(`[Deploys] Webhook: ${appName} (${appUuid}) → ${deployStatus}`)

    // Find project by coolify UUID
    const { rows } = await pool.query(
      `SELECT p.*, bu.name as "businessUnit" 
       FROM projects p 
       LEFT JOIN business_units bu ON p.business_unit_id = bu.id
       WHERE p.coolify_frontend_uuid = $1 
          OR p.coolify_backend_uuid = $1 
          OR p.coolify_project_uuid = $1`,
      [appUuid]
    )

    const project = rows[0] || null

    // Determine which app (frontend/backend)
    let appLabel = appName
    if (project) {
      if (project.coolify_frontend_uuid === appUuid) appLabel = `${project.name} Frontend`
      else if (project.coolify_backend_uuid === appUuid) appLabel = `${project.name} Backend`
      else appLabel = project.name
    }

    // Post to Discord #deploys channel
    await discordNotifier.notifyDeploy(project, {
      app: appLabel,
      status: deployStatus,
      url: payload.url || payload.fqdn || undefined,
      commit: commitSha,
    })

    // Also log to quint-log
    await discordNotifier.notifyQuintLog(
      `Deploy ${deployStatus}: ${appLabel}`,
      commitSha ? `Commit: ${commitSha.substring(0, 7)}` : undefined
    )

    res.json({ ok: true })
  } catch (error: any) {
    console.error('[Deploys] Webhook error:', error.message)
    res.status(500).json({ error: error.message })
  }
})

/**
 * POST /api/webhooks/deploy/manual — Manual deploy notification
 * Call this from scripts or Quint to log a deploy event.
 */
deploysRouter.post('/deploy/manual', async (req, res) => {
  try {
    const { projectId, app, status, url, commit, duration } = req.body

    let project = null
    if (projectId) {
      const { rows } = await pool.query(
        `SELECT p.*, bu.name as "businessUnit" 
         FROM projects p 
         LEFT JOIN business_units bu ON p.business_unit_id = bu.id
         WHERE p.id = $1`,
        [projectId]
      )
      project = rows[0] || null
    }

    await discordNotifier.notifyDeploy(project, {
      app: app || 'Unknown',
      status: status || 'success',
      url,
      commit,
      duration,
    })

    res.json({ ok: true })
  } catch (error: any) {
    console.error('[Deploys] Manual notify error:', error.message)
    res.status(500).json({ error: error.message })
  }
})
