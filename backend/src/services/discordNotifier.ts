/**
 * Discord Notifier — automatic notifications for OpsHub mutations
 * Posts rich embeds to project-specific Discord channels.
 * Uses reply threading to keep updates linked to original messages.
 * Auto-provisions Discord channels for projects that don't have them yet.
 */
import pool from '../db.js'

const DISCORD_API = 'https://discord.com/api/v10'
const DISCORD_BOT_TOKEN = process.env.DISCORD_BOT_TOKEN || ''
const GUILD_ID = '1466680539330248756'

// Fallback channels (global)
const GENERAL_CHANNEL = '1466684916665421949'

// Track in-flight provisioning to avoid duplicates
const provisioningInProgress = new Set<string>()

// Colors
const COLORS = {
  created: 0x238636,   // green
  updated: 0xf0883e,   // orange
  done: 0x8957e5,      // purple
  cancelled: 0xda3633, // red
  info: 0x3498db,      // blue
  epic: 0xe67e22,      // dark orange
}

interface DiscordChannelIds {
  category?: string
  idea?: string
  prd?: string
  tasks?: string
  issues?: string
  deploys?: string
  notes?: string
}

interface EmbedOptions {
  title: string
  description?: string
  color: number
  footer?: string
  fields?: Array<{ name: string; value: string; inline?: boolean }>
  replyTo?: string
}

