import { Router } from 'express'
import pool from '../db/pool.js'

export const searchRouter = Router()

interface SearchResult {
  type: string
  id: string
  title: string
  subtitle: string | null
  href: string
  icon: string
}

// GET /api/search?q=query — Search across all entities
searchRouter.get('/', async (req, res) => {
  try {
    const q = (req.query.q as string || '').trim()
    if (q.length < 2) {
      return res.json([])
    }

    const pattern = `%${q}%`
    const results: SearchResult[] = []

    // Run all searches in parallel
    const [tasksRes, projectsRes, ideasRes, epicsRes, branchesRes, meetingsRes, reportsRes] =
      await Promise.all([
        pool.query(
          `SELECT id, title, display_id, status FROM tasks WHERE title ILIKE $1 OR display_id ILIKE $1 ORDER BY updated_at DESC LIMIT 5`,
          [pattern]
        ),
        pool.query(
          `SELECT id, name, slug FROM projects WHERE name ILIKE $1 OR slug ILIKE $1 ORDER BY updated_at DESC LIMIT 5`,
          [pattern]
        ),
        pool.query(
          `SELECT id, title, display_id FROM ideas WHERE title ILIKE $1 OR display_id ILIKE $1 ORDER BY created_at DESC LIMIT 5`,
          [pattern]
        ),
        pool.query(
          `SELECT id, title, display_id FROM epics WHERE title ILIKE $1 OR display_id ILIKE $1 ORDER BY created_at DESC LIMIT 5`,
          [pattern]
        ),
        pool.query(
          `SELECT id, name, project_id FROM branches WHERE name ILIKE $1 ORDER BY updated_at DESC LIMIT 5`,
          [pattern]
        ),
        pool.query(
          `SELECT id, title FROM meetings WHERE title ILIKE $1 ORDER BY created_at DESC LIMIT 5`,
          [pattern]
        ),
        pool.query(
          `SELECT id, display_id, description FROM bug_reports WHERE description ILIKE $1 OR display_id ILIKE $1 ORDER BY created_at DESC LIMIT 5`,
          [pattern]
        ),
      ])

    for (const t of tasksRes.rows) {
      results.push({
        type: 'task',
        id: t.id,
        title: t.display_id ? `${t.display_id} — ${t.title}` : t.title,
        subtitle: t.status,
        href: `/tasks?selected=${t.id}`,
        icon: 'task_alt',
      })
    }

    for (const p of projectsRes.rows) {
      results.push({
        type: 'project',
        id: p.id,
        title: p.name,
        subtitle: p.slug,
        href: `/projects/${p.id}`,
        icon: 'folder_open',
      })
    }

    for (const i of ideasRes.rows) {
      results.push({
        type: 'idea',
        id: i.id,
        title: i.display_id ? `${i.display_id} — ${i.title}` : i.title,
        subtitle: null,
        href: `/ideas/${i.id}`,
        icon: 'lightbulb',
      })
    }

    for (const e of epicsRes.rows) {
      results.push({
        type: 'epic',
        id: e.id,
        title: e.display_id ? `${e.display_id} — ${e.title}` : e.title,
        subtitle: null,
        href: `/epics`,
        icon: 'rocket_launch',
      })
    }

    for (const b of branchesRes.rows) {
      results.push({
        type: 'branch',
        id: b.id,
        title: b.name,
        subtitle: null,
        href: `/branches`,
        icon: 'fork_right',
      })
    }

    for (const m of meetingsRes.rows) {
      results.push({
        type: 'meeting',
        id: m.id,
        title: m.title,
        subtitle: null,
        href: `/meetings`,
        icon: 'mic',
      })
    }

    for (const r of reportsRes.rows) {
      results.push({
        type: 'report',
        id: r.id,
        title: r.display_id || 'Bug Report',
        subtitle: r.description?.substring(0, 80) || null,
        href: `/reports`,
        icon: 'bug_report',
      })
    }

    // Limit total results to 20
    res.json(results.slice(0, 20))
  } catch (error) {
    console.error('Error searching:', error)
    res.status(500).json({ error: 'Search failed' })
  }
})
