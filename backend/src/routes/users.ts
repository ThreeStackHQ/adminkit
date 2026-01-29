import { Router } from 'express'
import { db } from '../db/index.js'

export const usersRouter = Router()

// GET /api/users - List all users
usersRouter.get('/', async (req, res) => {
  try {
    const result = await db.query.users.findMany({
      orderBy: (users, { asc }) => [asc(users.name)],
    })

    res.json(result.map((u) => ({ id: u.id, name: u.name, email: u.email })))
  } catch (error) {
    console.error('Error fetching users:', error)
    res.status(500).json({ error: 'Failed to fetch users' })
  }
})
