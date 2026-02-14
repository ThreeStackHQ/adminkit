import { db } from '../db/index.js'
import { bugReports, projects, tasks } from '../db/schema.js'
import { eq } from 'drizzle-orm'
import { dmReporter, formatReportNumber, DM_MESSAGES, updateReportApprovalEmbed } from './discordDm.js'
import * as discordNotifier from '../services/discordNotifier.js'
import * as settings from '../services/platformSettingsService.js'

export async function approveReport(reportId: string, approverId: string) {
  // Update report status
  const [updated] = await db.update(bugReports)
    .set({ 
      status: 'approved' as any, 
      approvedBy: approverId, 
      updatedAt: new Date() 
    } as any)
    .where(eq(bugReports.id, reportId))
    .returning()

  if (!updated) {
    throw new Error('Report not found')
  }

  // Send DM to reporter about approval
  const updatedReportType = (updated as any).type || 'bug'
  const reportRef = (updated as any).displayId || formatReportNumber(updatedReportType, updated.reportNumber!)
  const dmMessage = DM_MESSAGES.approved(updatedReportType, reportRef)
  
  // Send DM (async, don't wait)
  dmReporter(updated.reporterDiscordId, dmMessage).catch(console.error)

  // Update the original Discord embed (remove buttons, show approved status)
  // This syncs the web platform approval back to the Discord message
  updateReportApprovalEmbed({
    discordMessageId: (updated as any).discordMessageId,
    discordChannelId: (updated as any).discordChannelId,
    type: updatedReportType,
    reportNumber: updated.reportNumber!,
    displayId: (updated as any).displayId,
  }, 'approved', approverId).catch(console.error)

  // Get project info
  const project = updated.projectId
    ? await db.query.projects.findFirst({ where: eq(projects.id, updated.projectId) })
    : null

  // Post to project #issues channel
  discordNotifier.notifyBugReportApproved(updated, project).catch(console.error)

  // Notify Quint to analyze the report and create a proper task
  // Quint will analyze the description, screenshots, and create a well-written task
  const attachments = (updated as any).attachments || []
  
  try {
    await notifyQuintReport(updated, project, {
      description: updated.description,
      steps: updated.stepsToReproduce || '',
      email: updated.reporterEmail,
      project: project?.name || 'Unknown',
      attachments: attachments,
    }, updatedReportType)

    console.log(`[Reports] Notified Quint for report ${reportRef} — Quint will create the task`)
    return { report: updated, task: null }
  } catch (e: any) {
    console.error('[Reports] Failed to notify Quint:', e.message)
    // Don't throw — report is still approved even if Quint notification fails
    return { report: updated, task: null }
  }
}

export async function rejectReport(reportId: string, rejecterId: string, reason?: string) {
  // Update report status
  const [updated] = await db.update(bugReports)
    .set({ 
      status: 'rejected' as any, 
      approvedBy: rejecterId, 
      updatedAt: new Date() 
    } as any)
    .where(eq(bugReports.id, reportId))
    .returning()

  if (!updated) {
    throw new Error('Report not found')
  }

  // Send DM to reporter about rejection
  const updatedReportType = (updated as any).type || 'bug'
  const reportRef = (updated as any).displayId || formatReportNumber(updatedReportType, updated.reportNumber!)
  const dmMessage = DM_MESSAGES.rejected(updatedReportType, reportRef)
  
  // Send DM (async, don't wait)
  dmReporter(updated.reporterDiscordId, dmMessage).catch(console.error)

  // Update the original Discord embed (remove buttons, show rejected status)
  updateReportApprovalEmbed({
    discordMessageId: (updated as any).discordMessageId,
    discordChannelId: (updated as any).discordChannelId,
    type: updatedReportType,
    reportNumber: updated.reportNumber!,
    displayId: (updated as any).displayId,
  }, 'rejected', rejecterId).catch(console.error)

  return updated
}

async function notifyQuintReport(report: any, project: any, fields: any, type: string) {
  const QUINT_WEBHOOK_URL = await settings.get('QUINT_WEBHOOK_URL') || ''
  if (!QUINT_WEBHOOK_URL) {
    console.warn('[Reports] QUINT_WEBHOOK_URL not set — skipping Quint notification')
    return
  }
  const QUINT_WEBHOOK_TOKEN = await settings.get('QUINT_WEBHOOK_TOKEN') || ''

  const reportRef = report.displayId || formatReportNumber(type as 'bug' | 'feature', report.reportNumber)
  const reportType = type === 'feature' ? 'Feature Request' : 'Bug Report'
  const projectName = project?.name || fields.project || 'Unknown'
  const description = fields.description || report.description || '(geen beschrijving)'
  const steps = fields.steps || report.stepsToReproduce || ''
  const reporter = report.reporterDiscordName || fields.email || 'onbekend'
  const attachmentList = fields.attachments || []

  // Build a human-readable message for Quint to process
  const parts = [
    `📋 **Approved ${reportType}: ${reportRef}**`,
    ``,
    `**Project:** ${projectName}${project?.id ? ` (ID: ${project.id})` : ''}`,
    `**Melder:** ${reporter}`,
    `**Type:** ${type}`,
    ``,
    `**Beschrijving:**`,
    description,
  ]

  if (steps) {
    parts.push(``, `**Stappen om te reproduceren:**`, steps)
  }

  if (attachmentList.length > 0) {
    parts.push(``, `**Bijlagen:** ${attachmentList.length} bestand(en)`)
  }

  parts.push(
    ``,
    `---`,
    `**Actie:** Maak een taak aan in OpsHub voor dit report.`,
    `- Gebruik de beschrijving hierboven om een duidelijke taak-titel en beschrijving te schrijven`,
    `- Koppel de taak aan project "${projectName}"${project?.id ? ` (projectId: ${project.id})` : ''}`,
    `- Zet de juiste prioriteit op basis van de inhoud`,
    `- Report ID: ${report.id}`,
  )

  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (QUINT_WEBHOOK_TOKEN) {
    headers['Authorization'] = `Bearer ${QUINT_WEBHOOK_TOKEN}`
  }

  try {
    const resp = await fetch(QUINT_WEBHOOK_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message: parts.join('\n'),
        name: 'OpsHub Report',
        sessionKey: `hook:opshub:report-${report.id}`,
        deliver: false,
        timeoutSeconds: 60,
      }),
      signal: AbortSignal.timeout(10000),
    })

    if (!resp.ok) {
      const body = await resp.text().catch(() => '')
      console.error(`[Reports] Quint webhook returned ${resp.status}: ${body}`)
    } else {
      console.log(`[Reports] Quint webhook accepted for ${reportRef}`)
    }
  } catch (e: any) {
    console.error('[Reports] Failed to notify Quint:', e.message)
  }
}