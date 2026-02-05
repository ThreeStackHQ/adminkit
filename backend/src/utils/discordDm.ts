/**
 * Discord DM utility for sending direct messages to users
 */

const DISCORD_BOT_TOKEN = process.env.DISCORD_BOT_TOKEN || ''

/**
 * Send a direct message to a Discord user
 * @param discordUserId The Discord user ID to send the message to
 * @param message The message content to send
 */
export async function dmReporter(discordUserId: string, message: string): Promise<void> {
  if (!DISCORD_BOT_TOKEN) {
    console.warn('[discordDm] DISCORD_BOT_TOKEN not set, skipping DM')
    return
  }

  try {
    // Step 1: Create/get DM channel with the user
    const dmChannelResponse = await fetch('https://discord.com/api/v10/users/@me/channels', {
      method: 'POST',
      headers: {
        'Authorization': `Bot ${DISCORD_BOT_TOKEN}`,
        'Content-Type': 'application/json',
        'User-Agent': 'DiscordBot (CodeVierOpsHub, 1.0.0)',
      },
      body: JSON.stringify({
        recipient_id: discordUserId,
      }),
    })

    if (!dmChannelResponse.ok) {
      const errorText = await dmChannelResponse.text()
      throw new Error(`Failed to create DM channel: ${dmChannelResponse.status} ${dmChannelResponse.statusText} - ${errorText}`)
    }

    const dmChannel = await dmChannelResponse.json() as { id: string }

    // Step 2: Send message to the DM channel
    const messageResponse = await fetch(`https://discord.com/api/v10/channels/${dmChannel.id}/messages`, {
      method: 'POST',
      headers: {
        'Authorization': `Bot ${DISCORD_BOT_TOKEN}`,
        'Content-Type': 'application/json',
        'User-Agent': 'DiscordBot (CodeVierOpsHub, 1.0.0)',
      },
      body: JSON.stringify({
        content: message,
      }),
    })

    if (!messageResponse.ok) {
      const errorText = await messageResponse.text()
      throw new Error(`Failed to send DM: ${messageResponse.status} ${messageResponse.statusText} - ${errorText}`)
    }

    console.log(`[discordDm] Successfully sent DM to user ${discordUserId}`)

  } catch (error: any) {
    console.error(`[discordDm] Failed to send DM to user ${discordUserId}:`, error.message)
    // Don't throw - DM failures shouldn't break the main flow
  }
}

/**
 * Format a report number with prefix (BUG-001, FEAT-042)
 * @param type The report type ('bug' or 'feature')
 * @param number The report number
 * @returns Formatted report reference (e.g., "BUG-001")
 */
export function formatReportNumber(type: 'bug' | 'feature', number: number): string {
  const prefix = type === 'bug' ? 'BUG' : 'FEAT'
  const paddedNumber = number.toString().padStart(3, '0')
  return `${prefix}-${paddedNumber}`
}

/**
 * Generate standard DM messages for report status changes
 */
export const DM_MESSAGES = {
  approved: (type: 'bug' | 'feature', reportRef: string) => 
    `✅ Je ${type === 'bug' ? 'bug report' : 'feature request'} ${reportRef} is goedgekeurd! Ons team gaat ermee aan de slag.`,
  
  rejected: (type: 'bug' | 'feature', reportRef: string) => 
    `❌ Je ${type === 'bug' ? 'bug report' : 'feature request'} ${reportRef} is helaas afgewezen. Als je vragen hebt, neem contact op met het team.`,
  
  taskUpdate: (type: 'bug' | 'feature', reportRef: string, newStatus: string) => {
    const statusEmoji: Record<string, string> = {
      'backlog': '📋',
      'todo': '📝',
      'in_progress': '🔧',
      'review': '👀',
      'done': '✅',
      'cancelled': '🚫',
    }
    const emoji = statusEmoji[newStatus] || '📋'
    const statusNL: Record<string, string> = {
      'backlog': 'backlog',
      'todo': 'to do',
      'in_progress': 'in behandeling',
      'review': 'in review',
      'done': 'opgelost',
      'cancelled': 'geannuleerd',
    }
    const label = statusNL[newStatus] || newStatus
    return `${emoji} Update over je ${type === 'bug' ? 'bug report' : 'feature request'} **${reportRef}**: status is nu **${label}**`
  },
}

