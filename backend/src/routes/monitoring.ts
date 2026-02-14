import { Router } from 'express'
import { Client } from 'ssh2'
import { readFileSync } from 'fs'
import pool from '../db/pool.js'

export const monitoringRouter = Router()

// ---- SSH Config ----
const VPS_HOST = process.env.VPS_HOST || '46.62.246.46'
const VPS_USER = process.env.VPS_USER || 'root'

async function getSSHKeyPath(): Promise<string> {
  // Try env var first
  if (process.env.VPS_SSH_KEY_PATH) return process.env.VPS_SSH_KEY_PATH

  // Try platform_settings
  try {
    const { rows } = await pool.query(
      `SELECT value FROM platform_settings WHERE key = 'VPS_SSH_KEY_PATH' LIMIT 1`
    )
    if (rows[0]?.value) return rows[0].value
  } catch {}

  // Default path
  return process.env.HOME
    ? `${process.env.HOME}/.ssh/id_rsa`
    : '/root/.ssh/id_rsa'
}

function sshExec(command: string): Promise<string> {
  return new Promise(async (resolve, reject) => {
    let keyPath: string
    try {
      keyPath = await getSSHKeyPath()
    } catch (err) {
      return reject(new Error('Failed to get SSH key path'))
    }

    let privateKey: Buffer
    try {
      privateKey = readFileSync(keyPath)
    } catch (err) {
      return reject(new Error(`SSH key not found at ${keyPath}`))
    }

    const conn = new Client()
    const timeout = setTimeout(() => {
      conn.end()
      reject(new Error('SSH connection timeout'))
    }, 10_000)

    conn
      .on('ready', () => {
        conn.exec(command, (err, stream) => {
          if (err) {
            clearTimeout(timeout)
            conn.end()
            return reject(err)
          }

          let output = ''
          let stderr = ''
          stream
            .on('data', (data: Buffer) => { output += data.toString() })
            .stderr.on('data', (data: Buffer) => { stderr += data.toString() })

          stream.on('close', () => {
            clearTimeout(timeout)
            conn.end()
            resolve(output.trim())
          })
        })
      })
      .on('error', (err) => {
        clearTimeout(timeout)
        reject(err)
      })
      .connect({
        host: VPS_HOST,
        port: 22,
        username: VPS_USER,
        privateKey,
      })
  })
}

// ---- Cache ----
interface CacheEntry<T> {
  data: T
  cachedAt: number
}
const cache = new Map<string, CacheEntry<any>>()
const CACHE_TTL = 30_000 // 30 seconds

function getCached<T>(key: string): T | null {
  const entry = cache.get(key)
  if (!entry) return null
  if (Date.now() - entry.cachedAt > CACHE_TTL) {
    cache.delete(key)
    return null
  }
  return entry.data
}

function setCache<T>(key: string, data: T): void {
  cache.set(key, { data, cachedAt: Date.now() })
}

// ---- GET /api/monitoring/system ----
monitoringRouter.get('/system', async (_req, res) => {
  try {
    const cached = getCached<any>('system')
    if (cached) return res.json(cached)

    const [cpuRaw, memRaw, diskRaw, uptimeRaw, loadRaw] = await Promise.all([
      sshExec("top -bn1 | grep 'Cpu(s)' | awk '{print $2}'"),
      sshExec("free -b | awk '/Mem:/ {printf \"%s %s %s\", $2, $3, $7}'"),
      sshExec("df -B1 / | awk 'NR==2 {printf \"%s %s %s\", $2, $3, $5}'"),
      sshExec("uptime -s"),
      sshExec("cat /proc/loadavg | awk '{print $1, $2, $3}'"),
    ])

    const memParts = memRaw.split(' ')
    const diskParts = diskRaw.split(' ')
    const loadParts = loadRaw.split(' ')

    const data = {
      cpu: parseFloat(cpuRaw) || 0,
      memory: {
        total: parseInt(memParts[0]) || 0,
        used: parseInt(memParts[1]) || 0,
        available: parseInt(memParts[2]) || 0,
      },
      disk: {
        total: parseInt(diskParts[0]) || 0,
        used: parseInt(diskParts[1]) || 0,
        percent: parseInt(diskParts[2]) || 0,
      },
      uptime: uptimeRaw,
      loadAvg: loadParts.map(Number),
    }

    setCache('system', data)
    res.json(data)
  } catch (error: any) {
    console.error('Error fetching system metrics:', error.message)
    res.status(500).json({ error: 'Failed to fetch system metrics' })
  }
})

