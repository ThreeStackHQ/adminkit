/**
 * Memory API routes for the Quint Memory Engine.
 * Provides endpoints for storing, searching, and managing memories.
 */

import { Router } from 'express'
import { quintAuth } from '../middleware/quint-auth.js'
import {
  addMemory,
  searchMemories,
  searchMemoriesMulti,
  getProfile,
  captureConversation,
  getSessionContext,
  deleteMemories,
  getMemoryStats,
} from '../services/memoryEngine.js'

export const memoryRouter = Router()

/**
 * POST /api/memory/add — Store a memory with auto-embedding.
 * Body: { content: string, containerTag: string, metadata?: object }
 * Auth: X-Quint-Key or Bearer token
 */
memoryRouter.post('/add', quintAuth, async (req, res) => {
  try {
    const { content, containerTag, metadata } = req.body

    if (!content || typeof content !== 'string') {
      return res.status(400).json({ error: 'content is required (string)' })
    }
    if (!containerTag || typeof containerTag !== 'string') {
      return res.status(400).json({ error: 'containerTag is required (string)' })
    }

    const id = await addMemory(content, containerTag, metadata)
    res.json({ ok: true, id })
  } catch (error: any) {
    console.error('[Memory API] Add failed:', error.message)
    res.status(500).json({ error: 'Failed to add memory', detail: error.message })
  }
})

/**
 * POST /api/memory/search — Semantic search across memories.
 * Body: { query: string, containerTag?: string, containerTags?: string[], limit?: number }
 * Auth: X-Quint-Key or Bearer token
 */
memoryRouter.post('/search', quintAuth, async (req, res) => {
  try {
    const { query, containerTag, containerTags, limit } = req.body

    if (!query || typeof query !== 'string') {
      return res.status(400).json({ error: 'query is required (string)' })
    }

    const maxResults = Math.min(limit || 10, 50)

    let memories
    if (containerTags && Array.isArray(containerTags) && containerTags.length > 0) {
      memories = await searchMemoriesMulti(query, containerTags, maxResults)
    } else {
      memories = await searchMemories(query, containerTag, maxResults)
    }

    res.json({ ok: true, count: memories.length, memories })
  } catch (error: any) {
    console.error('[Memory API] Search failed:', error.message)
    res.status(500).json({ error: 'Search failed', detail: error.message })
  }
})

/**
 * GET /api/memory/profile/:containerTag — Get profile for a container.
 * Query: ?query=optional_context_query
 * Auth: X-Quint-Key or Bearer token
 */
memoryRouter.get('/profile/:containerTag', quintAuth, async (req, res) => {
  try {
    const containerTag = decodeURIComponent(req.params.containerTag as string)
    const query = req.query.query as string | undefined

    const profile = await getProfile(containerTag, query)
    res.json({ ok: true, containerTag, profile })
  } catch (error: any) {
    console.error('[Memory API] Profile failed:', error.message)
    res.status(500).json({ error: 'Profile retrieval failed', detail: error.message })
  }
})

/**
 * POST /api/memory/capture — Capture a conversation turn.
 * Body: { sessionKey, userMessage, assistantResponse, metadata?: object }
 * Auth: X-Quint-Key or Bearer token (or internal call)
 */
memoryRouter.post('/capture', async (req, res) => {
  try {
    // Allow both authenticated and internal calls
    // Internal calls come from chat.ts without auth headers
    const { sessionKey, userMessage, assistantResponse, metadata } = req.body

    if (!sessionKey || !userMessage || !assistantResponse) {
      return res.status(400).json({
        error: 'sessionKey, userMessage, and assistantResponse are required',
      })
    }

    await captureConversation(sessionKey, userMessage, assistantResponse, metadata)
    res.json({ ok: true })
  } catch (error: any) {
    console.error('[Memory API] Capture failed:', error.message)
    res.status(500).json({ error: 'Capture failed', detail: error.message })
  }
})

/**
 * GET /api/memory/context/:containerTag — Get session context.
 * Query: ?prompt=current_user_prompt
 * Auth: X-Quint-Key or Bearer token
 */
memoryRouter.get('/context/:containerTag', quintAuth, async (req, res) => {
  try {
    const containerTag = decodeURIComponent(req.params.containerTag as string)
    const prompt = req.query.prompt as string | undefined

    const context = await getSessionContext(containerTag, prompt)
    res.json({ ok: true, containerTag, context })
  } catch (error: any) {
    console.error('[Memory API] Context failed:', error.message)
    res.status(500).json({ error: 'Context retrieval failed', detail: error.message })
  }
})

/**
 * GET /api/memory/stats — Get memory count by container tag.
 * Auth: X-Quint-Key or Bearer token
 */
memoryRouter.get('/stats', quintAuth, async (req, res) => {
  try {
    const stats = await getMemoryStats()
    res.json({ ok: true, stats })
  } catch (error: any) {
    console.error('[Memory API] Stats failed:', error.message)
    res.status(500).json({ error: 'Stats retrieval failed', detail: error.message })
  }
})

/**
 * DELETE /api/memory/:containerTag — Delete all memories for a container.
 * Auth: X-Quint-Key or Bearer token
 */
memoryRouter.delete('/:containerTag', quintAuth, async (req, res) => {
  try {
    const containerTag = decodeURIComponent(req.params.containerTag as string)
    const count = await deleteMemories(containerTag)
    res.json({ ok: true, deleted: count })
  } catch (error: any) {
    console.error('[Memory API] Delete failed:', error.message)
    res.status(500).json({ error: 'Delete failed', detail: error.message })
  }
})
