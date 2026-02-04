import { Router } from 'express'
import multer from 'multer'
import * as path from 'path'
import * as fs from 'fs'
import { z } from 'zod'
import { db } from '../db/index.js'
import { meetings, meetingActionItems, tasks } from '../db/schema.js'
import { eq, desc } from 'drizzle-orm'
import { transcribeAudio } from '../services/whisperTranscriber.js'
import { analyzeMeetingTranscript } from '../services/meetingAnalyzer.js'
import { uploadToMinio, cleanupTempFile } from '../services/minioStorage.js'

const router = Router()

// Ensure upload directory exists
const UPLOAD_DIR = '/tmp/meeting-uploads'
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true })
}

// Configure multer for audio uploads
const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (_req: any, file: any, cb: any) => {
    const uniqueName = `meeting-${Date.now()}-${Math.random().toString(36).slice(2)}${path.extname(file.originalname)}`
    cb(null, uniqueName)
  }
})

const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB max
  fileFilter: (_req: any, file: any, cb: any) => {
    const allowed = ['.mp3', '.wav', '.m4a', '.ogg', '.webm', '.mp4', '.flac', '.aac']
    const ext = path.extname(file.originalname).toLowerCase()
    cb(null, allowed.includes(ext))
  }
})

// GET /api/meetings — List all meetings
router.get('/', async (_req, res) => {
  try {
    const allMeetings = await db.select().from(meetings).orderBy(desc(meetings.createdAt))
    res.json({ meetings: allMeetings })
  } catch (err: any) {
    console.error('[Meetings] List error:', err)
    res.status(500).json({ error: 'Failed to list meetings' })
  }
})

// GET /api/meetings/:id — Get meeting details with action items
router.get('/:id', async (req, res) => {
  try {
    const meeting = await db.query.meetings.findFirst({
      where: eq(meetings.id, req.params.id)
    })
    if (!meeting) return res.status(404).json({ error: 'Meeting not found' })

    const actionItems = await db.select().from(meetingActionItems)
      .where(eq(meetingActionItems.meetingId, meeting.id))

    res.json({ meeting, actionItems })
  } catch (err: any) {
    console.error('[Meetings] Get error:', err)
    res.status(500).json({ error: 'Failed to get meeting' })
  }
})

// Zod schemas
const uploadMeetingSchema = z.object({
  title: z.string().max(255).optional(),
  language: z.string().max(10).optional(),
  projectId: z.string().uuid().nullable().optional(),
})

const confirmItemSchema = z.object({
  id: z.string().uuid(),
  confirmed: z.boolean(),
  title: z.string().max(255).optional(),
  assigneeId: z.string().uuid().optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
})

const confirmMeetingSchema = z.object({
  items: z.array(confirmItemSchema).min(1, 'At least one item required'),
})

const updateMeetingSchema = z.object({
  projectId: z.string().uuid().nullable().optional(),
  title: z.string().max(255).optional(),
  description: z.string().max(10000).optional(),
})

// POST /api/meetings/upload — Upload audio + start processing
router.post('/upload', upload.single('audio'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No audio file provided' })

    const validation = uploadMeetingSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const title = validation.data.title || `Meeting ${new Date().toLocaleDateString('nl-NL')}`
    const language = validation.data.language || 'nl'
    const projectId = validation.data.projectId || null

    // Create meeting record with temp path initially
    // We'll update it with MinIO URL after transcription
    const [meeting] = await db.insert(meetings).values({
      title,
      audioUrl: req.file.path, // Temp path for now
      status: 'uploaded',
      language,
      projectId,
    } as any).returning()

    res.json({ meeting, message: 'Upload successful, transcription starting...' })

    // Start async processing pipeline
    // Will transcribe, upload to MinIO, update DB, then cleanup temp
    processMeeting(meeting.id, req.file.path, req.file.originalname, language).catch(err => {
      console.error(`[Meetings] Processing failed for ${meeting.id}:`, err)
    })
  } catch (err: any) {
    console.error('[Meetings] Upload error:', err)
    
    // Cleanup temp file on error
    if (req.file?.path) {
      cleanupTempFile(req.file.path)
    }
    
    res.status(500).json({ error: 'Upload failed' })
  }
})

