/**
 * Discord Notifier — automatic notifications for OpsHub mutations
 * Posts to project-specific Discord channels when tasks/epics change.
 * Uses reply threading to keep updates linked to original messages.
 */

const DISCORD_API = 'https://discord.com/api/v10'
const DISCORD_BOT_TOKEN = process.env.DISCORD_BOT_TOKEN || ''

// Fallback channels (global)
const GENERAL_CHANNEL = '1466684916665421949'

interface DiscordChannelIds {
  category?: string
  idea?: string
  prd?: string
  tasks?: string
  issues?: string
  deploys?: string
  notes?: string
}

async function postMessage(channelId: string, content: string, replyToMessageId?: string): Promise<string | null> {
  const body: any = { content }
  if (replyToMessageId) {
    body.message_reference = { message_id: replyToMessageId }
  }
  
  const res = await fetch(`${DISCORD_API}/channels/${channelId}/messages`, {
    method: 'POST',
    headers: {
      'Authorization': `Bot ${DISCORD_BOT_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  
  if (!res.ok) {
    console.error(`[DiscordNotifier] Failed to post: ${res.status}`)
    return null
  }
  
  const data = await res.json() as any
  return data.id  // Return message ID for future replies
}

// Get the right channel for a project
function getProjectChannel(project: any, channelType: keyof DiscordChannelIds): string {
  const channels = project.discordChannelIds as DiscordChannelIds | null
  if (channels && channels[channelType]) {
    return channels[channelType]!
  }
  return GENERAL_CHANNEL  // Fallback
}

// ---- Public API ----

export async function notifyTaskCreated(task: any, project: any): Promise<string | null> {
  if (!DISCORD_BOT_TOKEN) return null
  const channelId = getProjectChannel(project, 'tasks')
  const priority = task.priority ? ` (${task.priority})` : ''
  const assignee = task.assignee ? ` — assigned: ${task.assignee.name}` : ''
  const content = `📋 **Nieuwe taak:** ${task.title}${priority}${assignee}\nStatus: \`${task.status}\``
  return postMessage(channelId, content)
}

export async function notifyTaskUpdated(task: any, project: any, changes: Record<string, any>): Promise<string | null> {
  if (!DISCORD_BOT_TOKEN) return null
  const channelId = getProjectChannel(project, 'tasks')
  
  let content = ''
  if (changes.status === 'done' || changes.status === 'cancelled') {
    const emoji = changes.status === 'done' ? '✅' : '🚫'
    content = `${emoji} **${changes.status === 'done' ? 'Done' : 'Cancelled'}:** ${task.title}`
  } else if (changes.status) {
    const statusEmoji: Record<string, string> = {
      'todo': '📝', 'in_progress': '🔄', 'review': '👀', 'backlog': '📋'
    }
    content = `${statusEmoji[changes.status] || '🔄'} **${task.title}** → \`${changes.status}\``
  } else if (changes.assigneeId) {
    content = `👤 **${task.title}** assigned to ${task.assignee?.name || 'someone'}`
  } else {
    content = `📝 **${task.title}** updated`
  }
  
  // Reply to original message if we have the ID
  return postMessage(channelId, content, task.discordMessageId || undefined)
}

export async function notifyEpicCreated(epic: any, project: any): Promise<string | null> {
  if (!DISCORD_BOT_TOKEN) return null
  const channelId = getProjectChannel(project, 'tasks')
  const content = `📦 **Nieuwe epic:** ${epic.title}\n${epic.description || ''}`
  return postMessage(channelId, content)
}

export async function notifyEpicUpdated(epic: any, project: any, changes: Record<string, any>): Promise<string | null> {
  if (!DISCORD_BOT_TOKEN) return null
  const channelId = getProjectChannel(project, 'tasks')
  
  let content = ''
  if (changes.status === 'completed') {
    content = `🎉 **Epic voltooid:** ${epic.title}`
  } else if (changes.status) {
    content = `📦 **${epic.title}** → \`${changes.status}\``
  } else {
    content = `📦 **${epic.title}** updated`
  }
  
  return postMessage(channelId, content, epic.discordMessageId || undefined)
}

export async function notifyProjectCreated(project: any): Promise<string | null> {
  if (!DISCORD_BOT_TOKEN) return null
  const channelId = getProjectChannel(project, 'idea') || GENERAL_CHANNEL
  const bu = project.businessUnit || 'codevier'
  const content = `🚀 **Nieuw project:** ${project.name} [${bu}]\n${project.description || ''}`
  return postMessage(channelId, content)
}