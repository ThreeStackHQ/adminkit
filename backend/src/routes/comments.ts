import { Router } from 'express'
import { db, comments } from '../db/index.js'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import multer from 'multer'
import crypto from 'crypto'
import path from 'path'
import fs from 'fs'

const UPLOADS_DIR = process.env.UPLOADS_DIR || '/data/uploads'

const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']
const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      cb(null, true)
    } else {
      cb(new Error('Only image files (png, jpg, gif, webp) are allowed'))
    }
  },
})

export const commentsRouter = Router()

const createCommentSchema = z.object({
  taskId: z.string().uuid().optional(),
  epicId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  content: z.string().min(1),
})

// POST /api/comments/upload — upload an image for a comment
commentsRouter.post('/upload', upload.single('image'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image file provided' })
    }

    // Ensure uploads directory exists
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true })
    }

    const ext = path.extname(req.file.originalname).toLowerCase() || '.png'
    const hash = crypto.randomBytes(12).toString('hex')
    const storedFilename = `${hash}${ext}`
    const filePath = path.join(UPLOADS_DIR, storedFilename)

    fs.writeFileSync(filePath, req.file.buffer)
    console.log(`[CommentUpload] Saved ${req.file.originalname} → ${storedFilename} (${req.file.size} bytes)`)

    res.status(201).json({ url: `/api/uploads/${storedFilename}` })
  } catch (error) {
    console.error('Error uploading comment image:', error)
    res.status(500).json({ error: 'Failed to upload image' })
  }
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