async function postEmbed(channelId: string, embed: EmbedOptions): Promise<string | null> {
  if (!DISCORD_BOT_TOKEN) return null

  const body: any = {
    embeds: [{
      title: embed.title,
      description: embed.description || undefined,
      color: embed.color,
      footer: embed.footer ? { text: embed.footer } : undefined,
      fields: embed.fields || undefined,
      timestamp: new Date().toISOString(),
    }],
  }
  
  if (embed.replyTo) {
    body.message_reference = { message_id: embed.replyTo }
  }
  
  try {
    const res = await fetch(`${DISCORD_API}/channels/${channelId}/messages`, {
      method: 'POST',
      headers: {
        'Authorization': `Bot ${DISCORD_BOT_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    })
    
    if (!res.ok) {
      const err = await res.text()
      console.error(`[DiscordNotifier] Failed to post to ${channelId}: ${res.status} ${err}`)
      return null
    }
    
    const data = await res.json() as any
    console.log(`[DiscordNotifier] Posted to ${channelId} (msg: ${data.id})`)
    return data.id
  } catch (error: any) {
    console.error(`[DiscordNotifier] Error:`, error.message)
    return null
  }
}

// Get the right channel for a project — auto-provisions if missing
async function getProjectChannelAsync(project: any, channelType: keyof DiscordChannelIds): Promise<string> {
  const channels = project?.discordChannelIds as DiscordChannelIds | null
  if (channels && channels[channelType]) {
    return channels[channelType]!
  }

  // No channels yet — try to auto-provision
  if (project?.id && !provisioningInProgress.has(project.id)) {
    const newChannels = await provisionProjectChannels(project)
    if (newChannels && newChannels[channelType]) {
      // Update the project object in-memory too
      project.discordChannelIds = newChannels
      return newChannels[channelType]!
    }
  }

  return GENERAL_CHANNEL
}

// Synchronous fallback for existing code
function getProjectChannel(project: any, channelType: keyof DiscordChannelIds): string {
  const channels = project?.discordChannelIds as DiscordChannelIds | null
  if (channels && channels[channelType]) {
    return channels[channelType]!
  }
  return GENERAL_CHANNEL
}

/**
 * Auto-provision Discord channels for a project.
 * Creates a category + 6 sub-channels and stores the IDs in the DB.
 */
async function provisionProjectChannels(project: any): Promise<DiscordChannelIds | null> {
  if (!DISCORD_BOT_TOKEN || !project?.id) return null
  const projectId = project.id as string

  provisioningInProgress.add(projectId)
  try {
    const buPrefix = getBuPrefix(project)
    const categoryName = `[${buPrefix}] ${project.name}`

    console.log(`[DiscordNotifier] Auto-provisioning channels for: ${categoryName}`)

    // 1. Create category
    const catRes = await fetch(`${DISCORD_API}/guilds/${GUILD_ID}/channels`, {
      method: 'POST',
      headers: { 'Authorization': `Bot ${DISCORD_BOT_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: categoryName, type: 4 }),
      signal: AbortSignal.timeout(10000),
    })
    if (!catRes.ok) {
      console.error(`[DiscordNotifier] Failed to create category: ${catRes.status}`)
      return null
    }
    const cat = await catRes.json() as any
    const categoryId = cat.id

    // 2. Create sub-channels
    const channelNames = ['idea', 'prd', 'tasks', 'issues', 'deploys', 'notes'] as const
    const channelIds: DiscordChannelIds = { category: categoryId }

    for (const name of channelNames) {
      const chRes = await fetch(`${DISCORD_API}/guilds/${GUILD_ID}/channels`, {
        method: 'POST',
        headers: { 'Authorization': `Bot ${DISCORD_BOT_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, type: 0, parent_id: categoryId }),
        signal: AbortSignal.timeout(10000),
      })
      if (chRes.ok) {
        const ch = await chRes.json() as any
        channelIds[name] = ch.id
        console.log(`[DiscordNotifier]   ✅ #${name} (${ch.id})`)
      }
      // Small delay to avoid rate limits
      await new Promise(r => setTimeout(r, 300))
    }

    // 3. Store in DB
    await pool.query(
      `UPDATE projects SET discord_channel_ids = $1 WHERE id = $2`,
      [JSON.stringify(channelIds), projectId]
    )
    console.log(`[DiscordNotifier] ✅ Channels provisioned and saved for ${project.name}`)

    // 4. Post welcome message in #idea
    if (channelIds.idea) {
      await postEmbed(channelIds.idea, {
        title: `🚀 Project: ${project.name}`,
        description: `Dit kanaal is voor brainstorm en ideeën rondom ${project.name}.\n\nGebruik de andere kanalen voor:\n• **#prd** — Product Requirements\n• **#tasks** — Taken & epics\n• **#issues** — Bugs & technische issues\n• **#deploys** — Deploy logs\n• **#notes** — Meeting notes & beslissingen`,
        color: COLORS.info,
      })
    }

    return channelIds
  } catch (error: any) {
    console.error(`[DiscordNotifier] Provisioning failed:`, error.message)
    return null
  } finally {
    provisioningInProgress.delete(projectId)
  }
}

function getProjectName(project: any): string {
  return project?.name || 'Unknown Project'
}

function getBuPrefix(project: any): string {
  const bu = project?.businessUnit || 'codevier'
  const map: Record<string, string> = { codevier: 'CV', solvematiq: 'SQ', servematiq: 'SM' }
  return map[bu] || bu.toUpperCase()
}

// ---- Public API ----

export async function notifyTaskCreated(task: any, project: any): Promise<string | null> {
  const channelId = await getProjectChannelAsync(project, 'tasks')
  const fields: Array<{ name: string; value: string; inline: boolean }> = [
    { name: 'Status', value: task.status || 'backlog', inline: true },
    { name: 'Prioriteit', value: task.priority || 'medium', inline: true },
  ]
  if (task.assignee?.name) {
    fields.push({ name: 'Assigned', value: task.assignee.name, inline: true })
  }
  
  return postEmbed(channelId, {
    title: `📋 ${task.title}`,
    description: task.description || undefined,
    color: COLORS.created,
    footer: `[${getBuPrefix(project)}] ${getProjectName(project)}`,
    fields,
  })
}

export async function notifyTaskUpdated(task: any, project: any, changes: Record<string, any>): Promise<string | null> {
  const channelId = await getProjectChannelAsync(project, 'tasks')
  
  let title = ''
  let color = COLORS.updated
  
  if (changes.status === 'done') {
    title = `✅ Done: ${task.title}`
    color = COLORS.done
  } else if (changes.status === 'cancelled') {
    title = `🚫 Cancelled: ${task.title}`
    color = COLORS.cancelled
  } else if (changes.status) {
    const statusEmoji: Record<string, string> = {
      'todo': '📝', 'in_progress': '🔄', 'review': '👀', 'backlog': '📋'
    }
    title = `${statusEmoji[changes.status] || '🔄'} ${task.title} → ${changes.status}`
  } else if (changes.assigneeId) {
    title = `👤 ${task.title} → assigned: ${task.assignee?.name || 'someone'}`
  } else {
    title = `📝 ${task.title} updated`
  }
  
  return postEmbed(channelId, {
    title,
    color,
    footer: `[${getBuPrefix(project)}] ${getProjectName(project)}`,
    replyTo: task.discordMessageId || undefined,
  })
}

export async function notifyEpicCreated(epic: any, project: any): Promise<string | null> {
  const channelId = await getProjectChannelAsync(project, 'tasks')
  return postEmbed(channelId, {
    title: `📦 Epic: ${epic.title}`,
    description: epic.description || undefined,
    color: COLORS.epic,
    footer: `[${getBuPrefix(project)}] ${getProjectName(project)}`,
  })
}

export async function notifyEpicUpdated(epic: any, project: any, changes: Record<string, any>): Promise<string | null> {
  const channelId = await getProjectChannelAsync(project, 'tasks')
  
  let title = ''
  let color = COLORS.updated
  
  if (changes.status === 'completed') {
    title = `🎉 Epic voltooid: ${epic.title}`
    color = COLORS.done
  } else if (changes.status) {
    title = `📦 ${epic.title} → ${changes.status}`
  } else {
    title = `📦 ${epic.title} updated`
  }
  
  return postEmbed(channelId, {
    title,
    color,
    footer: `[${getBuPrefix(project)}] ${getProjectName(project)}`,
    replyTo: epic.discordMessageId || undefined,
  })
}

export async function notifyProjectCreated(project: any): Promise<string | null> {
  const channelId = await getProjectChannelAsync(project, 'idea')
  return postEmbed(channelId, {
    title: `🚀 Nieuw project: ${project.name}`,
    description: project.description || undefined,
    color: COLORS.created,
    footer: `[${getBuPrefix(project)}] ${project.businessUnit || 'codevier'}`,
    fields: [
      { name: 'Business Unit', value: project.businessUnit || 'codevier', inline: true },
      { name: 'Status', value: project.status || 'draft', inline: true },
    ],
  })
}