// ---- GET /api/monitoring/containers ----
monitoringRouter.get('/containers', async (_req, res) => {
  try {
    const cached = getCached<any>('containers')
    if (cached) return res.json(cached)

    const raw = await sshExec('docker ps -a --format "{{json .}}"')
    const containers = raw
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        try {
          const c = JSON.parse(line)
          return {
            name: c.Names,
            image: c.Image,
            status: c.Status,
            state: c.State,
            ports: c.Ports,
            created: c.CreatedAt,
          }
        } catch {
          return null
        }
      })
      .filter(Boolean)

    setCache('containers', containers)
    res.json(containers)
  } catch (error: any) {
    console.error('Error fetching containers:', error.message)
    res.status(500).json({ error: 'Failed to fetch containers' })
  }
})

// ---- GET /api/monitoring/gateways ----
monitoringRouter.get('/gateways', async (_req, res) => {
  try {
    const cached = getCached<any>('gateways')
    if (cached) return res.json(cached)

    const checkPort = async (port: number, name: string) => {
      try {
        const controller = new AbortController()
        const timeout = setTimeout(() => controller.abort(), 3000)
        const r = await fetch(`http://${VPS_HOST}:${port}/health`, {
          signal: controller.signal,
        })
        clearTimeout(timeout)
        if (r.ok) {
          const body = await r.json().catch(() => ({})) as any
          return {
            name,
            online: true,
            pid: body.pid || null,
            memory: body.memory || null,
            uptime: body.uptime || null,
          }
        }
        return { name, online: false, pid: null, memory: null, uptime: null }
      } catch {
        return { name, online: false, pid: null, memory: null, uptime: null }
      }
    }

    const [quint, sonnet] = await Promise.all([
      checkPort(41937, 'quint'),
      checkPort(41960, 'sonnet'),
    ])

    const data = { quint, sonnet }
    setCache('gateways', data)
    res.json(data)
  } catch (error: any) {
    console.error('Error fetching gateways:', error.message)
    res.status(500).json({ error: 'Failed to fetch gateway status' })
  }
})

// ---- GET /api/monitoring/oauth ----
monitoringRouter.get('/oauth', async (_req, res) => {
  try {
    const cached = getCached<any>('oauth')
    if (cached) return res.json(cached)

    // Try reading from OpsHub's own platform_settings
    const { rows } = await pool.query(
      `SELECT value FROM platform_settings WHERE key = 'CLAUDE_OAUTH_CREDENTIALS' LIMIT 1`
    )

    if (rows[0]?.value) {
      let creds: any
      try {
        creds = typeof rows[0].value === 'string' ? JSON.parse(rows[0].value) : rows[0].value
      } catch {
        return res.json({ status: 'unknown', expiresAt: null, expiresIn: null, lastSync: null })
      }

      const expiresAt = creds.expiresAt || creds.expires_at || null
      const lastSync = creds.lastSync || creds.updated_at || null
      const expiresIn = expiresAt ? Math.max(0, new Date(expiresAt).getTime() - Date.now()) : null

      const data = {
        status: expiresIn && expiresIn > 0 ? 'valid' : 'expired',
        expiresAt,
        expiresIn,
        lastSync,
      }
      setCache('oauth', data)
      return res.json(data)
    }

    res.json({ status: 'unknown', expiresAt: null, expiresIn: null, lastSync: null })
  } catch (error: any) {
    console.error('Error fetching OAuth status:', error.message)
    res.status(500).json({ error: 'Failed to fetch OAuth status' })
  }
})
