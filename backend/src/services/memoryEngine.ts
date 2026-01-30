/**
 * Quint Memory Engine — core service for semantic memory storage and retrieval.
 * Uses pgvector for similarity search and OpenAI embeddings.
 */

import pool from '../db/pool.js'
import { generateEmbedding, toPgVector } from './embeddings.js'

// ============================================
// Types
// ============================================

export interface Memory {
  id: string
  containerTag: string
  content: string
  summary: string | null
  metadata: Record<string, any>
  similarity?: number
  createdAt: Date
  updatedAt: Date
}

// ============================================
// Core Functions
// ============================================

/**
 * Store a memory with auto-embedding.
 * Returns the UUID of the created memory.
 */
export async function addMemory(
  content: string,
  containerTag: string,
  metadata?: Record<string, any>
): Promise<string> {
  try {
    const embedding = await generateEmbedding(content)
    const vectorStr = toPgVector(embedding)

    // Extract a brief summary (first 200 chars or first paragraph)
    const summary = extractSummary(content)

    const { rows } = await pool.query(
      `INSERT INTO memories (container_tag, content, summary, embedding, metadata)
       VALUES ($1, $2, $3, $4::vector, $5::jsonb)
       RETURNING id`,
      [containerTag, content, summary, vectorStr, JSON.stringify(metadata || {})]
    )

    console.log(`[MemoryEngine] Stored memory ${rows[0].id} in ${containerTag}`)
    return rows[0].id
  } catch (error: any) {
    console.error('[MemoryEngine] Failed to add memory:', error.message)
    throw error
  }
}

/**
 * Search memories by semantic similarity.
 * Optionally filter by container_tag.
 */
export async function searchMemories(
  query: string,
  containerTag?: string,
  limit: number = 10
): Promise<Memory[]> {
  try {
    const embedding = await generateEmbedding(query)
    const vectorStr = toPgVector(embedding)

    let sql: string
    let params: any[]

    if (containerTag) {
      sql = `
        SELECT id, container_tag, content, summary, metadata,
               1 - (embedding <=> $1::vector) as similarity,
               created_at, updated_at
        FROM memories
        WHERE container_tag = $2
          AND embedding IS NOT NULL
        ORDER BY embedding <=> $1::vector
        LIMIT $3
      `
      params = [vectorStr, containerTag, limit]
    } else {
      sql = `
        SELECT id, container_tag, content, summary, metadata,
               1 - (embedding <=> $1::vector) as similarity,
               created_at, updated_at
        FROM memories
        WHERE embedding IS NOT NULL
        ORDER BY embedding <=> $1::vector
        LIMIT $2
      `
      params = [vectorStr, limit]
    }

    const { rows } = await pool.query(sql, params)

    return rows.map(mapRow)
  } catch (error: any) {
    console.error('[MemoryEngine] Search failed:', error.message)
    throw error
  }
}

/**
 * Search across multiple container tags.
 */
export async function searchMemoriesMulti(
  query: string,
  containerTags: string[],
  limit: number = 10
): Promise<Memory[]> {
  try {
    const embedding = await generateEmbedding(query)
    const vectorStr = toPgVector(embedding)

    // Build placeholders for IN clause: $2, $3, $4...
    const placeholders = containerTags.map((_, i) => `$${i + 2}`).join(', ')

    const sql = `
      SELECT id, container_tag, content, summary, metadata,
             1 - (embedding <=> $1::vector) as similarity,
             created_at, updated_at
      FROM memories
      WHERE container_tag IN (${placeholders})
        AND embedding IS NOT NULL
      ORDER BY embedding <=> $1::vector
      LIMIT $${containerTags.length + 2}
    `

    const { rows } = await pool.query(sql, [vectorStr, ...containerTags, limit])
    return rows.map(mapRow)
  } catch (error: any) {
    console.error('[MemoryEngine] Multi-search failed:', error.message)
    throw error
  }
}

/**
 * Get profile for a container: static facts + recent dynamic context.
 */
