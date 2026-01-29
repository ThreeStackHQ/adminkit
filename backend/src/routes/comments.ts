import { Router } from 'express'
import { db, comments } from '../db/index.js'
import { eq } from 'drizzle-orm'
import { z } from 'zod'

export const commentsRouter = Router()

const createCommentSchema = z.object({
  taskId: z.string().uuid().optional(),
  epicId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  content: z.string().min(1),
})

// GET /api/comments?taskId=x (or epicId, projectId)
commentsRouter.get('/', async (req, res) => {
  try {
    const { taskId, epicId, projectId } = req.query

    let whereClause
    if (taskId) {
      whereClause = eq(comments.taskId, taskId as string)
    } else if (epicId) {
      whereClause = eq(comments.epicId, epicId as string)
    } else if (projectId) {
      whereClause = eq(comments.projectId, projectId as string)
    } else {
      return res.status(400).json({ error: 'Provide taskId, epicId, or projectId' })
    }

    const result = await db.query.comments.findMany({
      where: whereClause,
      with: {
        user: true,
      },
      orderBy: (comments, { asc }) => [asc(comments.createdAt)],
    })

    res.json(result)
  } catch (error) {
    console.error('Error fetching comments:', error)
    res.status(500).json({ error: 'Failed to fetch comments' })
  }
})

// POST /api/comments
commentsRouter.post('/', async (req, res) => {
  try {
    const validation = createCommentSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { taskId, epicId, projectId, content } = validation.data

    if (!taskId && !epicId && !projectId) {
      return res.status(400).json({ error: 'Provide taskId, epicId, or projectId' })
    }

    const [newComment] = await db
      .insert(comments)
      .values({
        taskId: taskId ?? null,
        epicId: epicId ?? null,
        projectId: projectId ?? null,
        userId: req.user?.id ?? null,
        content,
      } as any)
      .returning()

    // Fetch with user relation
    const full = await db.query.comments.findFirst({
      where: eq(comments.id, newComment.id),
      with: { user: true },
    })

    res.status(201).json(full)
  } catch (error) {
    console.error('Error creating comment:', error)
    res.status(500).json({ error: 'Failed to create comment' })
  }
})

// DELETE /api/comments/:id
commentsRouter.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params

    const [deleted] = await db
      .delete(comments)
      .where(eq(comments.id, id))
      .returning()

    if (!deleted) {
      return res.status(404).json({ error: 'Comment not found' })
    }

    res.json({ success: true })
  } catch (error) {
    console.error('Error deleting comment:', error)
    res.status(500).json({ error: 'Failed to delete comment' })
  }
})
