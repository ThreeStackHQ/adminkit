import 'dotenv/config';
import { createApp } from './app.js';
import { startDiscordBot } from './services/discordBot.js';
import { startTelegramBot } from './services/telegramBot.js';
import { setupWebSocket } from './services/wsServer.js';

const app = createApp();
const PORT = process.env.PORT || 3001;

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
