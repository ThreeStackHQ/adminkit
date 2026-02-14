import { readFileSync } from 'fs'
import path from 'path'
import * as settings from './platformSettingsService.js'

async function getWhisperUrl(): Promise<string> {
  return await settings.get('WHISPER_SERVICE_URL') || 'http://10.0.1.1:5555'
}

interface TranscriptSegment {
  start: number
  end: number
  text: string
}

interface TranscriptResult {
  language: string
  language_probability: number
  duration: number
  segments: TranscriptSegment[]
}

export async function transcribeAudio(audioPath: string, language: string = 'nl'): Promise<TranscriptResult> {
  console.log('[Whisper] Transcribing: %s (language: %s)', audioPath, language)

  const fileBuffer = readFileSync(audioPath)
  const fileName = path.basename(audioPath)

  // Use native FormData (Node 20+)
  const formData = new FormData()
  formData.append('audio', new Blob([fileBuffer]), fileName)
  formData.append('language', language)

  const WHISPER_URL = await getWhisperUrl()
  const response = await fetch(WHISPER_URL + '/transcribe', {
    method: 'POST',
    body: formData,
  })

  if (!response.ok) {
    const errText = await response.text().catch(() => 'Unknown error')
    throw new Error('Whisper service error ' + response.status + ': ' + errText)
  }

  const result = await response.json() as TranscriptResult
  const segCount = result.segments ? result.segments.length : 0
  const dur = result.duration ? result.duration.toFixed(1) : '?'
  console.log('[Whisper] Done: %d segments, %ss', segCount, dur)
  return result
}