export async function getProfile(
  containerTag: string,
  query?: string
): Promise<{ static: string[]; dynamic: string[]; relevant: Memory[] }> {
  // Get recent memories (dynamic context)
  const { rows: recentRows } = await pool.query(
    `SELECT id, container_tag, content, summary, metadata, created_at, updated_at
     FROM memories
     WHERE container_tag = $1
     ORDER BY created_at DESC
     LIMIT 20`,
    [containerTag]
  )

  const recent = recentRows.map(mapRow)

  // Get semantically relevant memories if query provided
  let relevant: Memory[] = []
  if (query) {
    relevant = await searchMemories(query, containerTag, 5)
  }

  // Extract static facts (patterns that appear across multiple memories)
  const staticFacts = extractStaticFacts(recent)

  // Extract dynamic context (recent activity summary)
  const dynamicContext = extractDynamicContext(recent)

  return {
    static: staticFacts,
    dynamic: dynamicContext,
    relevant,
  }
}

/**
 * Capture a conversation turn.
 * Extracts key points and stores them as memories.
 */
export async function captureConversation(
  sessionKey: string,
  userMessage: string,
  assistantResponse: string,
  metadata?: Record<string, any>
): Promise<void> {
  try {
    // Skip very short or trivial exchanges
    if (userMessage.length < 10 && assistantResponse.length < 20) return

    // Extract key points from the exchange
    const keyPoints = extractKeyPoints(userMessage, assistantResponse)
    if (!keyPoints) return

    // Determine container tags
    const tags = determineContainerTags(sessionKey, metadata)

    // Build the memory content
    const content = keyPoints

    const memMetadata = {
      ...metadata,
      session_key: sessionKey,
      type: 'conversation',
      user_message_length: userMessage.length,
      assistant_response_length: assistantResponse.length,
      captured_at: new Date().toISOString(),
    }

    // Store under each relevant container tag
    for (const tag of tags) {
      await addMemory(content, tag, memMetadata)
    }

    console.log(`[MemoryEngine] Captured conversation in ${tags.join(', ')}`)
  } catch (error: any) {
    // Don't let memory failures break the chat flow
    console.error('[MemoryEngine] Capture failed (non-fatal):', error.message)
  }
}

/**
 * Get context for a new session.
 * Returns a formatted text block with relevant memories.
 */
export async function getSessionContext(
  containerTag: string,
  currentPrompt?: string
): Promise<string> {
  const parts: string[] = []

  // Get profile for this container
  const profile = await getProfile(containerTag, currentPrompt)

  // Add static facts
  if (profile.static.length > 0) {
    parts.push('**Known facts:**')
    parts.push(profile.static.map(f => `- ${f}`).join('\n'))
  }

  // Add recent dynamic context
  if (profile.dynamic.length > 0) {
    parts.push('\n**Recent context:**')
    parts.push(profile.dynamic.map(d => `- ${d}`).join('\n'))
  }

  // Add relevant memories if we have a prompt
  if (profile.relevant.length > 0) {
    parts.push('\n**Relevant memories:**')
    for (const mem of profile.relevant.slice(0, 3)) {
      const sim = mem.similarity ? ` (${Math.round(mem.similarity * 100)}% match)` : ''
      parts.push(`- ${mem.summary || mem.content.substring(0, 200)}${sim}`)
    }
  }

  return parts.join('\n')
}

/**
 * Delete memories by container tag (cleanup utility).
 */
export async function deleteMemories(containerTag: string): Promise<number> {
  const { rows } = await pool.query(
    `DELETE FROM memories WHERE container_tag = $1 RETURNING id`,
    [containerTag]
  )
  return rows.length
}

/**
 * Get memory count by container tag.
 */
export async function getMemoryStats(): Promise<Record<string, number>> {
  const { rows } = await pool.query(
    `SELECT container_tag, COUNT(*)::int as count
     FROM memories
     GROUP BY container_tag
     ORDER BY count DESC`
  )
  const stats: Record<string, number> = {}
  for (const row of rows) {
    stats[row.container_tag] = row.count
  }
  return stats
}

// ============================================
// Helper Functions
// ============================================

