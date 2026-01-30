import { Router } from 'express'
import { verifyKey } from 'discord-interactions'
import { db } from '../db/index.js'
import { bugReports, projects, users } from '../db/schema.js'
import { eq } from 'drizzle-orm'

const router = Router()

// Environment variables
const DISCORD_BOT_TOKEN = process.env.DISCORD_BOT_TOKEN || ''
const DISCORD_PUBLIC_KEY = process.env.DISCORD_PUBLIC_KEY || ''
const DISCORD_APP_ID = process.env.DISCORD_APP_ID || ''
const QUINT_WEBHOOK_URL = process.env.QUINT_WEBHOOK_URL || ''

// Discord interactions endpoint
router.post('/interactions', async (req, res) => {
  try {
    // Verify Discord signature
    const signature = req.headers['x-signature-ed25519'] as string
    const timestamp = req.headers['x-signature-timestamp'] as string
    const rawBody = (req as any).rawBody

    if (DISCORD_PUBLIC_KEY && rawBody) {
      const isValid = verifyKey(rawBody, signature, timestamp, DISCORD_PUBLIC_KEY)
      if (!isValid) {
        return res.status(401).send('Invalid signature')
      }
    }

    const interaction = req.body

    // Type 1: PING (Discord verification)
    if (interaction.type === 1) {
      return res.json({ type: 1 })
    }

    // Type 2: APPLICATION_COMMAND (slash command invoked)
    if (interaction.type === 2 && interaction.data?.name === 'bug') {
      // Show modal form
      return res.json({
        type: 9, // MODAL
        data: {
          custom_id: 'bug_report_modal',
          title: '🐛 Bug Report',
          components: [
            {
              type: 1, // Action Row
              components: [{
                type: 4, // TextInput
                custom_id: 'project',
                label: 'Project',
                style: 1, // Short
                placeholder: 'bijv. Schedular, OpsHub, PlaylistVault',
                required: true,
                max_length: 100,
              }]
            },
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
                label: 'Beschrijving',
                style: 2, // Paragraph
                placeholder: 'Wat ging er mis?',
                required: true,
                max_length: 2000,
              }]
            },
            {
              type: 1,
              components: [{
                type: 4,
                custom_id: 'steps',
                label: 'Stappen om te reproduceren (optioneel)',
                style: 2,
                placeholder: '1. Ga naar...\n2. Klik op...\n3. Zie fout...',
                required: false,
                max_length: 2000,
              }]
            },
          ]
        }
      })
    }

    // Type 5: MODAL_SUBMIT
    if (interaction.type === 5 && interaction.data?.custom_id === 'bug_report_modal') {
      // Parse form fields
      const fields = interaction.data.components.reduce((acc: any, row: any) => {
        const comp = row.components[0]
        acc[comp.custom_id] = comp.value
        return acc
      }, {})

      const discordUserId = interaction.member?.user?.id || interaction.user?.id
      const discordUserName = interaction.member?.user?.username || interaction.user?.username

      // Find matching project (fuzzy match)
      const projectInput = String(fields.project || '')
      const allProjects = await db.query.projects.findMany()
      const matchedProject = allProjects.find(p => 
        String(p.name).toLowerCase().includes(projectInput.toLowerCase()) ||
        projectInput.toLowerCase().includes(String(p.name).toLowerCase())
      )

      // Check if user is a CodeVier team member
      const teamMember = await db.query.users.findFirst({
        where: eq(users.discordId, discordUserId)
      })

      const isMember = !!teamMember
      const status = isMember ? 'approved' : 'pending_approval'

      // Create bug report
      const [report] = await db.insert(bugReports).values({
        projectId: matchedProject?.id || null,
        reporterDiscordId: discordUserId,
        reporterDiscordName: discordUserName,
        reporterEmail: fields.email as string,
        description: fields.description as string,
        stepsToReproduce: (fields.steps as string) || null,
        status: status as any,
      } as any).returning()

      if (isMember) {
        // Auto-approved for team members — notify Quint for triage
        await notifyQuintBugReport(report, matchedProject, fields)
        
        return res.json({
          type: 4, // CHANNEL_MESSAGE_WITH_SOURCE
          data: {
            embeds: [{
              title: `🐛 Bug Report #${report.id}`,
              description: fields.description,
              color: 0x238636, // green = approved
              fields: [
                { name: 'Project', value: matchedProject?.name || fields.project, inline: true },
                { name: 'Status', value: '✅ Goedgekeurd (team member)', inline: true },
                { name: 'Melder', value: `<@${discordUserId}>`, inline: true },
              ],
              footer: { text: `Bug #${report.id} — wordt getriaged door Quint` },
              timestamp: new Date().toISOString(),
            }],
          }
        })
      } else {
        // Non-member — needs approval
        return res.json({
          type: 4,
          data: {
            embeds: [{
              title: `🐛 Bug Report #${report.id} — Approval Required`,
              description: fields.description,
              color: 0xf0883e, // orange = pending
              fields: [
                { name: 'Project', value: matchedProject?.name || fields.project, inline: true },
                { name: 'Email', value: fields.email, inline: true },
                { name: 'Melder', value: `${discordUserName} (extern)`, inline: true },
              ],
              footer: { text: `Bug #${report.id} — wacht op goedkeuring` },
              timestamp: new Date().toISOString(),
            }],
            components: [{
              type: 1, // Action Row
              components: [
                {
                  type: 2, // Button
                  style: 3, // SUCCESS (green)
                  label: 'Approve ✅',
                  custom_id: `bug_approve_${report.id}`,
                },
                {
                  type: 2,
                  style: 4, // DANGER (red)
                  label: 'Reject ❌',
                  custom_id: `bug_reject_${report.id}`,
                }
              ]
            }]
          }
        })
      }
    }

    // Type 3: MESSAGE_COMPONENT (button click)
    if (interaction.type === 3) {
      const customId = interaction.data?.custom_id
      const clickerUserId = interaction.member?.user?.id || interaction.user?.id
      
      if (customId?.startsWith('bug_approve_')) {
        const reportId = customId.replace('bug_approve_', '')
        
        // Check if clicker is a team member
        const clicker = await db.query.users.findFirst({
          where: eq(users.discordId, clickerUserId)
        })
        
        if (!clicker) {
          return res.json({
            type: 4,
            data: { content: '❌ Alleen team members kunnen bug reports goedkeuren.', flags: 64 }
          })
        }
        
        // Update bug report to approved
        const [updated] = await db.update(bugReports)
          .set({ 
            status: 'approved' as any, 
            approvedBy: clickerUserId, 
            updatedAt: new Date() 
          } as any)
          .where(eq(bugReports.id, reportId))
          .returning()
        
        if (updated) {
          const project = updated.projectId 
            ? await db.query.projects.findFirst({ 
                where: eq(projects.id, updated.projectId) 
              })
            : null
            
          await notifyQuintBugReport(updated, project, {
            description: updated.description,
            steps: updated.stepsToReproduce,
            email: updated.reporterEmail,
            project: project?.name || 'Unknown',
          })
        }
        
        // Update the original message (remove buttons, update color)
        return res.json({
          type: 7, // UPDATE_MESSAGE
          data: {
            embeds: [{
              ...interaction.message.embeds[0],
              color: 0x238636, // green
              fields: [
                ...(interaction.message.embeds[0]?.fields || []).filter((f: any) => f.name !== 'Status'),
                { name: 'Status', value: `✅ Goedgekeurd door <@${clickerUserId}>`, inline: true },
              ],
              footer: { text: `Bug #${reportId} — wordt getriaged door Quint` },
            }],
            components: [], // Remove buttons
          }
        })
      }
      
      if (customId?.startsWith('bug_reject_')) {
        const reportId = customId.replace('bug_reject_', '')
        
        const clicker = await db.query.users.findFirst({
          where: eq(users.discordId, clickerUserId)
        })
        
        if (!clicker) {
          return res.json({
            type: 4,
            data: { content: '❌ Alleen team members kunnen bug reports afwijzen.', flags: 64 }
          })
        }
        
        await db.update(bugReports)
          .set({ 
            status: 'rejected' as any, 
            approvedBy: clickerUserId, 
            updatedAt: new Date() 
          } as any)
          .where(eq(bugReports.id, reportId))
        
        return res.json({
          type: 7,
          data: {
            embeds: [{
              ...interaction.message.embeds[0],
              color: 0xda3633, // red
              fields: [
                ...(interaction.message.embeds[0]?.fields || []).filter((f: any) => f.name !== 'Status'),
                { name: 'Status', value: `❌ Afgewezen door <@${clickerUserId}>`, inline: true },
              ],
              footer: { text: `Bug #${reportId} — afgewezen` },
            }],
            components: [],
          }
        })
      }
    }

    // Default response for unhandled interactions
    return res.json({ type: 1 })

  } catch (error) {
    console.error('[Discord] Interaction error:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

// Notify Quint about approved bug report
async function notifyQuintBugReport(report: any, project: any, fields: any) {
  if (!QUINT_WEBHOOK_URL) {
    console.log('[Discord] No Quint webhook URL configured, skipping notification')
    return
  }

  try {
    await fetch(QUINT_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'bug_report',
        bugId: report.id,
        project: project?.name || fields.project,
        projectId: project?.id,
        description: fields.description || report.description,
        stepsToReproduce: fields.steps || report.stepsToReproduce,
        reporterEmail: fields.email || report.reporterEmail,
        reporterDiscord: report.reporterDiscordName,
        isMember: report.status === 'approved',
      }),
      signal: AbortSignal.timeout(5000),
    })
    
    console.log(`[Discord] Notified Quint about bug report #${report.id}`)
  } catch (e: any) {
    console.error('[Discord] Failed to notify Quint:', e.message)
  }
}

export { router as discordRouter }