/**
 * Status colors for Discord embeds
 */
const STATUS_COLORS: Record<string, number> = {
  'backlog': 0x586069,
  'todo': 0x0366d6,
  'in_progress': 0xf0883e,
  'review': 0x8957e5,
  'done': 0x238636,
  'cancelled': 0xda3633,
}

/**
 * Update the public Discord embed for a bug report when its linked task status changes
 */
export async function updateReportEmbed(report: {
  discordMessageId: string | null
  type: string
  reportNumber: number
  displayId?: string | null
  description: string
  reporterDiscordId: string
  reporterDiscordName: string | null
}, taskStatus: string): Promise<void> {
  if (!DISCORD_BOT_TOKEN || !report.discordMessageId) return

  const reportType = report.type as 'bug' | 'feature'
  const isBug = reportType === 'bug'
  const channelId = isBug ? '1466751092086931551' : '1466751093907394742'
  const reportRef = report.displayId || formatReportNumber(reportType, report.reportNumber)
  const emoji = isBug ? '🐛' : '💡'
  const label = isBug ? 'Bug Report' : 'Feature Request'

  const statusNL: Record<string, string> = {
    'backlog': '📋 Backlog',
    'todo': '📝 To Do',
    'in_progress': '🔧 In behandeling',
    'review': '👀 In review',
    'done': '✅ Opgelost',
    'cancelled': '🚫 Geannuleerd',
  }
  const statusText = statusNL[taskStatus] || taskStatus
  const color = STATUS_COLORS[taskStatus] || 0x586069

  try {
    // Fetch current message to preserve existing fields
    const getMsgRes = await fetch(
      `https://discord.com/api/v10/channels/${channelId}/messages/${report.discordMessageId}`,
      {
        headers: {
          'Authorization': `Bot ${DISCORD_BOT_TOKEN}`,
          'User-Agent': 'DiscordBot (CodeVierOpsHub, 1.0.0)',
        },
      }
    )

    if (!getMsgRes.ok) {
      console.error(`[discordDm] Failed to fetch report message: ${getMsgRes.status}`)
      return
    }

    const existingMsg = await getMsgRes.json() as { embeds: any[] }
    const existingEmbed = existingMsg.embeds?.[0] || {}

    // Update the embed with new status
    const updatedFields = (existingEmbed.fields || [])
      .filter((f: any) => f.name !== 'Status' && f.name !== 'Taak Status')
    updatedFields.push({ name: 'Taak Status', value: statusText, inline: true })

    const updatedEmbed = {
      ...existingEmbed,
      color,
      fields: updatedFields,
      footer: { text: taskStatus === 'done' ? 'Opgelost ✅' : `${label} — ${statusText}` },
    }

    // Update the message
    const updateRes = await fetch(
      `https://discord.com/api/v10/channels/${channelId}/messages/${report.discordMessageId}`,
      {
        method: 'PATCH',
        headers: {
          'Authorization': `Bot ${DISCORD_BOT_TOKEN}`,
          'Content-Type': 'application/json',
          'User-Agent': 'DiscordBot (CodeVierOpsHub, 1.0.0)',
        },
        body: JSON.stringify({
          embeds: [updatedEmbed],
          // Keep components (buttons) only if still pending — remove if resolved
          components: ['done', 'cancelled'].includes(taskStatus) ? [] : undefined,
        }),
      }
    )

    if (!updateRes.ok) {
      const errorText = await updateRes.text()
      console.error(`[discordDm] Failed to update report embed: ${updateRes.status} - ${errorText}`)
    } else {
      console.log(`[discordDm] Updated Discord embed for ${reportRef} → ${taskStatus}`)
    }
  } catch (error: any) {
    console.error(`[discordDm] Error updating report embed:`, error.message)
  }
}