// POST /api/meetings/:id/confirm — Confirm action items → create tasks
router.post('/:id/confirm', async (req, res) => {
  try {
    const validation = confirmMeetingSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const { items } = validation.data

    // Get the meeting to find project_id
    const meeting = await db.query.meetings.findFirst({
      where: eq(meetings.id, req.params.id)
    })
    if (!meeting) return res.status(404).json({ error: 'Meeting not found' })
    if (!meeting.projectId) return res.status(400).json({ error: 'Meeting has no project assigned. Assign a project first.' })

    const created: any[] = []
    for (const item of items) {
      if (!item.confirmed) {
        await db.update(meetingActionItems)
          .set({ status: 'rejected' } as any)
          .where(eq(meetingActionItems.id, item.id))
        continue
      }

      const actionItem = await db.query.meetingActionItems.findFirst({
        where: eq(meetingActionItems.id, item.id)
      })
      if (!actionItem) continue

      // Map priority text to enum value
      const validPriorities = ['low', 'medium', 'high', 'critical'] as const
      type Priority = typeof validPriorities[number]
      const rawPriority = item.priority || actionItem.priority || 'medium'
      const priority: Priority = validPriorities.includes(rawPriority as Priority) ? rawPriority as Priority : 'medium'

      const [task] = await db.insert(tasks).values({
        title: item.title || actionItem.title,
        description: actionItem.description || '',
        assigneeId: item.assigneeId || actionItem.assigneeId || undefined,
        priority,
        status: 'todo',
        projectId: meeting.projectId,
        isCodeTask: false,
      } as any).returning()

      await db.update(meetingActionItems)
        .set({ status: 'created', taskId: task.id } as any)
        .where(eq(meetingActionItems.id, item.id))

      created.push(task)
    }

    // Update meeting status
    await db.update(meetings)
      .set({ status: 'completed', updatedAt: new Date() } as any)
      .where(eq(meetings.id, req.params.id))

    res.json({ success: true, tasksCreated: created.length, tasks: created })
  } catch (err: any) {
    console.error('[Meetings] Confirm error:', err)
    res.status(500).json({ error: 'Failed to confirm items' })
  }
})

// PATCH /api/meetings/:id — Update meeting (e.g. assign project)
router.patch('/:id', async (req, res) => {
  try {
    const validation = updateMeetingSchema.safeParse(req.body)
    if (!validation.success) {
      return res.status(400).json({ error: validation.error.errors })
    }

    const updates: any = {}
    if (validation.data.projectId !== undefined) updates.projectId = validation.data.projectId
    if (validation.data.title !== undefined) updates.title = validation.data.title
    if (validation.data.description !== undefined) updates.description = validation.data.description
    updates.updatedAt = new Date()

    const [updated] = await db.update(meetings)
      .set(updates)
      .where(eq(meetings.id, req.params.id))
      .returning()

    res.json({ meeting: updated })
  } catch (err: any) {
    console.error('[Meetings] Update error:', err)
    res.status(500).json({ error: 'Failed to update meeting' })
  }
})

async function processMeeting(meetingId: string, audioPath: string, originalFilename: string, language: string) {
  let tempFileDeleted = false
  try {
    // Step 1: Transcribe (from temp file)
    await db.update(meetings)
      .set({ status: 'transcribing', updatedAt: new Date() } as any)
      .where(eq(meetings.id, meetingId))

    const transcript = await transcribeAudio(audioPath, language)

    const fullText = transcript.segments.map((s: any) => s.text).join(' ')

    // Step 2: Upload to MinIO (after successful transcription)
    console.log(`[Meetings] Uploading ${meetingId} to MinIO...`)
    const minioUrl = await uploadToMinio(audioPath, originalFilename)

    // Update DB with MinIO URL and transcript
    await db.update(meetings)
      .set({
        audioUrl: minioUrl, // Replace temp path with MinIO URL
        status: 'transcribed',
        transcript: fullText,
        transcriptSegments: transcript.segments,
        audioDuration: transcript.duration,
        updatedAt: new Date(),
      } as any)
      .where(eq(meetings.id, meetingId))

    // Step 3: Cleanup temp file
    cleanupTempFile(audioPath)
    tempFileDeleted = true

    // Step 4: Analyze with AI
    await db.update(meetings)
      .set({ status: 'analyzing', updatedAt: new Date() } as any)
      .where(eq(meetings.id, meetingId))

    const analysis = await analyzeMeetingTranscript(fullText)

    // Store summary
    await db.update(meetings)
      .set({
        summary: analysis.summary,
        status: 'reviewed',
        updatedAt: new Date(),
      } as any)
      .where(eq(meetings.id, meetingId))

    // Store action items
    if (analysis.actionItems?.length) {
      for (const item of analysis.actionItems) {
        await db.insert(meetingActionItems).values({
          meetingId,
          title: item.title,
          description: item.description || null,
          assigneeName: item.assignee || null,
          deadline: item.deadline || null,
          priority: item.priority || 'medium',
          status: 'pending',
        } as any)
      }
    }

    console.log(`[Meetings] Processing complete for ${meetingId}: ${analysis.actionItems?.length || 0} action items`)
  } catch (error: any) {
    console.error(`[Meetings] Processing error for ${meetingId}:`, error)
    
    // Cleanup temp file on error if not already deleted
    if (!tempFileDeleted) {
      cleanupTempFile(audioPath)
    }
    
    await db.update(meetings)
      .set({ status: 'error', updatedAt: new Date() } as any)
      .where(eq(meetings.id, meetingId))
      .catch(() => {})
  }
}

export { router as meetingsRouter }
