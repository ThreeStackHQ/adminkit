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
  
  taskUpdate: (type: 'bug' | 'feature', reportRef: string, newStatus: string) => 
    `📋 Update over je ${type === 'bug' ? 'bug report' : 'feature request'} ${reportRef}: status is nu '${newStatus}'`,
}