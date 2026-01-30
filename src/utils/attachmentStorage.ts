import fs from 'fs'
import path from 'path'
import crypto from 'crypto'

const UPLOADS_DIR = process.env.UPLOADS_DIR || '/data/uploads'

// Ensure uploads directory exists
function ensureDir() {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true })
  }
}

/**
 * Download a Discord CDN attachment and store locally.
 * Returns the local path relative to UPLOADS_DIR (e.g. "abc123.png")
 */
export async function downloadAndStore(url: string, originalFilename: string): Promise<{
  storedFilename: string
  contentType: string
  size: number
}> {
  ensureDir()

  // Generate unique filename
  const ext = path.extname(originalFilename) || guessExtension(url)
  const hash = crypto.randomBytes(12).toString('hex')
  const storedFilename = `${hash}${ext}`
  const filePath = path.join(UPLOADS_DIR, storedFilename)

  // Download
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) })
  if (!res.ok) {
    throw new Error(`Failed to download attachment: ${res.status} ${res.statusText}`)
  }

  const contentType = res.headers.get('content-type') || 'application/octet-stream'
  const buffer = Buffer.from(await res.arrayBuffer())

  // Write to disk
  fs.writeFileSync(filePath, buffer)
  console.log(`[Storage] Saved ${originalFilename} → ${storedFilename} (${buffer.length} bytes)`)

  return {
    storedFilename,
    contentType,
    size: buffer.length,
  }
}

/**
 * Process an array of Discord attachments, download each, return updated array
 * with local URLs instead of Discord CDN URLs.
 */
export async function processAttachments(
  attachments: Array<{ url: string; filename: string; contentType?: string }>,
  baseUrl: string
): Promise<Array<{ url: string; filename: string; contentType: string; originalUrl: string }>> {
  const results = []

  for (const att of attachments) {
    try {
      const stored = await downloadAndStore(att.url, att.filename)
      results.push({
        url: `${baseUrl}/api/uploads/${stored.storedFilename}`,
        filename: att.filename,
        contentType: stored.contentType,
        originalUrl: att.url,
      })
    } catch (e: any) {
      console.error(`[Storage] Failed to download ${att.filename}: ${e.message}`)
      // Keep original URL as fallback
      results.push({
        url: att.url,
        filename: att.filename,
        contentType: att.contentType || 'application/octet-stream',
        originalUrl: att.url,
      })
    }
  }

  return results
}

/**
 * Serve an uploaded file
 */
export function getFilePath(filename: string): string | null {
  // Sanitize — no path traversal
  const sanitized = path.basename(filename)
  const filePath = path.join(UPLOADS_DIR, sanitized)
  if (fs.existsSync(filePath)) {
    return filePath
  }
  return null
}

function guessExtension(url: string): string {
  const pathname = new URL(url).pathname
  const ext = path.extname(pathname)
  if (ext) return ext
  return '.bin'
}