/**
 * Update the Discord embed when a report is approved/rejected from the web platform.
 * Mirrors the type 7 UPDATE_MESSAGE behavior from the Discord button-click handler,
 * but uses the Bot API PATCH since we're not in an interaction context.
 */
export async function updateReportApprovalEmbed(report: {
  discordMessageId: string | null
  discordChannelId: string | null
  type: string
  reportNumber: number
  displayId?: string | null
}, action: 'approved' | 'rejected', approverId: string): Promise<void> {
  if (!DISCORD_BOT_TOKEN || !report.discordMessageId || !report.discordChannelId) {
    console.warn('[discordDm] Cannot update approval embed — missing bot token, message ID, or channel ID')
    return
  }

  const channelId = report.discordChannelId
  const messageId = report.discordMessageId
  const reportType = report.type as 'bug' | 'feature'
  const isApproved = action === 'approved'

  // Match the exact same styling as the Discord button-click handler (type 7 response)
  const color = isApproved
    ? (reportType === 'bug' ? 0x238636 : 0x3498db)  // green for bugs, blue for features
    : 0xda3633  // red for rejected

  // For Discord user IDs, use mention format; for web-user fallback, use plain text
  const approverLabel = approverId && approverId !== 'web-user'
    ? `<@${approverId}>`
    : 'een team member (via web)'

  const statusField = isApproved
    ? `✅ Goedgekeurd door ${approverLabel}`
    : `❌ Afgewezen door ${approverLabel}`

  const footerText = isApproved
    ? 'Taak aangemaakt — wordt getriaged door Quint'
    : 'Afgewezen'

  try {
    // Fetch the existing message to preserve embed fields
    const getMsgRes = await fetch(
      `https://discord.com/api/v10/channels/${channelId}/messages/${messageId}`,
      {
        headers: {
          'Authorization': `Bot ${DISCORD_BOT_TOKEN}`,
          'User-Agent': 'DiscordBot (CodeVierOpsHub, 1.0.0)',
        },
        signal: AbortSignal.timeout(5000),
      }
    )

    if (!getMsgRes.ok) {
      console.error(`[discordDm] Failed to fetch report message for approval update: ${getMsgRes.status}`)
      return
    }

    const existingMsg = await getMsgRes.json() as { embeds: any[] }
    const existingEmbed = existingMsg.embeds?.[0] || {}

    // Replace the Status field, keep everything else (same logic as button handler)
    const updatedFields = (existingEmbed.fields || [])
      .filter((f: any) => f.name !== 'Status')
    updatedFields.push({ name: 'Status', value: statusField, inline: true })

    const updatedEmbed = {
      ...existingEmbed,
      color,
      fields: updatedFields,
      footer: { text: footerText },
    }

    // PATCH the message: update embed + remove all buttons
    const updateRes = await fetch(
      `https://discord.com/api/v10/channels/${channelId}/messages/${messageId}`,
      {
        method: 'PATCH',
        headers: {
          'Authorization': `Bot ${DISCORD_BOT_TOKEN}`,
          'Content-Type': 'application/json',
          'User-Agent': 'DiscordBot (CodeVierOpsHub, 1.0.0)',
        },
        body: JSON.stringify({
          embeds: [updatedEmbed],
          components: [],  // Remove approve/reject buttons
        }),
        signal: AbortSignal.timeout(5000),
      }
    )

    if (!updateRes.ok) {
      const errorText = await updateRes.text()
      console.error(`[discordDm] Failed to update approval embed: ${updateRes.status} - ${errorText}`)
    } else {
      const reportRef = report.displayId || formatReportNumber(reportType, report.reportNumber)
      console.log(`[discordDm] Updated Discord embed for ${reportRef} → ${action}`)
    }
  } catch (error: any) {
    console.error(`[discordDm] Error updating approval embed:`, error.message)
  }
}
