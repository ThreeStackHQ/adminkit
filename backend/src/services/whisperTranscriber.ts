import { readFileSync } from 'fs'
import path from 'path'

const WHISPER_URL = process.env.WHISPER_SERVICE_URL || 'http://10.0.1.1:5555'

export async function transcribeAudio(audioPath: string, language: string = 'nl'): Promise<any> {
  console.log('[Whisper] Transcribing: %s (language: %s)', audioPath, language)

  const fileBuffer = readFileSync(audioPath)
  const fileName = path.basename(audioPath)

  // Use native FormData (Node 20+)
  const formData = new FormData()
  formData.append('audio', new Blob([fileBuffer]), fileName)
  formData.append('language', language)

  const response = await fetch(WHISPER_URL + '/transcribe', {
    method: 'POST',
    body: formData,
  })

  if (!response.ok) {
    const text = await response.text().catch(() => 'Unknown error')
    throw new Error('Whisper service error ' + response.status + ': ' + text)
  }

  const result = await response.json()
  const segCount = result.segments ? result.segments.length : 0
  const dur = result.duration ? result.duration.toFixed(1) : '?'
  console.log('[Whisper] Done: %d segments, %ss', segCount, dur)
  return result
}
