/**
 * Embeddings service for the Quint Memory Engine.
 * Uses Google Gemini gemini-embedding-001 model for generating embeddings.
 * Falls back gracefully if API key is not configured.
 */
import * as settings from './platformSettingsService.js'

const EMBEDDING_MODEL = 'gemini-embedding-001'
const EMBEDDING_DIM = 3072

/**
 * Generate an embedding vector for the given text using Gemini.
 * Returns a float array of dimension 768.
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  const GEMINI_API_KEY = await settings.get('GEMINI_API_KEY') || ''
  if (!GEMINI_API_KEY) {
    console.warn('[Embeddings] No GEMINI_API_KEY configured, returning zero vector')
    return new Array(EMBEDDING_DIM).fill(0)
  }

  // Truncate very long text (model has token limits)
  const truncated = text.length > 8000 ? text.substring(0, 8000) : text

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:embedContent?key=${GEMINI_API_KEY}`

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: `models/${EMBEDDING_MODEL}`,
      content: { parts: [{ text: truncated }] },
    }),
  })

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`Gemini embedding API error ${res.status}: ${err}`)
  }

  const data = (await res.json()) as any
  const values = data?.embedding?.values
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error('Gemini returned empty embedding')
  }

  return values
}

/**
 * Convert a number array to pgvector string format: [0.1,0.2,...]
 */
export function toPgVector(embedding: number[]): string {
  return `[${embedding.join(',')}]`
}
