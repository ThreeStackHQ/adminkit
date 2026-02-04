import { Router } from 'express'
import { db } from '../db/index.js'
import { sql } from 'drizzle-orm'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

export const healthRouter = Router()

// Server start time for uptime calculation
const startTime = Date.now()

// Read version from package.json
let version = 'unknown'
try {
  const packagePath = join(__dirname, '../../package.json')
  const packageJson = JSON.parse(readFileSync(packagePath, 'utf-8'))
  version = packageJson.version
} catch (error) {
  console.error('Failed to read package.json version:', error)
}

// Check database connection status
async function checkDatabaseHealth(): Promise<{ status: string; error?: string }> {
  try {
    // Simple query to check if database is responsive
    await db.execute(sql`SELECT 1`)
    return { status: 'connected' }
  } catch (error) {
    console.error('Database health check failed:', error)
    return {
      status: 'disconnected',
      error: error instanceof Error ? error.message : 'Unknown error',
    }
  }
}

// GET /api/health - Health check endpoint
healthRouter.get('/', async (req, res) => {
  try {
    const dbHealth = await checkDatabaseHealth()
    const uptime = Math.floor((Date.now() - startTime) / 1000)

    // Determine overall status
    const isHealthy = dbHealth.status === 'connected'
    const status = isHealthy ? 'ok' : 'degraded'

    const response = {
      status,
      database: dbHealth.status,
      uptime,
      version,
    }

    // Return 503 if any dependency is down
    const statusCode = isHealthy ? 200 : 503
    res.status(statusCode).json(response)
  } catch (error) {
    console.error('Health check error:', error)
    res.status(503).json({
      status: 'down',
      database: 'unknown',
      uptime: Math.floor((Date.now() - startTime) / 1000),
      version,
      error: error instanceof Error ? error.message : 'Unknown error',
    })
  }
})
