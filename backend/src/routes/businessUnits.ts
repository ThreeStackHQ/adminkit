import { Router } from 'express'
import { db, businessUnits } from '../db/index.js'
import { eq } from 'drizzle-orm'
import { z } from 'zod'

export const businessUnitsRouter = Router()

// GET /api/business-units - List all business units
businessUnitsRouter.get('/', async (req, res) => {
  try {
    const units = await db.query.businessUnits.findMany({
      with: { projects: true },
    })

    res.json(
      units.map((u) => ({
        ...u,
        projectCount: u.projects.length,
        projects: undefined,
      }))
    )
  } catch (error) {
    console.error('Error fetching business units:', error)
    res.status(500).json({ error: 'Failed to fetch business units' })
  }
})

// POST /api/business-units - Create business unit
businessUnitsRouter.post('/', async (req, res) => {
  try {
    const schema = z.object({
      name: z.string().min(1).max(255),
      slug: z.string().min(1).max(100),
    })

    const validation = schema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { name, slug } = validation.data
    const [unit] = await db
      .insert(businessUnits)
      .values({ name, slug })
      .returning()

    res.status(201).json(unit)
  } catch (error) {
    console.error('Error creating business unit:', error)
    res.status(500).json({ error: 'Failed to create business unit' })
  }
})

// POST /api/business-units/seed - Seed default business units
businessUnitsRouter.post('/seed', async (req, res) => {
  try {
    const defaults = [
      { name: 'CodeVier Operations Hub', slug: 'codevier' },
      { name: 'SolveMatiq', slug: 'solvematiq' },
      { name: 'ServeMatiq', slug: 'servematiq' },
    ]

    const results = []
    for (const unit of defaults) {
      const existing = await db.query.businessUnits.findFirst({
        where: eq(businessUnits.slug, unit.slug),
      })

      if (!existing) {
        const [created] = await db.insert(businessUnits).values({ name: unit.name, slug: unit.slug }).returning()
        results.push({ ...created, status: 'created' })
      } else {
        results.push({ ...existing, status: 'exists' })
      }
    }

    res.json({ units: results })
  } catch (error) {
    console.error('Error seeding business units:', error)
    res.status(500).json({ error: 'Failed to seed business units' })
  }
})
