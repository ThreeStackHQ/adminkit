import { db, moltbotSessions, moltbotCommands } from '../db/index.js'
import { eq } from 'drizzle-orm'

// MoltBot service handles communication with the MoltBot Gateway
// This is the bridge between the Ops Hub and MoltBot's AI capabilities

const GATEWAY_URL = () => process.env.MOLTBOT_GATEWAY_URL || 'ws://localhost:18789'

interface MoltBotMessage {
  type: 'command' | 'chat' | 'status'
  sessionId: string
  content: string
  metadata?: Record<string, any>
}

interface MoltBotResponse {
  type: 'response' | 'progress' | 'error'
  commandId?: string
  content: string
  metadata?: Record<string, any>
}

// Create a new MoltBot session
export async function createSession(userId?: string, channel: 'web' | 'slack' | 'whatsapp' | 'discord' = 'web') {
  const [session] = await db
    .insert(moltbotSessions)
    .values({
      userId: userId || null,
      channel,
      active: true,
    } as any)
    .returning()

  return session
}

// End a MoltBot session
export async function endSession(sessionId: string) {
  await db
    .update(moltbotSessions)
    .set({
      active: false,
      lastActivity: new Date(),
    } as any)
    .where(eq(moltbotSessions.id, sessionId))
}

// Send a command to MoltBot and track it
export async function sendCommand(
  sessionId: string,
  command: string,
  payload?: Record<string, any>
) {
  // Store command in DB
  const [cmd] = await db
    .insert(moltbotCommands)
    .values({
      sessionId,
      command,
      payload: payload || null,
      status: 'pending',
    } as any)
    .returning()

  // Update session activity
  await db
    .update(moltbotSessions)
    .set({ lastActivity: new Date() } as any)
    .where(eq(moltbotSessions.id, sessionId))

  // TODO: Send to MoltBot Gateway via WebSocket
  // For now, return the command ID for tracking
  // The actual WebSocket connection will be implemented
  // when MoltBot Gateway is ready

  return {
    commandId: cmd.id,
    sessionId,
    command,
    status: 'pending' as const,
  }
}

// Get command status
export async function getCommandStatus(commandId: string) {
  const cmd = await db.query.moltbotCommands.findFirst({
    where: eq(moltbotCommands.id, commandId),
  })

  if (!cmd) return null

  return {
    id: cmd.id,
    command: cmd.command,
    status: cmd.status,
    result: cmd.result,
    error: cmd.errorMessage,
    createdAt: cmd.createdAt,
    completedAt: cmd.completedAt,
  }
}

// Get active session for a user
export async function getActiveSession(userId: string) {
  return db.query.moltbotSessions.findFirst({
    where: eq(moltbotSessions.userId, userId),
    orderBy: (sessions, { desc }) => [desc(sessions.lastActivity)],
  })
}

// Get session history (commands)
export async function getSessionHistory(sessionId: string) {
  const commands = await db.query.moltbotCommands.findMany({
    where: eq(moltbotCommands.sessionId, sessionId),
    orderBy: (cmds, { asc }) => [asc(cmds.createdAt)],
  })

  return commands.map((cmd) => ({
    id: cmd.id,
    command: cmd.command,
    status: cmd.status,
    result: cmd.result,
    error: cmd.errorMessage,
    createdAt: cmd.createdAt,
    completedAt: cmd.completedAt,
  }))
}

// Process a chat message (simple request-response for web chat)
export async function processChat(sessionId: string, message: string) {
  // Detect if message is a command
  const isCommand = detectCommand(message)

  if (isCommand) {
    return sendCommand(sessionId, isCommand.command, isCommand.payload)
  }

  // For regular chat, create a command record for the conversation
  const [cmd] = await db
    .insert(moltbotCommands)
    .values({
      sessionId,
      command: 'chat',
      payload: { message },
      status: 'pending',
    } as any)
    .returning()

  // TODO: Forward to MoltBot Gateway for AI processing
  // For now, return a placeholder

  return {
    commandId: cmd.id,
    sessionId,
    command: 'chat',
    status: 'pending' as const,
    message: 'Message queued for processing',
  }
}

// Simple command detection from natural language
function detectCommand(message: string): { command: string; payload: Record<string, any> } | null {
  const lower = message.toLowerCase().trim()

  // Create project
  if (lower.startsWith('create project') || lower.startsWith('maak project') || lower.startsWith('nieuw project')) {
    const name = message.replace(/^(create|maak|nieuw)\s+(project|een project)\s*/i, '').trim()
    return { command: 'create-project', payload: { name } }
  }

  // List projects
  if (lower.includes('list projects') || lower.includes('show projects') || lower.includes('toon projecten')) {
    return { command: 'list-projects', payload: {} }
  }

  // Project status
  if (lower.includes('status') && lower.includes('project')) {
    const name = message.replace(/.*(?:status|van|of|for)\s*/i, '').trim()
    return { command: 'get-project-status', payload: { name } }
  }

  // Create task
  if (lower.startsWith('create task') || lower.startsWith('maak taak') || lower.startsWith('nieuwe taak')) {
    const title = message.replace(/^(create|maak|nieuwe?)\s+(task|taak)\s*/i, '').trim()
    return { command: 'create-task', payload: { title } }
  }

  // Deploy
  if (lower.startsWith('deploy') || lower.includes('trigger deploy')) {
    const target = message.replace(/.*deploy\s*/i, '').trim()
    return { command: 'trigger-deployment', payload: { target } }
  }

  return null
}
