import { db } from '../db/index.js'
import { bugReports, projects, tasks } from '../db/schema.js'
import { eq } from 'drizzle-orm'
import { dmReporter, formatReportNumber, DM_MESSAGES } from './discordDm.js'

const QUINT_WEBHOOK_URL = process.env.QUINT_WEBHOOK_URL || ''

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
  const reportRef = formatReportNumber(updatedReportType, updated.reportNumber!)
  const dmMessage = DM_MESSAGES.approved(updatedReportType, reportRef)
  
  // Send DM (async, don't wait)
  dmReporter(updated.reporterDiscordId, dmMessage).catch(console.error)

  // Get project info
  const project = updated.projectId
    ? await db.query.projects.findFirst({ where: eq(projects.id, updated.projectId) })
    : null

  // Auto-create task from approved report
  const isBugReport = updatedReportType === 'bug'
  const taskTitle = isBugReport
    ? `🐛 ${reportRef}: ${updated.description.substring(0, 100)}`
    : `💡 ${reportRef}: ${updated.description.substring(0, 100)}`
  
  let taskDescription = `**${isBugReport ? 'Bug Report' : 'Feature Request'}** ${reportRef}\n\n`
  taskDescription += `**Beschrijving:**\n${updated.description}\n\n`
  if (updated.stepsToReproduce) {
    taskDescription += `**${isBugReport ? 'Stappen om te reproduceren' : 'Use Case'}:**\n${updated.stepsToReproduce}\n\n`
  }
  taskDescription += `**Melder:** ${updated.reporterDiscordName} (${updated.reporterEmail})\n`
  taskDescription += `**Discord Report:** ${reportRef}`

  try {
    const [newTask] = await (db.insert(tasks) as any).values({
      projectId: updated.projectId,
      title: taskTitle,
      description: taskDescription,
      status: 'backlog',
      priority: isBugReport ? 'high' : 'medium',
      isCodeTask: true,
    }).returning()

    // Link task to report
    await db.update(bugReports)
      .set({ taskId: newTask.id } as any)
      .where(eq(bugReports.id, updated.id))

    console.log(`[Reports] Created task ${newTask.id} from report ${reportRef}`)

    // Notify Quint
    await notifyQuintReport(updated, project, {
      description: updated.description,
      steps: updated.stepsToReproduce || '',
      email: updated.reporterEmail,
      project: project?.name || 'Unknown',
    }, updatedReportType)

    return { report: updated, task: newTask }
  } catch (e: any) {
    console.error('[Reports] Failed to create task from report:', e.message)
    throw new Error('Failed to create task from approved report')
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
  const reportRef = formatReportNumber(updatedReportType, updated.reportNumber!)
  const dmMessage = DM_MESSAGES.rejected(updatedReportType, reportRef)
  
  // Send DM (async, don't wait)
  dmReporter(updated.reporterDiscordId, dmMessage).catch(console.error)

  return updated
}

async function notifyQuintReport(report: any, project: any, fields: any, type: string) {
  if (!QUINT_WEBHOOK_URL) return
  try {
    await fetch(QUINT_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: type === 'feature' ? 'feature_request' : 'bug_report',
        reportId: report.id,
        project: project?.name || fields.project,
        projectId: project?.id,
        description: fields.description || report.description,
        stepsToReproduce: fields.steps || report.stepsToReproduce,
        reporterEmail: fields.email || report.reporterEmail,
        reporterDiscord: report.reporterDiscordName,
      }),
      signal: AbortSignal.timeout(5000),
    })
  } catch (e: any) {
    console.error('[Reports] Failed to notify Quint:', e.message)
  }
}