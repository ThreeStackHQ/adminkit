/**
 * Discord Notifier — automatic notifications for OpsHub mutations
 * Posts rich embeds to project-specific Discord channels.
 * Uses reply threading to keep updates linked to original messages.
 * Auto-provisions Discord channels for projects that don't have them yet.
 * Creates private threads for task and report discussions.
 */
import pool from '../db/pool.js'
import * as settings from './platformSettingsService.js'

const DISCORD_API = 'https://discord.com/api/v10'
let _cachedBotToken: string | null = null
let _tokenFetchedAt = 0

export async function getBotToken(): Promise<string> {
  // Cache for 5 minutes
  if (_cachedBotToken && Date.now() - _tokenFetchedAt < 5 * 60 * 1000) return _cachedBotToken
  try {
    const token = await settings.get('DISCORD_BOT_TOKEN')
    if (token) {
      _cachedBotToken = token
      _tokenFetchedAt = Date.now()
      return token
    }
  } catch { /* DB not ready yet */ }
  return process.env.DISCORD_BOT_TOKEN || ''
}
const GUILD_ID = '1466680539330248756'

// Fallback channels (global)
const GENERAL_CHANNEL = '1466684916665421949'

// CodeVier Team Role ID — members with this role get auto-invited to private threads
const CODEVIER_TEAM_ROLE_ID = '1466751089528279102'

// Ideas Category — CV-T60: All idea channels go here
const IDEAS_CATEGORY_ID = process.env.DISCORD_IDEAS_CATEGORY_ID || '1467068123456789012'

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
  const DISCORD_BOT_TOKEN = await getBotToken()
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
  // Drizzle uses camelCase (discordChannelIds), raw SQL uses snake_case (discord_channel_ids)
  const channels = (project?.discordChannelIds || project?.discord_channel_ids) as DiscordChannelIds | null
  if (channels && channels[channelType]) {
    return channels[channelType]!
  }

  // No channels yet — try to auto-provision
  if (project?.id && !provisioningInProgress.has(project.id)) {
    // Re-fetch project from DB to ensure we have fresh data (might have been provisioned by another call)
    const freshProject = await refreshProjectChannels(project.id)
    const freshChannels = (freshProject?.discordChannelIds || freshProject?.discord_channel_ids) as DiscordChannelIds | null
    if (freshChannels && freshChannels[channelType]) {
      return freshChannels[channelType]!
    }

    const newChannels = await provisionProjectChannels(freshProject || project)
    if (newChannels && newChannels[channelType]) {
      return newChannels[channelType]!
    }
  }

  return GENERAL_CHANNEL
}

async function refreshProjectChannels(projectId: string): Promise<any> {
  try {
    const { rows } = await pool.query(
      `SELECT p.*, bu.name as business_unit_name, bu.slug as business_unit_slug 
       FROM projects p LEFT JOIN business_units bu ON p.business_unit_id = bu.id 
       WHERE p.id = $1`,
      [projectId]
    )
    return rows[0] || null
  } catch {
    return null
  }
}

/**
 * Auto-provision Discord channels for a project.
 * Creates a category + 6 sub-channels and stores the IDs in the DB.
 */
