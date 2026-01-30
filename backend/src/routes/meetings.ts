import { Router } from 'express'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import { db } from '../db/index.js'
import { meetings, meetingActionItems, tasks } from '../db/schema.js'
import { eq, desc } from 'drizzle-orm'
import { transcribeAudio } from '../services/whisperTranscriber.js'
import { analyzeMeetingTranscript } from '../services/meetingAnalyzer.js'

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

// POST /api/meetings/upload — Upload audio + start processing
router.post('/upload', upload.single('audio'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No audio file provided' })

    const title = req.body.title || `Meeting ${new Date().toLocaleDateString('nl-NL')}`
    const language = req.body.language || 'nl'
    const projectId = req.body.projectId || null

    // Create meeting record
    const [meeting] = await db.insert(meetings).values({
      title,
      audioUrl: req.file.path,
      status: 'uploaded',
      language,
      projectId,
    } as any).returning()

    res.json({ meeting, message: 'Upload successful, transcription starting...' })

    // Start async processing pipeline
    processMeeting(meeting.id, req.file.path, language).catch(err => {
      console.error(`[Meetings] Processing failed for ${meeting.id}:`, err)
    })
  } catch (err: any) {
    console.error('[Meetings] Upload error:', err)
    res.status(500).json({ error: 'Upload failed' })
  }
})

// POST /api/meetings/:id/confirm — Confirm action items → create tasks
router.post('/:id/confirm', async (req, res) => {
  try {
    const { items } = req.body // Array of { id, confirmed: boolean, title?, assigneeId?, priority? }

    if (!items?.length) return res.status(400).json({ error: 'No items provided' })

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
      const rawPriority = item.priority || actionItem.priority || 'medium'
      const validPriorities = ['low', 'medium', 'high', 'critical'] as const
      const priority = validPriorities.includes(rawPriority) ? rawPriority as typeof validPriorities[number] : 'medium' as const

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
    const updates: any = {}
    if (req.body.projectId !== undefined) updates.projectId = req.body.projectId
    if (req.body.title !== undefined) updates.title = req.body.title
    if (req.body.description !== undefined) updates.description = req.body.description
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

async function processMeeting(meetingId: string, audioPath: string, language: string) {
  try {
    // Step 1: Transcribe
    await db.update(meetings)
      .set({ status: 'transcribing', updatedAt: new Date() } as any)
      .where(eq(meetings.id, meetingId))

    const transcript = await transcribeAudio(audioPath, language)

    const fullText = transcript.segments.map((s: any) => s.text).join(' ')

    await db.update(meetings)
      .set({
        status: 'transcribed',
        transcript: fullText,
        transcriptSegments: transcript.segments,
        audioDuration: transcript.duration,
        updatedAt: new Date(),
      } as any)
      .where(eq(meetings.id, meetingId))

    // Step 2: Analyze with AI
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
    await db.update(meetings)
      .set({ status: 'error', updatedAt: new Date() } as any)
      .where(eq(meetings.id, meetingId))
      .catch(() => {})
  }
}

export { router as meetingsRouter }
