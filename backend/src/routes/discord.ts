import { Router } from 'express'
import { verifyKey } from 'discord-interactions'
import { db } from '../db/index.js'
import { bugReports, projects, users, supportCodes, tasks } from '../db/schema.js'
import { eq, and } from 'drizzle-orm'
import { dmReporter, formatReportNumber, DM_MESSAGES } from '../utils/discordDm.js'

const router = Router()

const DISCORD_PUBLIC_KEY = process.env.DISCORD_PUBLIC_KEY || ''
const QUINT_WEBHOOK_URL = process.env.QUINT_WEBHOOK_URL || ''

// ============================================
// Modal definitions
// ============================================

function buildModal(type: 'bug' | 'feature', projectId: string) {
  const isBug = type === 'bug'
  return {
    type: 9, // MODAL
    data: {
      custom_id: `${type}_report_modal_${projectId}`,
      title: isBug ? '🐛 Bug Report' : '💡 Feature Request',
      components: [
        {
          type: 1,
          components: [{
            type: 4,
            custom_id: 'email',
            label: 'E-mailadres',
            style: 1,
            placeholder: 'jouw@email.nl',
            required: true,
            max_length: 200,
          }]
        },
        {
          type: 1,
          components: [{
            type: 4,
            custom_id: 'description',
            label: isBug ? 'Beschrijving' : 'Wat wil je graag zien?',
            style: 2,
            placeholder: isBug ? 'Wat ging er mis?' : 'Beschrijf de gewenste feature...',
            required: true,
            max_length: 2000,
          }]
        },
        {
          type: 1,
          components: [{
            type: 4,
            custom_id: 'steps',
            label: isBug ? 'Stappen om te reproduceren (optioneel)' : 'Use case (optioneel)',
            style: 2,
            placeholder: isBug
              ? '1. Ga naar...\n2. Klik op...\n3. Zie fout...'
              : 'Waarom heb je deze feature nodig?',
            required: false,
            max_length: 2000,
          }]
        },
        {
          type: 1,
          components: [{
            type: 4,
            custom_id: 'support_code',
            label: 'Support Code',
            style: 1,
            placeholder: 'bijv. SCH-A7B3X9 (Settings → Support)',
            required: true,
            max_length: 20,
          }]
        },
      ]
    }
  }
}

// ============================================
// Support code verification
// ============================================

async function verifySupportCode(code: string): Promise<{
  valid: boolean
  projectId?: string
  projectName?: string
  email?: string
  userName?: string
  reason?: string
}> {
  if (!code) return { valid: false }

  const found = await db.query.supportCodes.findFirst({
    where: eq(supportCodes.code, code.toUpperCase().trim()),
    with: { project: true },
  })

  if (!found) return { valid: false, reason: 'Code niet gevonden' }
  if (new Date() > new Date(found.expiresAt)) return { valid: false, reason: 'Code verlopen' }
  if (!found.isMultiUse && found.usedAt) return { valid: false, reason: 'Code al gebruikt' }

  // Mark as used (single-use)
  if (!found.isMultiUse) {
    await (db.update(supportCodes) as any).set({ usedAt: new Date() }).where(eq(supportCodes.id, found.id))
  }

  return {
    valid: true,
    projectId: found.projectId,
    projectName: (found as any).project?.name || null,
    email: found.userEmail,
    userName: found.userName || undefined,
  }
}

// ============================================
// Interactions endpoint
// ============================================

