import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { projectsRouter } from './routes/projects.js'
import { epicsRouter } from './routes/epics.js'
import { tasksRouter } from './routes/tasks.js'
import { githubRouter } from './routes/github.js'
import { moltbotWebhooksRouter } from './routes/moltbot-webhooks.js'
import { provisioningRouter } from './routes/provisioning.js'

const app = express()
const PORT = process.env.PORT || 3001

// Middleware
app.use(cors())
app.use(express.json())

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '0.1.0',
  })
})

// API Routes
app.use('/api/projects', projectsRouter)
app.use('/api/epics', epicsRouter)
app.use('/api/tasks', tasksRouter)
app.use('/api/github', githubRouter)
app.use('/api/webhooks/moltbot', moltbotWebhooksRouter)
app.use('/api/provisioning', provisioningRouter)

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' })
})

// Error handler
app.use(
  (
    err: Error,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    console.error('Error:', err.message)
    res.status(500).json({ error: 'Internal server error' })
  }
)

// Start server
app.listen(PORT, () => {
  console.log(`🚀 CodeVier Ops Hub backend running on http://localhost:${PORT}`)
  console.log(`📊 Health check: http://localhost:${PORT}/health`)
})
