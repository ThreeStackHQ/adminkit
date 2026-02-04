import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { projectsRouter } from './routes/projects.js'
import { epicsRouter } from './routes/epics.js'
import { tasksRouter } from './routes/tasks.js'
import { githubRouter } from './routes/github.js'
import { moltbotWebhooksRouter } from './routes/moltbot-webhooks.js'
import { businessUnitsRouter } from './routes/businessUnits.js'
import { activityRouter } from './routes/activity.js'
import { moltbotRouter } from './routes/moltbot.js'
import { settingsRouter } from './routes/settings.js'
import { statsRouter } from './routes/stats.js'
import { usersRouter } from './routes/users.js'
import { authRouter } from './routes/auth.js'
import { commentsRouter } from './routes/comments.js'
import { quintRouter } from './routes/quint.js'
import { credentialsRouter } from './routes/credentials.js'
import { projectVariablesRouter } from './routes/projectVariables.js'
import { platformLinksRouter } from './routes/platformLinks.js'
import { discordRouter } from './routes/discord.js'
import { supportCodesRouter } from './routes/supportCodes.js'
import { reportsRouter } from './routes/reports.js'
import { uploadsRouter } from './routes/uploads.js'
import { chatRouter } from './routes/chat.js'
import { deploysRouter } from './routes/deploys.js'
import { messagesRouter } from './routes/messages.js'
import { notificationsRouter } from './routes/notifications.js'
import { reviewsRouter } from './routes/reviews.js'
import { memoryRouter } from './routes/memory.js'
import { meetingsRouter } from './routes/meetings.js'
import { timeEntriesRouter } from './routes/timeEntries.js'
import { branchesRouter } from './routes/branches.js'
import { releasesRouter } from './routes/releases.js'
import { aiModelsRouter } from './routes/aiModels.js'
import { playgroundRouter } from './routes/playground.js'
import { emailRouter } from './routes/email.js'
import { smsRouter } from './routes/sms.js'
import { healthRouter } from './routes/health.js'
import { auditLogsRouter } from './routes/audit-logs.js'
import { optionalAuth } from './middleware/auth.js'
import { startDiscordBot } from './services/discordBot.js'
import { startTelegramBot } from './services/telegramBot.js'
import { setupWebSocket } from './services/wsServer.js'

const app = express()
const PORT = process.env.PORT || 3001

// Middleware
app.use(cors())
// Raw body capture for Discord signature verification
app.use(express.json({
  verify: (req: any, _res, buf) => {
    req.rawBody = buf
  }
}))
app.use(optionalAuth)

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
app.use('/api/business-units', businessUnitsRouter)
app.use('/api/activity', activityRouter)
app.use('/api/moltbot', moltbotRouter)
app.use('/api/settings', settingsRouter)
app.use('/api/stats', statsRouter)
app.use('/api/users', usersRouter)
app.use('/api/auth', authRouter)
app.use('/api/comments', commentsRouter)
app.use('/api/credentials', credentialsRouter)
app.use('/api/projects/:id/variables', projectVariablesRouter)
app.use('/api/platform-link', platformLinksRouter)
app.use('/api/quint', quintRouter)
app.use('/api/discord', discordRouter)
app.use('/api/support-codes', supportCodesRouter)
app.use('/api/reports', reportsRouter)
app.use('/api/uploads', uploadsRouter)
app.use('/api/chat', chatRouter)
app.use('/api/webhooks', deploysRouter)
app.use('/api/messages', messagesRouter)
app.use('/api/notifications', notificationsRouter)
app.use('/api/reviews', reviewsRouter)
app.use('/api/memory', memoryRouter)
app.use('/api/meetings', meetingsRouter)
app.use('/api', timeEntriesRouter)
app.use('/api/branches', branchesRouter)
app.use('/api/releases', releasesRouter)
app.use('/api/ai', aiModelsRouter)
app.use('/api/playground', playgroundRouter)
app.use('/api/email', emailRouter)
app.use('/api/sms', smsRouter)
app.use('/api/health', healthRouter)
app.use('/api/audit-logs', auditLogsRouter)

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
    console.error(`Error on ${req.method} ${req.url}:`, err.stack || err.message)
    res.status(500).json({ error: 'Internal server error' })
  }
)

// Start server
const server = app.listen(PORT, () => {
  console.log(`🚀 CodeVier Ops Hub backend running on http://localhost:${PORT}`)
  console.log(`📊 Health check: http://localhost:${PORT}/health`)
  
  // Start Discord bot for auto-moderation + DMs
  if (process.env.DISCORD_BOT_TOKEN) {
    console.log('🤖 Starting Discord bot...')
    startDiscordBot()
  } else {
    console.warn('⚠️  DISCORD_BOT_TOKEN not found, Discord bot will not start')
  }

  // Start Telegram bot for Quint DMs
  if (process.env.QUINT_TELEGRAM_BOT_TOKEN) {
    console.log('📱 Starting Telegram bot...')
    startTelegramBot()
  } else {
    console.warn('⚠️  QUINT_TELEGRAM_BOT_TOKEN not found, Telegram bot will not start')
  }

  // Attach WebSocket server for live dashboard
  setupWebSocket(server)
})
