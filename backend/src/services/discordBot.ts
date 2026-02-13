import WebSocket from 'ws'
import { db } from '../db/index.js'
import { bugReports, users } from '../db/schema.js'
import { eq } from 'drizzle-orm'
import { processAttachments } from '../utils/attachmentStorage.js'
import * as settings from './platformSettingsService.js'
import { sendToQuint, processResponseActions } from '../routes/chat.js'
import { setQuintStatus, setQuintStatusWithReset } from './quintStatus.js'

const BASE_URL = process.env.BASE_URL || 'https://api.codevier.com'

// Quint's Clawdbot Discord bot user ID (separate bot from OpsHub)
const QUINT_BOT_DISCORD_ID = process.env.QUINT_DISCORD_BOT_ID || '1466676320179191900'

interface DiscordMessage {
  op: number
  d?: any
  s?: number
  t?: string
}

interface DiscordPayload {
  id: string
  channel_id: string
  author: {
    id: string
    bot?: boolean
  }
  member?: {
    roles: string[]
  }
  content: string
  attachments?: Array<{
    id: string
    filename: string
    url: string
    content_type?: string
  }>
  message_reference?: {
    message_id: string
    channel_id?: string
    guild_id?: string
  }
}

class DiscordBot {
  private ws: WebSocket | null = null
  private heartbeatInterval: NodeJS.Timeout | null = null
  private sequence: number | null = null
  private sessionId: string | null = null
  private selfUserId: string | null = null
  private botToken: string
  private isReconnecting = false
  private channelNameCache = new Map<string, string>()
  private selfSentMessageIds = new Set<string>()
  
  // Channel IDs for auto-moderation
  private readonly MONITORED_CHANNELS = [
    '1466751092086931551', // #bug-reports
    '1466751093907394742', // #feature-requests
  ]

  // CodeVier Team Role — members with this role bypass auto-moderation
  private readonly CODEVIER_TEAM_ROLE = '1466751089528279102'

  constructor(token: string) {
    this.botToken = token
  }

  public start(): void {
    console.log('[DiscordBot] Starting Discord gateway bot...')
    this.connect()
  }

