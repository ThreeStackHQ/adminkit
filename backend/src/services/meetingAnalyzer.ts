import { sendToQuint } from '../routes/chat.js'

export async function analyzeMeetingTranscript(transcript: string): Promise<{
  summary: string
  actionItems: Array<{
    title: string
    description?: string
    assignee?: string
    deadline?: string
    priority?: string
  }>
}> {
  const prompt = `# Meeting Transcript Analysis

Analyze this meeting transcript and extract:
1. A concise summary (max 3 paragraphs, in the same language as the transcript)
2. All action items / tasks mentioned

For each action item, extract:
- title: Clear, actionable task title
- description: Additional context if needed
- assignee: Person responsible (name as mentioned in meeting)
- deadline: Any mentioned deadline
- priority: low/medium/high based on urgency discussed

Respond in this exact JSON format:
\`\`\`json
{
  "summary": "...",
  "actionItems": [
    {
      "title": "...",
      "description": "...",
      "assignee": "...",
      "deadline": "...",
      "priority": "medium"
    }
  ]
}
\`\`\`

## Transcript:
${transcript}
`

  const sessionKey = 'agent:main:meeting-analyzer'
  const response = await sendToQuint(prompt, sessionKey)

  // Parse JSON from response
  const jsonCodeBlock = response.match(/```json\n?([\s\S]*?)\n?```/)
  const rawJson = response.match(/\{[\s\S]*\}/)

  const matched = jsonCodeBlock ? jsonCodeBlock[1] : (rawJson ? rawJson[0] : null)
  if (!matched) {
    console.error('[MeetingAnalyzer] Could not parse JSON from response')
    return { summary: response, actionItems: [] }
  }

  try {
    const parsed = JSON.parse(matched)
    return parsed
  } catch (e) {
    console.error('[MeetingAnalyzer] JSON parse error:', e)
    return { summary: response, actionItems: [] }
  }
}
