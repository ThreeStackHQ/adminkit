import { Router } from 'express'
import { getFilePath } from '../utils/attachmentStorage.js'
import path from 'path'

const router = Router()

// Serve uploaded files
router.get('/:filename', (req, res) => {
  const { filename } = req.params
  const filePath = getFilePath(filename)

  if (!filePath) {
    return res.status(404).json({ error: 'File not found' })
  }

  // Set content type based on extension
  const ext = path.extname(filename).toLowerCase()
  const mimeTypes: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.mp4': 'video/mp4',
    '.pdf': 'application/pdf',
  }
  const contentType = mimeTypes[ext] || 'application/octet-stream'

  res.setHeader('Content-Type', contentType)
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
  res.sendFile(filePath)
})

export { router as uploadsRouter }