router.post('/interactions', async (req, res) => {
  try {
    // Verify Discord signature
    const signature = req.headers['x-signature-ed25519'] as string
    const timestamp = req.headers['x-signature-timestamp'] as string
    const rawBody = (req as any).rawBody

    // Discord requires STRICT signature verification
    // It tests with both valid AND invalid signatures — we MUST reject bad ones
    if (signature && timestamp) {
      if (!DISCORD_PUBLIC_KEY || !rawBody) {
        console.error('[Discord] Missing public key or raw body for signature check')
        return res.status(401).send('Server misconfigured for signature verification')
      }
      try {
        const isValid = await verifyKey(rawBody, signature, timestamp, DISCORD_PUBLIC_KEY)
        if (!isValid) {
          console.error('[Discord] Signature verification FAILED — rejecting')
          return res.status(401).send('Invalid signature')
        }
        console.log('[Discord] Signature verified OK')
      } catch (err: any) {
        console.error('[Discord] Signature verification error:', err.message)
        return res.status(401).send('Signature verification error')
      }
    }

    const interaction = req.body

    // Type 1: PING
    if (interaction.type === 1) return res.json({ type: 1 })

    // Type 4: APPLICATION_COMMAND_AUTOCOMPLETE
    if (interaction.type === 4) {
      const focused = interaction.data.options?.find((o: any) => o.focused)
      if (focused?.name === 'project') {
        const query = (focused.value || '').toLowerCase()
        
        // Check if user is team member
        const discordUserId = interaction.member?.user?.id || interaction.user?.id
        const teamMember = await db.query.users.findFirst({
          where: eq(users.discordId, discordUserId)
        })
        
        // Get projects - filter by supportEnabled for non-team members
        let projectList
        if (teamMember) {
          projectList = await db.query.projects.findMany({
            where: eq(projects.status, 'active')
          })
        } else {
          projectList = await db.query.projects.findMany({
            where: and(eq(projects.status, 'active'), eq(projects.supportEnabled, true))
          })
        }
        
        // Filter by query and return max 25 choices
        const filtered = projectList
          .filter(p => p.name.toLowerCase().includes(query))
          .slice(0, 25)
          .map(p => ({ name: p.name, value: p.id })) // value = project UUID
        
        return res.json({ type: 8, data: { choices: filtered } })
      }
    }

    // Type 2: APPLICATION_COMMAND — show modal
    if (interaction.type === 2) {
      const name = interaction.data?.name
      const projectOption = interaction.data?.options?.find((o: any) => o.name === 'project')
      const projectId = projectOption?.value
      
      if (!projectId) {
        return res.json({
          type: 4,
          data: { content: '❌ Geen project geselecteerd.', flags: 64 }
        })
      }
      
      if (name === 'bug') return res.json(buildModal('bug', projectId))
      if (name === 'feature') return res.json(buildModal('feature', projectId))
    }

    // Type 5: MODAL_SUBMIT
    if (interaction.type === 5) {
      const customId = interaction.data?.custom_id
      const isBug = customId?.startsWith('bug_report_modal_')
      const isFeature = customId?.startsWith('feature_request_modal_')

      if (isBug || isFeature) {
        const type = isBug ? 'bug' : 'feature'
        const emoji = isBug ? '🐛' : '💡'
        const label = isBug ? 'Bug Report' : 'Feature Request'

        // Extract projectId from customId
        const projectId = customId.replace('bug_report_modal_', '').replace('feature_request_modal_', '')
        
        // Parse fields
        const fields: Record<string, string> = {}
        for (const row of interaction.data.components) {
          const comp = row.components[0]
          fields[comp.custom_id] = comp.value || ''
        }

        const discordUserId = interaction.member?.user?.id || interaction.user?.id
        const discordUserName = interaction.member?.user?.username || interaction.user?.username

        // Three-tier verification
        // 1. Team member?
        const teamMember = await db.query.users.findFirst({
          where: eq(users.discordId, discordUserId)
        })
        const isMember = !!teamMember

        // 2. Valid support code?
        let supportCodeResult = { valid: false } as Awaited<ReturnType<typeof verifySupportCode>>
        if (!isMember && fields.support_code) {
          supportCodeResult = await verifySupportCode(fields.support_code)
        }

        const isVerified = isMember || supportCodeResult.valid
        const status = isVerified ? 'approved' : 'pending_approval'

        // Resolve project (support code project takes priority, then selected project)
        let matchedProject: any = null
        if (supportCodeResult.valid && supportCodeResult.projectId) {
          matchedProject = await db.query.projects.findFirst({
            where: eq(projects.id, supportCodeResult.projectId),
          })
        }
        if (!matchedProject && projectId) {
          matchedProject = await db.query.projects.findFirst({
            where: eq(projects.id, projectId),
          })
        }

        // Create report
        const [report] = await db.insert(bugReports).values({
          type: type as any,
          projectId: matchedProject?.id || null,
          reporterDiscordId: discordUserId,
          reporterDiscordName: discordUserName,
          reporterEmail: fields.email,
          description: fields.description,
          stepsToReproduce: fields.steps || null,
          supportCode: fields.support_code || null,
          status: status as any,
        } as any).returning()

        // Build PUBLIC embed (no email, no support code — privacy)
        const reportRef = formatReportNumber(type, report.reportNumber!)
        const color = isVerified 
          ? (isBug ? 0x238636 : 0x3498db)
          : 0xf0883e
        const statusText = isMember
          ? '✅ Goedgekeurd (team member)'
          : supportCodeResult.valid
          ? '✅ Geverifieerd'
          : '⏳ Wacht op goedkeuring'

        const publicFields: any[] = [
          { name: 'Project', value: matchedProject?.name || 'Unknown', inline: true },
          { name: 'Status', value: statusText, inline: true },
          { name: 'Melder', value: `<@${discordUserId}>`, inline: true },
        ]

        if (fields.steps) {
          publicFields.push({
            name: isBug ? 'Stappen' : 'Use Case',
            value: fields.steps.substring(0, 500),
            inline: false,
          })
        }

        const publicEmbed: any = {
          title: `${emoji} ${label} ${reportRef}`,
          description: fields.description.substring(0, 500),
          color,
          fields: publicFields,
          footer: { text: isVerified
            ? `${label} — wordt getriaged door Quint`
            : `${label} — wacht op goedkeuring` },
          timestamp: new Date().toISOString(),
        }

        // Build EPHEMERAL confirmation for the submitter (includes private info)
        const privateEmbed: any = {
          title: `${emoji} ${label} ingediend!`,
          description: `Je ${isBug ? 'bug report' : 'feature request'} is ontvangen.\n\n📎 **Screenshot toevoegen?** Reply op het report bericht hieronder met je afbeelding(en).`,
          color: 0x238636,
          fields: [
            { name: 'Referentie', value: reportRef, inline: true },
            { name: 'Email', value: fields.email, inline: true },
            { name: 'Status', value: statusText, inline: true },
          ],
          footer: { text: 'Deze info is alleen voor jou zichtbaar' },
        }
        if (fields.support_code) {
          privateEmbed.fields.push({ name: 'Support Code', value: fields.support_code, inline: true })
        }
        if (!supportCodeResult.valid && fields.support_code && !isMember) {
          privateEmbed.fields.push({
            name: '⚠️ Support Code',
            value: supportCodeResult.reason || 'Ongeldig — je report wacht op goedkeuring',
            inline: true,
          })
        }

        // Notify Quint if approved
        if (isVerified) {
          await notifyQuintReport(report, matchedProject, {
            ...fields,
            project: matchedProject?.name || 'Unknown'
          }, type)
        }

        // Send ephemeral confirmation to the user
        // Then post public embed via follow-up
        const appId = process.env.DISCORD_APP_ID || ''
        const interactionToken = interaction.token

        // Schedule public follow-up (non-ephemeral) after responding
        const postPublicFollowup = async () => {
          try {
            const followupData: any = { embeds: [publicEmbed] }
            const components = []
            
            // Add approve/reject buttons for pending reports
            if (!isVerified) {
              components.push({
                type: 1,
                components: [
                  { type: 2, style: 3, label: 'Approve ✅', custom_id: `report_approve_${report.id}` },
                  { type: 2, style: 4, label: 'Reject ❌', custom_id: `report_reject_${report.id}` },
                ]
              })
            }
            
            // Add attachment button for all reports
            components.push({
              type: 1,
              components: [{
                type: 2, // button
                style: 2, // SECONDARY (grey)
                label: '📎 Screenshot toevoegen',
                custom_id: `report_attach_${report.id}`,
              }]
            })
            
            if (components.length > 0) {
              followupData.components = components
            }
            
            const resp = await fetch(`https://discord.com/api/v10/webhooks/${appId}/${interactionToken}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(followupData),
              signal: AbortSignal.timeout(5000),
            })
            
            const msg = await resp.json() as any
            if (msg.id) {
              // Store the message ID on the report for threading
              await db.update(bugReports)
                .set({ discordMessageId: msg.id } as any)
                .where(eq(bugReports.id, report.id))
            }
          } catch (e: any) {
            console.error('[Discord] Failed to post public follow-up:', e.message)
          }
        }

        // Fire follow-up after responding (don't await — respond first)
        setTimeout(postPublicFollowup, 500)

        // Respond with ephemeral confirmation (only submitter sees this)
        const responseData: any = { 
          embeds: [privateEmbed],
          flags: 64,  // EPHEMERAL
        }
        // No approve/reject buttons on ephemeral — those go on the public follow-up
        if (false) { // kept for reference
          responseData.components = [{
            type: 1,
            components: [
              { type: 2, style: 3, label: 'Approve ✅', custom_id: `report_approve_${report.id}` },
              { type: 2, style: 4, label: 'Reject ❌', custom_id: `report_reject_${report.id}` },
            ]
          }]
        }

        return res.json({ type: 4, data: responseData })
      }
    }

    // Type 3: MESSAGE_COMPONENT (button click)
    if (interaction.type === 3) {
      const customId = interaction.data?.custom_id
      const clickerUserId = interaction.member?.user?.id || interaction.user?.id

      const isApprove = customId?.startsWith('report_approve_')
      const isReject = customId?.startsWith('report_reject_')
      const isAttach = customId?.startsWith('report_attach_')

      if (isAttach) {
        const reportId = customId.replace('report_attach_', '')
        // Respond with ephemeral message instructing to reply
        return res.json({
          type: 4,
          data: {
            content: '📎 Upload je screenshot door te **replyen op het report bericht hierboven** met je afbeelding(en). De bot pikt ze automatisch op.',
            flags: 64, // EPHEMERAL
          }
        })
      }

      if (isApprove || isReject) {
        const reportId = customId.replace('report_approve_', '').replace('report_reject_', '')

        // Check if clicker is team member
        const clicker = await db.query.users.findFirst({
          where: eq(users.discordId, clickerUserId)
        })
        if (!clicker) {
          return res.json({
            type: 4,
            data: { content: '❌ Alleen team members kunnen reports beoordelen.', flags: 64 }
          })
        }

        const newStatus = isApprove ? 'approved' : 'rejected'
        const [updated] = await db.update(bugReports)
          .set({ status: newStatus as any, approvedBy: clickerUserId, updatedAt: new Date() } as any)
          .where(eq(bugReports.id, reportId))
          .returning()

        if (!updated) {
          return res.json({
            type: 4,
            data: { content: '❌ Report niet gevonden.', flags: 64 }
          })
        }

        // Send DM to reporter about status change
        const updatedReportType = (updated as any).type || 'bug'
        const reportRef = formatReportNumber(updatedReportType, updated.reportNumber!)
        const dmMessage = isApprove 
          ? DM_MESSAGES.approved(updatedReportType, reportRef)
          : DM_MESSAGES.rejected(updatedReportType, reportRef)
        
        // Send DM (async, don't wait)
        dmReporter(updated.reporterDiscordId, dmMessage).catch(console.error)

        if (isApprove && updated) {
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

            console.log(`[Discord] Created task ${newTask.id} from report ${reportRef}`)
          } catch (e: any) {
            console.error('[Discord] Failed to create task from report:', e.message)
          }

          await notifyQuintReport(updated, project, {
            description: updated.description,
            steps: updated.stepsToReproduce || '',
            email: updated.reporterEmail,
            project: project?.name || 'Unknown',
          }, updatedReportType)
        }

        const statusField = isApprove
          ? `✅ Goedgekeurd door <@${clickerUserId}>`
          : `❌ Afgewezen door <@${clickerUserId}>`
        const buttonReportType = (updated as any).type || 'bug'
        const color = isApprove 
          ? (buttonReportType === 'bug' ? 0x238636 : 0x3498db)
          : 0xda3633
        const footerText = isApprove ? 'Taak aangemaakt — wordt getriaged door Quint' : 'Afgewezen'

        return res.json({
          type: 7, // UPDATE_MESSAGE
          data: {
            embeds: [{
              ...interaction.message.embeds[0],
              color,
              fields: [
                ...(interaction.message.embeds[0]?.fields || []).filter((f: any) => f.name !== 'Status'),
                { name: 'Status', value: statusField, inline: true },
              ],
              footer: { text: footerText },
            }],
            components: [],
          }
        })
      }
    }

    return res.json({ type: 1 })

  } catch (error) {
    console.error('[Discord] Interaction error:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

// ============================================
// Notify Quint
// ============================================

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
    console.error('[Discord] Failed to notify Quint:', e.message)
  }
}

export { router as discordRouter }