function mapRow(row: any): Memory {
  return {
    id: row.id,
    containerTag: row.container_tag,
    content: row.content,
    summary: row.summary,
    metadata: row.metadata || {},
    similarity: row.similarity ? parseFloat(row.similarity) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function extractSummary(content: string): string {
  // Take first paragraph or first 300 chars
  const firstPara = content.split('\n\n')[0]
  if (firstPara.length <= 300) return firstPara
  return firstPara.substring(0, 297) + '...'
}

function extractKeyPoints(userMessage: string, assistantResponse: string): string | null {
  // Build a concise representation of the exchange
  const parts: string[] = []

  // User's question/request (truncated)
  const userPart = userMessage.length > 500
    ? userMessage.substring(0, 500) + '...'
    : userMessage
  parts.push(`User: ${userPart}`)

  // Extract key info from assistant response
  // Skip if response is just acknowledgment
  if (assistantResponse.length < 30 &&
      /^(ok|sure|done|got it|will do|noted)/i.test(assistantResponse)) {
    return null
  }

  // For longer responses, extract summary
  if (assistantResponse.length > 1000) {
    // Take first paragraph + any bullet points or key lines
    const lines = assistantResponse.split('\n')
    const keyLines = lines.filter(l =>
      l.startsWith('- ') || l.startsWith('* ') || l.startsWith('• ') ||
      l.startsWith('1.') || l.startsWith('##') ||
      l.includes(':') && l.length < 100
    ).slice(0, 10)

    const firstPara = assistantResponse.split('\n\n')[0]
    parts.push(`Assistant summary: ${firstPara.substring(0, 300)}`)
    if (keyLines.length > 0) {
      parts.push(`Key points:\n${keyLines.join('\n')}`)
    }
  } else {
    parts.push(`Assistant: ${assistantResponse}`)
  }

  return parts.join('\n\n')
}

function determineContainerTags(sessionKey: string, metadata?: Record<string, any>): string[] {
  const tags: string[] = ['team:general']

  // Extract platform from session key
  // Format: agent:main:opshub-chat, agent:main:telegram:dm:345735817, etc.
  if (sessionKey.includes('opshub')) {
    tags.push('platform:opshub')
  } else if (sessionKey.includes('telegram')) {
    tags.push('platform:telegram')
  } else if (sessionKey.includes('discord')) {
    tags.push('platform:discord')
  }

  // Add user-specific tag if we know the user
  if (metadata?.userName) {
    tags.push(`user:${metadata.userName.toLowerCase()}`)
  } else if (metadata?.userEmail) {
    const name = metadata.userEmail.split('@')[0]
    tags.push(`user:${name.toLowerCase()}`)
  }

  // Add project-specific tag if determinable
  if (metadata?.projectSlug) {
    tags.push(`project:${metadata.projectSlug}`)
  } else if (metadata?.page?.includes('/projects/')) {
    // Try to extract project from page context
    tags.push('platform:opshub')
  }

  return [...new Set(tags)] // deduplicate
}

function extractStaticFacts(memories: Memory[]): string[] {
  // Look for patterns in content that suggest preferences or facts
  const facts: string[] = []

  // Group by content similarity and extract recurring themes
  const contentMap = new Map<string, number>()
  for (const mem of memories) {
    const summary = mem.summary || mem.content.substring(0, 100)
    // Simple keyword extraction
    const words = summary.toLowerCase().split(/\s+/)
    for (const word of words) {
      if (word.length > 4) {
        contentMap.set(word, (contentMap.get(word) || 0) + 1)
      }
    }
  }

  // Find recurring keywords (appear in 30%+ of memories)
  const threshold = Math.max(2, memories.length * 0.3)
  const recurring = [...contentMap.entries()]
    .filter(([_, count]) => count >= threshold)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word]) => word)

  if (recurring.length > 0) {
    facts.push(`Recurring topics: ${recurring.join(', ')}`)
  }

  return facts
}

function extractDynamicContext(memories: Memory[]): string[] {
  const context: string[] = []

  // Last 5 memories as dynamic context
  for (const mem of memories.slice(0, 5)) {
    const summary = mem.summary || mem.content.substring(0, 150)
    const age = getTimeAgo(mem.createdAt)
    context.push(`[${age}] ${summary}`)
  }

  return context
}

function getTimeAgo(date: Date): string {
  const now = new Date()
  const diff = now.getTime() - new Date(date).getTime()
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (days > 0) return `${days}d ago`
  if (hours > 0) return `${hours}h ago`
  if (minutes > 0) return `${minutes}m ago`
  return 'just now'
}
