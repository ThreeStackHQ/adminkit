import 'dotenv/config'

const DISCORD_BOT_TOKEN = process.env.DISCORD_BOT_TOKEN
const DISCORD_APP_ID = process.env.DISCORD_APP_ID || '1466676320179191900'
const GUILD_ID = '1466680539330248756' // CodeVier Discord server

if (!DISCORD_BOT_TOKEN) {
  console.error('DISCORD_BOT_TOKEN environment variable is required')
  process.exit(1)
}

const commands = [
  {
    name: 'bug',
    description: 'Meld een bug voor een CodeVier project',
    type: 1, // CHAT_INPUT
    options: [{
      name: 'project',
      description: 'Het project waar de bug in zit',
      type: 3, // STRING
      required: true,
      autocomplete: true,
    }]
  },
  {
    name: 'feature',
    description: 'Dien een feature request in voor een CodeVier project',
    type: 1, // CHAT_INPUT
    options: [{
      name: 'project',
      description: 'Het project voor de feature request',
      type: 3, // STRING
      required: true,
      autocomplete: true,
    }]
  }
]

async function registerCommands() {
  const url = `https://discord.com/api/v10/applications/${DISCORD_APP_ID}/guilds/${GUILD_ID}/commands`
  
  console.log(`Registering ${commands.length} guild commands...`)
  console.log(`URL: ${url}`)
  
  try {
    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        'Authorization': `Bot ${DISCORD_BOT_TOKEN}`,
        'Content-Type': 'application/json',
        'User-Agent': 'CodeVierOpsHub/1.0.0',
      },
      body: JSON.stringify(commands),
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Discord API responded with ${response.status}: ${error}`)
    }

    const result = await response.json()
    console.log(`✅ Successfully registered ${result.length} commands:`)
    result.forEach((cmd: any) => {
      console.log(`   - /${cmd.name} (ID: ${cmd.id})`)
    })
  } catch (error) {
    console.error('❌ Failed to register commands:', error)
    process.exit(1)
  }
}

registerCommands()