  public stop(): void {
    console.log('[DiscordBot] Stopping Discord gateway bot...')
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval)
      this.heartbeatInterval = null
    }
    if (this.ws) {
      this.ws.close(1000, 'Bot stopping')
      this.ws = null
    }
  }

  private connect(): void {
    this.ws = new WebSocket('wss://gateway.discord.gg/?v=10&encoding=json')
    
    this.ws.on('open', () => {
      console.log('[DiscordBot] Connected to Discord gateway')
    })

    this.ws.on('message', (data: Buffer) => {
      try {
        const message: DiscordMessage = JSON.parse(data.toString())
        this.handleMessage(message)
      } catch (error) {
        console.error('[DiscordBot] Failed to parse message:', error)
      }
    })

    this.ws.on('close', (code: number, reason: Buffer) => {
      console.log(`[DiscordBot] Connection closed: ${code} ${reason.toString()}`)
      this.cleanup()
      
      if (!this.isReconnecting && code !== 1000) {
        console.log('[DiscordBot] Attempting to reconnect in 5 seconds...')
        this.isReconnecting = true
        setTimeout(() => {
          this.isReconnecting = false
          this.connect()
        }, 5000)
      }
    })

    this.ws.on('error', (error: Error) => {
      console.error('[DiscordBot] WebSocket error:', error)
    })
  }

  private cleanup(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval)
      this.heartbeatInterval = null
    }
  }

  private handleMessage(message: DiscordMessage): void {
    const { op, d, s, t } = message

    // Update sequence number
    if (s !== null && s !== undefined) {
      this.sequence = s
    }

    switch (op) {
      case 10: // HELLO
        this.handleHello(d)
        break
      
      case 11: // HEARTBEAT_ACK
        console.log('[DiscordBot] Heartbeat acknowledged')
        break
      
      case 0: // DISPATCH
        this.handleDispatch(t!, d)
        break
      
      case 1: // HEARTBEAT
        this.sendHeartbeat()
        break
      
      case 7: // RECONNECT
        console.log('[DiscordBot] Discord requested reconnection')
        this.reconnect()
        break
      
      case 9: // INVALID_SESSION
        console.log('[DiscordBot] Invalid session, reidentifying...')
        this.sessionId = null
        setTimeout(() => this.identify(), 5000)
        break
      
      default:
        console.log(`[DiscordBot] Unknown opcode: ${op}`)
    }
  }

  private handleHello(data: any): void {
    console.log(`[DiscordBot] Received HELLO, heartbeat interval: ${data.heartbeat_interval}ms`)
    
    // Start heartbeating
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval)
    }
    this.heartbeatInterval = setInterval(() => {
      this.sendHeartbeat()
    }, data.heartbeat_interval)
    
    // Identify or resume
    if (this.sessionId) {
      this.resume()
    } else {
      this.identify()
    }
  }

  private handleDispatch(eventType: string, data: any): void {
    switch (eventType) {
      case 'READY':
        console.log(`[DiscordBot] Ready! Logged in as ${data.user.username}#${data.user.discriminator} (ID: ${data.user.id})`)
        this.sessionId = data.session_id
        this.selfUserId = data.user.id
        break
      
      case 'MESSAGE_CREATE':
        this.handleMessageCreate(data)
        break
      
      case 'RESUMED':
        console.log('[DiscordBot] Session resumed successfully')
        break
      
      default:
        // Ignore other events
        break
    }
  }

  private async handleMessageCreate(message: DiscordPayload): Promise<void> {
    // --- Quint bot activity tracking ---
    if (message.author.bot) {
      // OpsHub and Quint share the same Discord bot token/account.
      // Detect Quint's Clawdbot responses (from the Clawdbot server) vs
      // OpsHub's own moderation messages (from this backend).
      // Exclude: self-sent messages, monitored channels (auto-moderation only).
      if (
        message.author.id === QUINT_BOT_DISCORD_ID &&
        !this.selfSentMessageIds.delete(message.id) &&
        !this.MONITORED_CHANNELS.includes(message.channel_id)
      ) {
        const channelName = await this.getChannelName(message.channel_id)
        console.log(`[DiscordBot] Quint bot activity detected in #${channelName}`)
        setQuintStatusWithReset({
          status: 'chatting',
          platform: 'discord',
          activity: `Chat in #${channelName}`,
        }, 15_000)
      }
      // Ignore all bot messages for further processing (moderation etc.)
      return
    }

    // --- User message: check if Quint might respond (thinking detection) ---
    // In DMs to the OpsHub bot, Quint won't respond (DMs disabled), so skip.
    // In guild channels where Quint is active, a user message may trigger Quint.
    const guildId = (message as any).guild_id as string | undefined
    if (guildId) {
      // Quint is active in guild 1466680539330248756 — detect user @mentions or channel activity
      // If user mentions Quint's bot, show thinking
      if (message.content?.includes(`<@${QUINT_BOT_DISCORD_ID}>`)) {
        const channelName = await this.getChannelName(message.channel_id)
        setQuintStatus({
          status: 'thinking',
          platform: 'discord',
          activity: `Denkt na in #${channelName}...`,
        })
      }
    }

    // DMs handled by Clawdbot gateway directly — skip to avoid double-processing
    if (!guildId) {
      // await this.handleDM(message)  // DISABLED: causes duplicate responses
      return
    }

    // Only monitor specific channels for auto-moderation
    if (!this.MONITORED_CHANNELS.includes(message.channel_id)) {
      return
    }

    console.log(`[DiscordBot] User message detected in monitored channel: ${message.channel_id}`)

    // Skip auto-moderation for CodeVier Team members
    if (message.member?.roles?.includes(this.CODEVIER_TEAM_ROLE)) {
      console.log(`[DiscordBot] Skipping moderation for CodeVier Team member: ${message.author.id}`)
      return
    }
    
    try {
      // Check if this is a reply with attachments — capture them BEFORE auto-deleting
      if (message.attachments?.length && message.message_reference) {
        const referencedMsgId = message.message_reference.message_id
        
        // Look up report by discordMessageId
        const report = await db.query.bugReports.findFirst({
          where: eq(bugReports.discordMessageId, referencedMsgId)
        })
        
        if (report) {
          // Download attachments to local storage (Discord CDN URLs expire)
          const discordAttachments = message.attachments.map(a => ({
            url: a.url,
            filename: a.filename,
            contentType: a.content_type || 'image/png',
          }))
          const newAttachments = await processAttachments(discordAttachments, BASE_URL)
          const existing = (report.attachments as any[]) || []
          
          await db.update(bugReports)
            .set({ attachments: [...existing, ...newAttachments] } as any)
            .where(eq(bugReports.id, report.id))
          
          // Delete the reply
          await this.deleteMessage(message.channel_id, message.id)
          
          // Post in-channel confirmation (visible to everyone)
          await this.sendChannelMessage(message.channel_id,
            `📎 **${newAttachments.length} screenshot(s)** toegevoegd aan report door <@${message.author.id}>.`
          )
          
          console.log(`[DiscordBot] Captured ${newAttachments.length} attachments for report ${report.id}`)
          return // Don't auto-delete (we already deleted)
        }
      }
      
      // Regular auto-moderation: delete the message and send DM
      await this.deleteMessage(message.channel_id, message.id)
      
      await this.sendUserDM(message.author.id, 
        '⚠️ Je bericht is verwijderd.\n\n' +
        'In dit kanaal kun je alleen de slash commands gebruiken:\n' +
        '• `/bug` — meld een bug\n' +
        '• `/feature` — dien een feature request in\n\n' +
        '💡 Je hebt een **support code** nodig. Die vind je in de app onder **Settings → Support**.'
      )
      
      console.log(`[DiscordBot] Deleted message and sent DM to user ${message.author.id}`)
    } catch (error) {
      console.error('[DiscordBot] Error handling message moderation:', error)
    }
  }

  private async sendChannelMessage(channelId: string, content: string): Promise<void> {
    const response = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
      method: 'POST',
      headers: {
        'Authorization': `Bot ${this.botToken}`,
        'Content-Type': 'application/json',
        'User-Agent': 'DiscordBot (CodeVierOpsHub, 1.0.0)',
      },
      body: JSON.stringify({ content }),
    })
    if (!response.ok) {
      throw new Error(`Failed to send channel message: ${response.status} ${response.statusText}`)
    }
    // Track self-sent messages to avoid false Quint status triggers
    try {
      const data = await response.clone().json() as { id?: string }
      if (data.id) {
        this.selfSentMessageIds.add(data.id)
        // Auto-clean after 30s to prevent memory leaks
        setTimeout(() => this.selfSentMessageIds.delete(data.id!), 30_000)
      }
    } catch { /* best effort */ }
  }

  private async deleteMessage(channelId: string, messageId: string): Promise<void> {
    const response = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages/${messageId}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bot ${this.botToken}`,
        'User-Agent': 'DiscordBot (CodeVierOpsHub, 1.0.0)',
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to delete message: ${response.status} ${response.statusText}`)
    }
  }

  private async sendUserDM(userId: string, content: string): Promise<void> {
    // Create DM channel
    const dmResponse = await fetch('https://discord.com/api/v10/users/@me/channels', {
      method: 'POST',
      headers: {
        'Authorization': `Bot ${this.botToken}`,
        'Content-Type': 'application/json',
        'User-Agent': 'DiscordBot (CodeVierOpsHub, 1.0.0)',
      },
      body: JSON.stringify({
        recipient_id: userId,
      }),
    })

    if (!dmResponse.ok) {
      throw new Error(`Failed to create DM channel: ${dmResponse.status} ${dmResponse.statusText}`)
    }

    const dmChannel = await dmResponse.json() as { id: string }

    // Send message to DM channel
    const messageResponse = await fetch(`https://discord.com/api/v10/channels/${dmChannel.id}/messages`, {
      method: 'POST',
      headers: {
        'Authorization': `Bot ${this.botToken}`,
        'Content-Type': 'application/json',
        'User-Agent': 'DiscordBot (CodeVierOpsHub, 1.0.0)',
      },
      body: JSON.stringify({
        content,
      }),
    })

    if (!messageResponse.ok) {
      throw new Error(`Failed to send DM: ${messageResponse.status} ${messageResponse.statusText}`)
    }
  }

  /**
   * Handle incoming DMs — route to Quint and reply with the response.
   * Each Discord user gets their own session key for conversation continuity.
   */
  private async handleDM(message: DiscordPayload): Promise<void> {
    const userId = message.author.id
    const content = message.content?.trim()
    
    if (!content) return

    console.log(`[DiscordBot] DM from ${userId}: "${content.substring(0, 80)}"`)

    try {
      // Look up user in our DB for context
      const user = await db.query.users.findFirst({
        where: eq(users.discordId, userId)
      }).catch(() => null)

      // Build context prefix
      const contextParts: string[] = []
      if (user) {
        contextParts.push(`User: ${(user as any).name || (user as any).email} (Discord DM)`)
      } else {
        contextParts.push(`Discord user: ${userId} (DM, unknown user)`)
      }
      const contextPrefix = contextParts.length > 0 ? `[${contextParts.join(' | ')}]\n` : ''

      // Per-user session key for conversation continuity
      const sessionKey = `agent:main:discord-dm-${userId}`

      // Show typing indicator
      await this.triggerTyping(message.channel_id)

      // Track Quint status: thinking
      const username = user ? ((user as any).name || (user as any).email) : `Discord user ${userId}`
      setQuintStatus({
        status: 'thinking',
        platform: 'discord',
        activity: 'Denkt na...',
        user: username,
      })

      // Send to Quint
      const rawResponse = await sendToQuint(contextPrefix + content, sessionKey)
      const response = await processResponseActions(rawResponse)

      if (response && response !== 'NO_REPLY') {
        // Discord messages max 2000 chars — split if needed
        const chunks = this.splitMessage(response, 2000)
        for (const chunk of chunks) {
          await this.sendChannelMessage(message.channel_id, chunk)
        }
      }

      // Track Quint status: chatting, then auto-reset
      setQuintStatusWithReset({
        status: 'chatting',
        platform: 'discord',
        activity: 'Chat met ' + username,
        user: username,
      }, 10_000)

      console.log(`[DiscordBot] DM response sent to ${userId}`)
    } catch (error: any) {
      console.error(`[DiscordBot] DM handling error:`, error.message)
      await this.sendChannelMessage(message.channel_id, 
        '⚠️ Er ging iets mis bij het verwerken van je bericht. Probeer het later opnieuw.'
      ).catch(() => {})
    }
  }

  /**
   * Resolve a channel ID to a human-readable name via Discord API.
   * Caches results to avoid excessive API calls.
   */
  private async getChannelName(channelId: string): Promise<string> {
    // Check cache first
    const cached = this.channelNameCache.get(channelId)
    if (cached) return cached

    try {
      const response = await fetch(`https://discord.com/api/v10/channels/${channelId}`, {
        headers: {
          'Authorization': `Bot ${this.botToken}`,
          'User-Agent': 'DiscordBot (CodeVierOpsHub, 1.0.0)',
        },
      })
      if (response.ok) {
        const channel = await response.json() as { name?: string; type?: number }
        const name = channel.name || `channel-${channelId}`
        this.channelNameCache.set(channelId, name)
        return name
      }
    } catch (err) {
      console.error(`[DiscordBot] Failed to resolve channel name for ${channelId}:`, err)
    }

    // Fallback: use channel ID
    return `channel-${channelId}`
  }

  private async triggerTyping(channelId: string): Promise<void> {
    try {
      await fetch(`https://discord.com/api/v10/channels/${channelId}/typing`, {
        method: 'POST',
        headers: {
          'Authorization': `Bot ${this.botToken}`,
          'User-Agent': 'DiscordBot (CodeVierOpsHub, 1.0.0)',
        },
      })
    } catch {
      // Typing indicator is best-effort
    }
  }

  private splitMessage(text: string, maxLen: number): string[] {
    if (text.length <= maxLen) return [text]
    const chunks: string[] = []
    let remaining = text
    while (remaining.length > 0) {
      if (remaining.length <= maxLen) {
        chunks.push(remaining)
        break
      }
      // Try to split at newline
      let splitIdx = remaining.lastIndexOf('\n', maxLen)
      if (splitIdx < maxLen * 0.5) splitIdx = maxLen // No good newline, hard split
      chunks.push(remaining.substring(0, splitIdx))
      remaining = remaining.substring(splitIdx).replace(/^\n/, '')
    }
    return chunks
  }

  private identify(): void {
    console.log('[DiscordBot] Sending IDENTIFY')
    this.send({
      op: 2,
      d: {
        token: this.botToken,
        intents: (1 << 9) | (1 << 12) | (1 << 15), // GUILD_MESSAGES + DIRECT_MESSAGES + MESSAGE_CONTENT
        properties: {
          os: 'linux',
          browser: 'codevier-opshub',
          device: 'codevier-opshub',
        },
      },
    })
  }

  private resume(): void {
    console.log('[DiscordBot] Sending RESUME')
    this.send({
      op: 6,
      d: {
        token: this.botToken,
        session_id: this.sessionId,
        seq: this.sequence,
      },
    })
  }

  private sendHeartbeat(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send({
        op: 1,
        d: this.sequence,
      })
    }
  }

  private reconnect(): void {
    if (this.ws) {
      this.ws.close(1000, 'Reconnecting')
    }
  }

  private send(data: any): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data))
    }
  }
}

// Singleton instance
let discordBot: DiscordBot | null = null

export async function startDiscordBot(): Promise<void> {
  if (!discordBot) {
    try {
      const token = await settings.get('DISCORD_BOT_TOKEN') || process.env.DISCORD_BOT_TOKEN
      if (!token) {
        console.error('[DiscordBot] No DISCORD_BOT_TOKEN configured')
        return
      }
      discordBot = new DiscordBot(token)
      discordBot.start()
    } catch (error) {
      console.error('[DiscordBot] Failed to start:', error)
    }
  }
}

export function stopDiscordBot(): void {
  if (discordBot) {
    discordBot.stop()
    discordBot = null
  }
}