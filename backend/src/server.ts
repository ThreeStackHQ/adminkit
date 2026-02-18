import 'dotenv/config';
import { createApp } from './app.js';
import { startDiscordBot } from './services/discordBot.js';
import { startTelegramBot } from './services/telegramBot.js';
import { setupWebSocket } from './services/wsServer.js';
import { startOfficeBroadcaster } from './services/officeBroadcaster.js';

const app = createApp();
const PORT = process.env.PORT || 3001;

// Start server
const server = app.listen(PORT, () => {
  console.log(`🚀 CodeVier Ops Hub backend running on http://localhost:${PORT}`)
  console.log(`📊 Health check: http://localhost:${PORT}/health`)

  // Start Discord bot — reads token from DB (platform_settings), env var is fallback
  startDiscordBot().catch(err => {
    console.warn('⚠️  Discord bot failed to start:', err.message)
  })

  // Start Telegram bot — reads token from DB (platform_settings), env var is fallback
  startTelegramBot()

  // Attach WebSocket server for live dashboard
  setupWebSocket(server)

  // Start office status broadcaster (pushes changes via WS)
  startOfficeBroadcaster()
})