async function provisionProjectChannels(project: any): Promise<DiscordChannelIds | null> {
  const DISCORD_BOT_TOKEN = await getBotToken()
  if (!DISCORD_BOT_TOKEN || !project?.id) return null
  const projectId = project.id as string

  provisioningInProgress.add(projectId)
  try {
    const buPrefix = getBuPrefix(project)
    const projectName = project?.name || 'Unknown'
    const categoryName = `[${buPrefix}] ${projectName}`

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
  // Support: drizzle relations (businessUnit.name), raw SQL (business_unit_name/business_unit_slug), or direct string
  const bu = project?.businessUnit?.name 
    || project?.businessUnit?.slug 
    || project?.business_unit_name 
    || project?.business_unit_slug 
    || project?.businessUnit 
    || 'codevier'
  const buLower = bu.toLowerCase()
  const map: Record<string, string> = { codevier: 'CV', solvematiq: 'SQ', servematiq: 'SM' }
  return map[buLower] || bu.substring(0, 2).toUpperCase()
}

// ---- Private Thread Helpers ----

/**
 * Create a private thread in a channel.
 * Uses POST /channels/{channel_id}/threads with type 12 (PRIVATE_THREAD).
 * Posts a reference link to the original message inside the thread.
 */
async function createPrivateThread(
  channelId: string,
  messageId: string,
  threadName: string,
): Promise<string | null> {
  const DISCORD_BOT_TOKEN = await getBotToken()
  if (!DISCORD_BOT_TOKEN) return null

  try {
    const res = await fetch(`${DISCORD_API}/channels/${channelId}/threads`, {
      method: 'POST',
      headers: {
        'Authorization': `Bot ${DISCORD_BOT_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: threadName.substring(0, 100), // Discord limit: 100 chars
        type: 12, // PRIVATE_THREAD
        auto_archive_duration: 10080, // 7 days
      }),
      signal: AbortSignal.timeout(10000),
    })

    if (!res.ok) {
      const err = await res.text()
      console.error(`[DiscordNotifier] Failed to create private thread: ${res.status} ${err}`)
      return null
    }

    const thread = await res.json() as any
    console.log(`[DiscordNotifier] Private thread created: ${thread.name} (${thread.id})`)

    // Post a reference to the original message in the thread
    await postEmbed(thread.id, {
      title: '📌 Gekoppeld bericht',
      description: `Dit is de discussie-thread. [Spring naar het originele bericht](https://discord.com/channels/${GUILD_ID}/${channelId}/${messageId})`,
      color: 0x586069,
    })

    // Invite CodeVier Team members to the thread (async, best-effort)
    inviteTeamMembersToThread(thread.id).catch((err: any) => {
      console.error(`[DiscordNotifier] Failed to invite team members:`, err.message)
    })

    return thread.id
  } catch (error: any) {
    console.error(`[DiscordNotifier] Error creating private thread:`, error.message)
    return null
  }
}

/**
 * Post a completion message to a thread and optionally archive it.
 */
async function postThreadCompletion(
  threadId: string,
  message: string,
  archive: boolean = true
): Promise<void> {
  const DISCORD_BOT_TOKEN = await getBotToken()
  if (!DISCORD_BOT_TOKEN || !threadId) return

  try {
    // Post completion message
    await postEmbed(threadId, {
      title: message,
      color: 0x28a745, // green
    })

    // Archive the thread (lock it)
    if (archive) {
      const res = await fetch(`${DISCORD_API}/channels/${threadId}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bot ${DISCORD_BOT_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          archived: true,
          locked: true,
        }),
        signal: AbortSignal.timeout(10000),
      })

      if (res.ok) {
        console.log(`[DiscordNotifier] Thread ${threadId} archived`)
      } else {
        console.error(`[DiscordNotifier] Failed to archive thread: ${res.status}`)
      }
    }
  } catch (error: any) {
    console.error(`[DiscordNotifier] Error posting thread completion:`, error.message)
  }
}

/**
 * Fetch guild members with the CodeVier Team role and add them to a thread.
 */
async function inviteTeamMembersToThread(threadId: string): Promise<void> {
  const DISCORD_BOT_TOKEN = await getBotToken()
  if (!DISCORD_BOT_TOKEN) return

  try {
    let after = '0'
    const teamMembers: string[] = []

    // Paginate through guild members (100 per page, max 10 pages)
    for (let i = 0; i < 10; i++) {
      const res = await fetch(
        `${DISCORD_API}/guilds/${GUILD_ID}/members?limit=100&after=${after}`,
        {
          headers: { 'Authorization': `Bot ${DISCORD_BOT_TOKEN}` },
          signal: AbortSignal.timeout(10000),
        }
      )

      if (!res.ok) {
        console.error(`[DiscordNotifier] Failed to fetch guild members: ${res.status}`)
        break
      }

      const members = await res.json() as any[]
      if (members.length === 0) break

      for (const member of members) {
        if (member.roles?.includes(CODEVIER_TEAM_ROLE_ID) && member.user?.id) {
          teamMembers.push(member.user.id)
        }
      }

      after = members[members.length - 1].user.id
      if (members.length < 100) break
      await new Promise(r => setTimeout(r, 200))
    }

    console.log(`[DiscordNotifier] Found ${teamMembers.length} CodeVier Team members to invite to thread`)

    // Add each team member to the thread
    for (const userId of teamMembers) {
      try {
        const addRes = await fetch(
          `${DISCORD_API}/channels/${threadId}/thread-members/${userId}`,
          {
            method: 'PUT',
            headers: { 'Authorization': `Bot ${DISCORD_BOT_TOKEN}` },
            signal: AbortSignal.timeout(5000),
          }
        )
        if (!addRes.ok) {
          console.error(`[DiscordNotifier] Failed to add ${userId} to thread: ${addRes.status}`)
        }
      } catch {
        // Best-effort, continue with others
      }
      await new Promise(r => setTimeout(r, 300))
    }
  } catch (error: any) {
    console.error(`[DiscordNotifier] Error inviting team members:`, error.message)
  }
}

// ---- Public API ----

// Helper: format display ID prefix for titles
function taskLabel(task: any): string {
  const id = task.displayId ? `${task.displayId} ` : ''
  return `${id}${task.title}`
}

function epicLabel(epic: any): string {
  const id = epic.displayId ? `${epic.displayId} ` : ''
  return `${id}${epic.title}`
}

// ---- Tasks ----

/**
 * Notify Discord about a new task and create a private discussion thread.
 * Returns { messageId, threadId } — both nullable.
 */
export async function notifyTaskCreated(task: any, project: any): Promise<{ messageId: string | null; threadId: string | null }> {
  const channelId = await getProjectChannelAsync(project, 'tasks')
  const fields: Array<{ name: string; value: string; inline: boolean }> = [
    { name: 'Status', value: task.status || 'backlog', inline: true },
    { name: 'Prioriteit', value: task.priority || 'medium', inline: true },
  ]
  if (task.assignee?.name) {
    fields.push({ name: 'Assigned', value: task.assignee.name, inline: true })
  }
  
  const messageId = await postEmbed(channelId, {
    title: `📋 ${taskLabel(task)}`,
    description: task.description || undefined,
    color: COLORS.created,
    footer: `[${getBuPrefix(project)}] ${getProjectName(project)}`,
    fields,
  })

  // Create a private thread for discussion on this task
  let threadId: string | null = null
  if (messageId) {
    const displayId = task.displayId || 'TASK'
    const shortTitle = (task.title || '').substring(0, 60)
    const threadName = `💬 [${displayId}] ${shortTitle}`
    threadId = await createPrivateThread(channelId, messageId, threadName)
  }

  return { messageId, threadId }
}

export async function notifyTaskUpdated(task: any, project: any, changes: Record<string, any>): Promise<string | null> {
  const channelId = await getProjectChannelAsync(project, 'tasks')
  
  let title = ''
  let color = COLORS.updated
  const label = taskLabel(task)
  
  if (changes.status === 'done') {
    title = `✅ Done: ${label}`
    color = COLORS.done
  } else if (changes.status === 'cancelled') {
    title = `🚫 Cancelled: ${label}`
    color = COLORS.cancelled
  } else if (changes.status) {
    const statusEmoji: Record<string, string> = {
      'todo': '📝', 'in_progress': '🔄', 'review': '👀', 'backlog': '📋'
    }
    title = `${statusEmoji[changes.status] || '🔄'} ${label} → ${changes.status}`
  } else if (changes.assigneeId) {
    title = `👤 ${label} → assigned: ${task.assignee?.name || 'someone'}`
  } else {
    title = `📝 ${label} updated`
  }
  
  const messageId = await postEmbed(channelId, {
    title,
    color,
    footer: `[${getBuPrefix(project)}] ${getProjectName(project)}`,
    replyTo: task.discordMessageId || undefined,
  })

  // CV-T53: Post completion message to thread and archive it
  if ((changes.status === 'done' || changes.status === 'cancelled') && task.discordThreadId) {
    const threadMessage = changes.status === 'done' 
      ? `✅ Task voltooid: ${label}`
      : `🚫 Task geannuleerd: ${label}`
    postThreadCompletion(task.discordThreadId, threadMessage, true).catch(() => {})
  }

  return messageId
}

// ---- Epics ----

export async function notifyEpicCreated(epic: any, project: any): Promise<string | null> {
  const channelId = await getProjectChannelAsync(project, 'tasks')
  return postEmbed(channelId, {
    title: `📦 Epic: ${epicLabel(epic)}`,
    description: epic.description || undefined,
    color: COLORS.epic,
    footer: `[${getBuPrefix(project)}] ${getProjectName(project)}`,
  })
}

export async function notifyEpicUpdated(epic: any, project: any, changes: Record<string, any>): Promise<string | null> {
  const channelId = await getProjectChannelAsync(project, 'tasks')
  const label = epicLabel(epic)
  
  let title = ''
  let color = COLORS.updated
  
  if (changes.status === 'completed') {
    title = `🎉 Epic voltooid: ${label}`
    color = COLORS.done
  } else if (changes.status) {
    title = `📦 ${label} → ${changes.status}`
  } else {
    title = `📦 ${label} updated`
  }
  
  return postEmbed(channelId, {
    title,
    color,
    footer: `[${getBuPrefix(project)}] ${getProjectName(project)}`,
    replyTo: epic.discordMessageId || undefined,
  })
}

// ---- Projects ----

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

// ---- Bug Reports / Issues → #issues channel ----

/**
 * Notify Discord about an approved bug report and create a private discussion thread.
 * Returns { messageId, threadId } — both nullable.
 */
export async function notifyBugReportApproved(report: any, project: any): Promise<{ messageId: string | null; threadId: string | null }> {
  const channelId = await getProjectChannelAsync(project, 'issues')
  const isBug = report.type === 'bug'
  const reportRef = report.displayId || `${isBug ? 'BUG' : 'FEAT'}-${String(report.reportNumber).padStart(3, '0')}`
  
  const messageId = await postEmbed(channelId, {
    title: `${isBug ? '🐛' : '💡'} ${reportRef}: ${report.description?.substring(0, 80) || 'No description'}`,
    description: report.description || undefined,
    color: isBug ? COLORS.cancelled : COLORS.info,
    footer: `[${getBuPrefix(project)}] ${getProjectName(project)} • Reported by ${report.reporterDiscordName || 'unknown'}`,
    fields: [
      { name: 'Type', value: isBug ? 'Bug Report' : 'Feature Request', inline: true },
      { name: 'Status', value: 'Approved ✅', inline: true },
    ],
  })

  // Create a private thread for discussion on this report
  let threadId: string | null = null
  if (messageId) {
    const shortDesc = (report.description || '').substring(0, 50)
    const threadName = `🔒 [${reportRef}] ${shortDesc}`
    threadId = await createPrivateThread(channelId, messageId, threadName)
  }

  return { messageId, threadId }
}

// ---- Deploys → #deploys channel ----

export async function notifyDeploy(project: any, deploy: {
  app: string
  status: 'started' | 'success' | 'failed'
  url?: string
  commit?: string
  duration?: string
}): Promise<string | null> {
  const channelId = await getProjectChannelAsync(project, 'deploys')
  
  const statusConfig = {
    started: { emoji: '🚀', color: COLORS.info, label: 'Deploying...' },
    success: { emoji: '✅', color: COLORS.created, label: 'Deployed' },
    failed: { emoji: '❌', color: COLORS.cancelled, label: 'Failed' },
  }
  const cfg = statusConfig[deploy.status]
  
  const fields: Array<{ name: string; value: string; inline: boolean }> = [
    { name: 'App', value: deploy.app, inline: true },
    { name: 'Status', value: `${cfg.emoji} ${cfg.label}`, inline: true },
  ]
  if (deploy.commit) fields.push({ name: 'Commit', value: deploy.commit.substring(0, 7), inline: true })
  if (deploy.duration) fields.push({ name: 'Duration', value: deploy.duration, inline: true })
  
  return postEmbed(channelId, {
    title: `${cfg.emoji} Deploy: ${deploy.app}`,
    description: deploy.url ? `URL: ${deploy.url}` : undefined,
    color: cfg.color,
    footer: `[${getBuPrefix(project)}] ${getProjectName(project)}`,
    fields,
  })
}

// ---- Quint Log → #quint-log channel (global, not per-project) ----

const QUINT_LOG_CHANNEL = '1466684911439056969'

export async function notifyQuintLog(action: string, details?: string): Promise<string | null> {
  return postEmbed(QUINT_LOG_CHANNEL, {
    title: `⚡ ${action}`,
    description: details || undefined,
    color: COLORS.info,
    footer: 'Quint AI',
  })
}

// ---- Ideas → Create dedicated channel (CV-T60) ----

/**
 * Create a Discord channel for an idea in the Ideas category.
 * Returns the channel ID or null on failure.
 * 
 * Channel name format: idea-{slug}
 * E.g., "idea-mobile-app-redesign"
 */
export async function createIdeaChannel(idea: any, project: any): Promise<string | null> {
  const DISCORD_BOT_TOKEN = await getBotToken()
  if (!DISCORD_BOT_TOKEN || !idea?.id) return null

  try {
    // Generate channel name from idea title
    const slug = (idea.title || 'untitled')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .substring(0, 80) // Discord channel name limit is 100 chars, leave room for prefix

    const channelName = `idea-${slug}`

    console.log(`[DiscordNotifier] Creating idea channel: #${channelName}`)

    // Create the channel in the Ideas category
    const res = await fetch(`${DISCORD_API}/guilds/${GUILD_ID}/channels`, {
      method: 'POST',
      headers: {
        'Authorization': `Bot ${DISCORD_BOT_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: channelName,
        type: 0, // Text channel
        parent_id: IDEAS_CATEGORY_ID,
        topic: `Idea: ${idea.title} | Project: ${project?.name || 'Unknown'}`,
      }),
      signal: AbortSignal.timeout(10000),
    })

    if (!res.ok) {
      const err = await res.text()
      console.error(`[DiscordNotifier] Failed to create idea channel: ${res.status} ${err}`)
      return null
    }

    const channel = await res.json() as any
    const channelId = channel.id

    console.log(`[DiscordNotifier] ✅ Idea channel created: #${channelName} (${channelId})`)

    // Post welcome message in the new channel
    const displayId = idea.displayId || 'IDEA'
    const buPrefix = getBuPrefix(project)
    
    await postEmbed(channelId, {
      title: `💡 ${displayId}: ${idea.title}`,
      description: idea.description || 'Geen beschrijving opgegeven',
      color: COLORS.info,
      footer: `[${buPrefix}] ${getProjectName(project)}`,
      fields: [
        { name: 'Status', value: idea.status || 'draft', inline: true },
        { name: 'Project', value: project?.name || 'Unknown', inline: true },
      ],
    })

    return channelId
  } catch (error: any) {
    console.error(`[DiscordNotifier] Error creating idea channel:`, error.message)
    return null
  }
}

// ---- Task Dependencies (CV-T133) ----

/**
 * Notify when a task is blocked by another task.
 */
export async function notifyTaskBlocked(task: any, blockerTask: any): Promise<string | null> {
  if (!task?.projectId) return null

  const project = await getProjectById(task.projectId)
  if (!project) return null

  const channelId = await getProjectChannelAsync(project, 'tasks')
  if (!channelId) return null

  const taskRef = task.displayId || task.id?.substring(0, 8)
  const blockerRef = blockerTask.displayId || blockerTask.id?.substring(0, 8)

  return postEmbed(channelId, {
    title: `🚧 Task Blocked: ${taskRef}`,
    description: `**${task.title}** is now blocked by **${blockerTask.title}** (${blockerRef})`,
    color: COLORS.cancelled,
    footer: `[${getBuPrefix(project)}] ${getProjectName(project)}`,
    replyTo: task.discordMessageId || undefined,
    fields: [
      { name: 'Task', value: `${taskRef}: ${task.title}`, inline: false },
      { name: 'Blocked By', value: `${blockerRef}: ${blockerTask.title}`, inline: false },
      { name: 'Blocker Status', value: blockerTask.status || 'unknown', inline: true },
    ],
  })
}

/**
 * Notify when a task is unblocked (blocker removed or completed).
 */
export async function notifyTaskUnblocked(task: any, blockerTask: any): Promise<string | null> {
  if (!task?.projectId) return null

  const project = await getProjectById(task.projectId)
  if (!project) return null

  const channelId = await getProjectChannelAsync(project, 'tasks')
  if (!channelId) return null

  const taskRef = task.displayId || task.id?.substring(0, 8)
  const blockerRef = blockerTask.displayId || blockerTask.id?.substring(0, 8)

  return postEmbed(channelId, {
    title: `✅ Task Unblocked: ${taskRef}`,
    description: `**${task.title}** is no longer blocked by **${blockerTask.title}** (${blockerRef})`,
    color: COLORS.done,
    footer: `[${getBuPrefix(project)}] ${getProjectName(project)}`,
    replyTo: task.discordMessageId || undefined,
    fields: [
      { name: 'Task', value: `${taskRef}: ${task.title}`, inline: false },
      { name: 'Was Blocked By', value: `${blockerRef}: ${blockerTask.title}`, inline: false },
    ],
  })
}

// Helper: Get project by ID (used by task dependency notifiers)
async function getProjectById(projectId: string): Promise<any> {
  try {
    const result = await pool.query('SELECT * FROM projects WHERE id = $1', [projectId])
    return result.rows[0] || null
  } catch (error) {
    console.error('[DiscordNotifier] Failed to fetch project:', error)
    return null
  }
}
