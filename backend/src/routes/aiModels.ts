import { Router } from 'express'
import { and, eq, sql } from 'drizzle-orm'
import { db, aiChannelSettings } from '../db/index.js'
import { requireAuth } from '../middleware/auth.js'

export const aiModelsRouter = Router()

// GET /api/ai/channels — list all channel model configs
aiModelsRouter.get('/channels', requireAuth, async (_req, res) => {
  const rows = await db.query.aiChannelSettings.findMany({
    orderBy: (t, { asc }) => [asc(t.channelType), asc(t.channelId)],
  })
  res.json(rows)
})

// POST /api/ai/bootstrap — ensure known channels have a config row
aiModelsRouter.post('/bootstrap', requireAuth, async (_req, res) => {
  const seeds: Array<Partial<typeof aiChannelSettings.$inferInsert>> = [
    {
      channelType: 'opshub',
      channelId: null,
      label: 'OpsHub backend',
    },
    {
      channelType: 'telegram',
      channelId: '345735817',
      label: 'Telegram DM Ruud',
    },
    {
      channelType: 'quintcoder',
      channelId: 'global',
      label: 'QuintCoder VS Code',
    },
    {
      channelType: 'discord',
      channelId: '1466730628958388410',
      label: '#support-codevier',
    },
    {
      channelType: 'discord',
      channelId: '1466751092086931551',
      label: '#feature-requests',
    },
  ]

  const created: any[] = []

  for (const seed of seeds) {
    const existing = await db.query.aiChannelSettings.findFirst({
      where: and(
        eq(aiChannelSettings.channelType, seed.channelType as any),
        seed.channelId ? eq(aiChannelSettings.channelId, seed.channelId as any) : sql`ai_channel_settings.channel_id IS NULL`,
      ),
    })
    if (existing) continue

    const [row] = await db
      .insert(aiChannelSettings)
      .values({
        channelType: seed.channelType,
        channelId: seed.channelId || null,
        label: seed.label || null,
        primaryModel: 'anthropic/claude-opus-4-5',
        fallbackModel: 'openai-codex/gpt-5.1',
        enabled: true,
      } as any)
      .returning()
    created.push(row)
  }

  res.json({ created })
})

// POST /api/ai/channels — create new config
aiModelsRouter.post('/channels', requireAuth, async (req, res) => {
  const { channelType, channelId, label, primaryModel, fallbackModel, enabled } = req.body || {}

  if (!channelType || !primaryModel) {
    return res.status(400).json({ error: 'channelType and primaryModel are required' })
  }

  const [created] = await db
    .insert(aiChannelSettings)
    .values({
      channelType,
      channelId: channelId || null,
      label: label || null,
      primaryModel,
      fallbackModel: fallbackModel || null,
      enabled: enabled !== false,
    } as any)
    .returning()

  res.status(201).json(created)
})

// PATCH /api/ai/channels/:id — update config
aiModelsRouter.patch('/channels/:id', requireAuth, async (req, res) => {
  const { id } = req.params
  const existing = await db.query.aiChannelSettings.findFirst({ where: eq(aiChannelSettings.id, id) })
  if (!existing) return res.status(404).json({ error: 'Not found' })

  const { channelType, channelId, label, primaryModel, fallbackModel, enabled } = req.body || {}

  const patch: any = {
    updatedAt: new Date(),
  }
  if (channelType !== undefined) patch.channelType = channelType
  if (channelId !== undefined) patch.channelId = channelId || null
  if (label !== undefined) patch.label = label
  if (primaryModel !== undefined) patch.primaryModel = primaryModel
  if (fallbackModel !== undefined) patch.fallbackModel = fallbackModel || null
  if (enabled !== undefined) patch.enabled = !!enabled

  const [updated] = await db.update(aiChannelSettings).set(patch).where(eq(aiChannelSettings.id, id)).returning()
  res.json(updated)
})

// DELETE /api/ai/channels/:id — optional cleanup
aiModelsRouter.delete('/channels/:id', requireAuth, async (req, res) => {
  const { id } = req.params
  await db.delete(aiChannelSettings).where(eq(aiChannelSettings.id, id))
  res.json({ ok: true })
})
