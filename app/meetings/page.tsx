'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import { getAuthToken } from '@/lib/auth'
import { useAutoRefresh } from '@/lib/useAutoRefresh'

interface Meeting {
  id: string
  title: string
  description: string | null
  audioUrl: string | null
  audioDuration: number | null
  transcript: string | null
  transcriptSegments: Array<{ start: number; end: number; text: string }> | null
  summary: string | null
  status: string
  language: string | null
  projectId: string | null
  createdAt: string
  updatedAt: string
}

interface ActionItem {
  id: string
  meetingId: string
  title: string
  description: string | null
  assigneeName: string | null
  assigneeId: string | null
  deadline: string | null
  priority: string | null
  status: string
  taskId: string | null
  createdAt: string
}

interface Project {
  id: string
  name: string
}

interface User {
  id: string
  name: string | null
  email: string
}

const STATUS_CONFIG: Record<string, { label: string; color: string; spin?: boolean }> = {
  uploaded: { label: 'Geüpload', color: 'bg-blue-500/20 text-blue-400 border-blue-500/30' },
  transcribing: { label: 'Transcriberen...', color: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30', spin: true },
  transcribed: { label: 'Getranscribeerd', color: 'bg-purple-500/20 text-purple-400 border-purple-500/30' },
  analyzing: { label: 'Analyseren...', color: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30', spin: true },
  reviewed: { label: 'Review nodig', color: 'bg-orange-500/20 text-orange-400 border-orange-500/30' },
  completed: { label: 'Afgerond', color: 'bg-green-500/20 text-green-400 border-green-500/30' },
  error: { label: 'Fout', color: 'bg-red-500/20 text-red-400 border-red-500/30' },
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

function formatTimestamp(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

export default function MeetingsPage() {
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [loading, setLoading] = useState(true)
  const [showUpload, setShowUpload] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [actionItems, setActionItems] = useState<ActionItem[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [confirmItems, setConfirmItems] = useState<Record<string, { confirmed: boolean; title: string; assigneeId: string; priority: string }>>({})
  const [confirming, setConfirming] = useState(false)
  const [showTranscript, setShowTranscript] = useState(false)

  // Upload state
  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const [uploadTitle, setUploadTitle] = useState('')
  const [uploadLang, setUploadLang] = useState('nl')
  const [uploadProject, setUploadProject] = useState('')
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const isProcessing = meetings.some(m => ['uploaded', 'transcribing', 'analyzing'].includes(m.status))

  const loadMeetings = useCallback(async () => {
    try {
      const data = await apiFetch<{ meetings: Meeting[] }>('/api/meetings')
      setMeetings(data.meetings)
    } catch (err) {
      console.error('Failed to load meetings:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  // Poll faster when processing
  useAutoRefresh(loadMeetings, isProcessing ? 5000 : 15000)

  useEffect(() => {
    loadMeetings()
    // Load projects and users
    apiFetch<{ projects: Project[] }>('/api/projects').then(d => setProjects(d.projects || [])).catch(() => {})
    apiFetch<{ users: User[] }>('/api/users').then(d => setUsers(d.users || [])).catch(() => {})
  }, [loadMeetings])

  // Load action items when expanding a meeting
  useEffect(() => {
    if (!expandedId) return
    apiFetch<{ meeting: Meeting; actionItems: ActionItem[] }>(`/api/meetings/${expandedId}`)
      .then(data => {
        setActionItems(data.actionItems)
        // Init confirm state
        const initial: Record<string, any> = {}
        for (const item of data.actionItems) {
          initial[item.id] = {
            confirmed: item.status === 'pending',
            title: item.title,
            assigneeId: item.assigneeId || '',
            priority: item.priority || 'medium',
          }
        }
        setConfirmItems(initial)
      })
      .catch(console.error)
  }, [expandedId])

  const handleUpload = async () => {
    if (!uploadFile) return
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('audio', uploadFile)
      formData.append('title', uploadTitle || `Meeting ${new Date().toLocaleDateString('nl-NL')}`)
      formData.append('language', uploadLang)
      if (uploadProject) formData.append('projectId', uploadProject)

      const token = getAuthToken()
      const API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL || 'http://localhost:3001'
      const res = await fetch(`${API_BASE}/api/meetings/upload`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      })
      if (!res.ok) throw new Error('Upload failed')

      setShowUpload(false)
      setUploadFile(null)
      setUploadTitle('')
      setUploadProject('')
      loadMeetings()
    } catch (err) {
      console.error('Upload failed:', err)
      alert('Upload mislukt. Probeer opnieuw.')
    } finally {
      setUploading(false)
    }
  }

  const handleConfirmTasks = async (meetingId: string) => {
    setConfirming(true)
    try {
      const items = Object.entries(confirmItems).map(([id, data]) => ({
        id,
        confirmed: data.confirmed,
        title: data.title,
        assigneeId: data.assigneeId || undefined,
        priority: data.priority,
      }))

      await apiFetch(`/api/meetings/${meetingId}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ items }),
      })

      loadMeetings()
      setExpandedId(null)
    } catch (err: any) {
      console.error('Confirm failed:', err)
      alert(err.message || 'Bevestigen mislukt')
    } finally {
      setConfirming(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) {
      setUploadFile(file)
      if (!showUpload) setShowUpload(true)
    }
  }

  const expandedMeeting = meetings.find(m => m.id === expandedId)

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 sm:mb-8">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white">Meetings</h1>
          <p className="text-sm text-slate-400 mt-1">Upload audio, transcribeer en genereer taken</p>
        </div>
        <button
          onClick={() => setShowUpload(true)}
          className="flex items-center gap-2 px-3 sm:px-4 py-2 sm:py-2.5 bg-primary hover:bg-primary/90 text-white rounded-lg font-medium transition-colors text-sm sm:text-base"
        >
          <span className="material-symbols-outlined text-lg">upload_file</span>
          <span className="hidden sm:inline">Audio Uploaden</span>
          <span className="sm:hidden">Upload</span>
        </button>
      </div>

      {/* Upload Dialog */}
      {showUpload && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setShowUpload(false)}>
          <div className="bg-[#1a1a1a] border border-white/10 rounded-t-xl sm:rounded-xl p-4 sm:p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h2 className="text-base sm:text-lg font-bold text-white mb-4">Audio Uploaden</h2>

            {/* Drop zone */}
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                'border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-all mb-4',
                dragOver ? 'border-primary bg-primary/10' : 'border-white/20 hover:border-white/40',
                uploadFile ? 'border-green-500/50 bg-green-500/5' : ''
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".mp3,.wav,.m4a,.ogg,.webm,.mp4,.flac,.aac"
                className="hidden"
                onChange={(e) => { if (e.target.files?.[0]) setUploadFile(e.target.files[0]) }}
              />
              {uploadFile ? (
                <div>
                  <span className="material-symbols-outlined text-3xl text-green-400 mb-2">audio_file</span>
                  <p className="text-white font-medium">{uploadFile.name}</p>
                  <p className="text-sm text-slate-400">{(uploadFile.size / 1024 / 1024).toFixed(1)} MB</p>
                </div>
              ) : (
                <div>
                  <span className="material-symbols-outlined text-3xl text-slate-400 mb-2">cloud_upload</span>
                  <p className="text-white">Sleep een audiobestand hierheen</p>
                  <p className="text-sm text-slate-400 mt-1">of klik om te selecteren</p>
                  <p className="text-xs text-slate-500 mt-2">MP3, WAV, M4A, OGG, WebM, MP4, FLAC, AAC (max 500MB)</p>
                </div>
              )}
            </div>

            {/* Title */}
            <label className="block mb-3">
              <span className="text-sm text-slate-400">Titel</span>
              <input
                type="text"
                value={uploadTitle}
                onChange={e => setUploadTitle(e.target.value)}
                placeholder={`Meeting ${new Date().toLocaleDateString('nl-NL')}`}
                className="w-full mt-1 px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </label>

            {/* Language + Project */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              <label className="block">
                <span className="text-sm text-slate-400">Taal</span>
                <select
                  value={uploadLang}
                  onChange={e => setUploadLang(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
                >
                  <option value="nl">Nederlands</option>
                  <option value="en">English</option>
                  <option value="de">Deutsch</option>
                </select>
              </label>
              <label className="block">
                <span className="text-sm text-slate-400">Project (optioneel)</span>
                <select
                  value={uploadProject}
                  onChange={e => setUploadProject(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
                >
                  <option value="">— Geen project —</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </label>
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-3">
              <button
                onClick={() => { setShowUpload(false); setUploadFile(null) }}
                className="px-4 py-2 text-slate-400 hover:text-white transition-colors"
              >
                Annuleren
              </button>
              <button
                onClick={handleUpload}
                disabled={!uploadFile || uploading}
                className="px-4 py-2 bg-primary hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors"
              >
                {uploading ? 'Uploaden...' : 'Uploaden & Verwerken'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Meeting Detail Dialog */}
      {expandedMeeting && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setExpandedId(null)}>
          <div className="bg-[#1a1a1a] border border-white/10 rounded-t-xl sm:rounded-xl w-full max-w-3xl max-h-[90vh] sm:max-h-[85vh] overflow-y-auto shadow-2xl" onClick={e => e.stopPropagation()}>
            {/* Detail Header */}
            <div className="sticky top-0 bg-[#1a1a1a] border-b border-white/10 p-4 sm:p-6 pb-3 sm:pb-4 z-10">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-lg font-bold text-white">{expandedMeeting.title}</h2>
                  <div className="flex items-center gap-3 mt-1">
                    {expandedMeeting.audioDuration && (
                      <span className="text-sm text-slate-400">
                        <span className="material-symbols-outlined text-xs align-middle mr-1">schedule</span>
                        {formatDuration(expandedMeeting.audioDuration)}
                      </span>
                    )}
                    <StatusBadge status={expandedMeeting.status} />
                  </div>
                </div>
                <button onClick={() => setExpandedId(null)} className="text-slate-400 hover:text-white">
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 space-y-4 sm:space-y-6">
              {/* Summary */}
              {expandedMeeting.summary && (
                <div>
                  <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-2">Samenvatting</h3>
                  <div className="bg-white/5 rounded-lg p-4 text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {expandedMeeting.summary}
                  </div>
                </div>
              )}

              {/* Transcript */}
              {expandedMeeting.transcript && (
                <div>
                  <button
                    onClick={() => setShowTranscript(!showTranscript)}
                    className="flex items-center gap-2 text-sm font-semibold text-slate-400 uppercase tracking-wider mb-2 hover:text-white transition-colors"
                  >
                    <span className="material-symbols-outlined text-base">
                      {showTranscript ? 'expand_less' : 'expand_more'}
                    </span>
                    Transcript
                    {expandedMeeting.transcriptSegments && (
                      <span className="text-xs font-normal normal-case">({expandedMeeting.transcriptSegments.length} segmenten)</span>
                    )}
                  </button>
                  {showTranscript && (
                    <div className="bg-white/5 rounded-lg p-4 max-h-64 overflow-y-auto space-y-1">
                      {expandedMeeting.transcriptSegments?.map((seg, i) => (
                        <div key={i} className="flex gap-3 text-sm">
                          <span className="text-slate-500 font-mono shrink-0 w-12 text-right">
                            {formatTimestamp(seg.start)}
                          </span>
                          <span className="text-slate-300">{seg.text}</span>
                        </div>
                      )) || (
                        <p className="text-sm text-slate-300 whitespace-pre-wrap">{expandedMeeting.transcript}</p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Action Items */}
              {actionItems.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-3">
                    Actiepunten ({actionItems.length})
                  </h3>
                  <div className="space-y-3">
                    {actionItems.map(item => {
                      const state = confirmItems[item.id]
                      const isEditable = item.status === 'pending' && expandedMeeting.status === 'reviewed'
                      return (
                        <div key={item.id} className={cn(
                          'border rounded-lg p-4 transition-all',
                          item.status === 'created' ? 'border-green-500/30 bg-green-500/5' :
                          item.status === 'rejected' ? 'border-red-500/30 bg-red-500/5 opacity-60' :
                          state?.confirmed ? 'border-primary/30 bg-primary/5' : 'border-white/10 bg-white/5 opacity-60'
                        )}>
                          <div className="flex items-start gap-3">
                            {isEditable && (
                              <input
                                type="checkbox"
                                checked={state?.confirmed ?? true}
                                onChange={() => {
                                  setConfirmItems(prev => ({
                                    ...prev,
                                    [item.id]: { ...prev[item.id], confirmed: !prev[item.id]?.confirmed }
                                  }))
                                }}
                                className="mt-1 w-4 h-4 rounded border-white/20 bg-white/5 accent-primary"
                              />
                            )}
                            <div className="flex-1 min-w-0">
                              {isEditable ? (
                                <input
                                  type="text"
                                  value={state?.title ?? item.title}
                                  onChange={e => setConfirmItems(prev => ({
                                    ...prev,
                                    [item.id]: { ...prev[item.id], title: e.target.value }
                                  }))}
                                  className="w-full bg-transparent text-white font-medium focus:outline-none focus:bg-white/5 rounded px-1 -ml-1"
                                />
                              ) : (
                                <p className="text-white font-medium">{item.title}</p>
                              )}
                              {item.description && (
                                <p className="text-sm text-slate-400 mt-1">{item.description}</p>
                              )}
                              <div className="flex flex-wrap items-center gap-3 mt-2">
                                {/* Assignee */}
                                {isEditable ? (
                                  <select
                                    value={state?.assigneeId ?? ''}
                                    onChange={e => setConfirmItems(prev => ({
                                      ...prev,
                                      [item.id]: { ...prev[item.id], assigneeId: e.target.value }
                                    }))}
                                    className="text-xs px-2 py-1 bg-white/5 border border-white/10 rounded text-slate-300 focus:outline-none"
                                  >
                                    <option value="">
                                      {item.assigneeName ? `${item.assigneeName} (niet gekoppeld)` : '— Toewijzen —'}
                                    </option>
                                    {users.map(u => (
                                      <option key={u.id} value={u.id}>{u.name || u.email}</option>
                                    ))}
                                  </select>
                                ) : (
                                  item.assigneeName && (
                                    <span className="text-xs text-slate-400">
                                      <span className="material-symbols-outlined text-xs align-middle mr-1">person</span>
                                      {item.assigneeName}
                                    </span>
                                  )
                                )}

                                {/* Priority */}
                                {isEditable ? (
                                  <select
                                    value={state?.priority ?? 'medium'}
                                    onChange={e => setConfirmItems(prev => ({
                                      ...prev,
                                      [item.id]: { ...prev[item.id], priority: e.target.value }
                                    }))}
                                    className="text-xs px-2 py-1 bg-white/5 border border-white/10 rounded text-slate-300 focus:outline-none"
                                  >
                                    <option value="low">Laag</option>
                                    <option value="medium">Medium</option>
                                    <option value="high">Hoog</option>
                                    <option value="critical">Kritiek</option>
                                  </select>
                                ) : (
                                  <span className={cn('text-xs px-2 py-0.5 rounded',
                                    item.priority === 'high' ? 'bg-red-500/20 text-red-400' :
                                    item.priority === 'low' ? 'bg-slate-500/20 text-slate-400' :
                                    'bg-yellow-500/20 text-yellow-400'
                                  )}>
                                    {item.priority}
                                  </span>
                                )}

                                {item.deadline && (
                                  <span className="text-xs text-slate-400">
                                    <span className="material-symbols-outlined text-xs align-middle mr-1">event</span>
                                    {item.deadline}
                                  </span>
                                )}

                                {item.status === 'created' && (
                                  <span className="text-xs text-green-400">✓ Taak aangemaakt</span>
                                )}
                                {item.status === 'rejected' && (
                                  <span className="text-xs text-red-400">✗ Afgewezen</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  {/* Confirm button */}
                  {expandedMeeting.status === 'reviewed' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => handleConfirmTasks(expandedMeeting.id)}
                        disabled={confirming}
                        className="px-5 py-2.5 bg-primary hover:bg-primary/90 disabled:opacity-50 text-white rounded-lg font-medium transition-colors flex items-center gap-2"
                      >
                        <span className="material-symbols-outlined text-lg">task_alt</span>
                        {confirming ? 'Bezig...' : 'Bevestig Taken'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Processing state */}
              {['uploaded', 'transcribing', 'analyzing'].includes(expandedMeeting.status) && (
                <div className="flex flex-col items-center justify-center py-8">
                  <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full mb-3" />
                  <p className="text-slate-400">
                    {expandedMeeting.status === 'transcribing' ? 'Audio wordt getranscribeerd...' :
                     expandedMeeting.status === 'analyzing' ? 'Transcript wordt geanalyseerd...' :
                     'Verwerking wordt gestart...'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Dit kan enkele minuten duren</p>
                </div>
              )}

              {/* Error state */}
              {expandedMeeting.status === 'error' && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 text-center">
                  <span className="material-symbols-outlined text-3xl text-red-400 mb-2">error</span>
                  <p className="text-red-400">Er is een fout opgetreden bij het verwerken van deze meeting.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Meetings List */}
      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
        </div>
      ) : meetings.length === 0 ? (
        <div className="text-center py-16">
          <span className="material-symbols-outlined text-5xl text-slate-600 mb-4">mic_off</span>
          <h3 className="text-lg font-medium text-white mb-2">Nog geen meetings</h3>
          <p className="text-slate-400 mb-6">Upload een audio-opname om te beginnen</p>
          <button
            onClick={() => setShowUpload(true)}
            className="px-4 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-lg font-medium transition-colors"
          >
            Eerste meeting uploaden
          </button>
        </div>
      ) : (
        <div className="grid gap-3">
          {meetings.map(meeting => (
            <div
              key={meeting.id}
              onClick={() => setExpandedId(meeting.id)}
              className="bg-[#1a1a1a]/80 border border-white/[0.08] rounded-xl p-3 sm:p-5 hover:bg-white/[0.04] cursor-pointer transition-all group"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-primary">mic</span>
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-white font-medium truncate">{meeting.title}</h3>
                    <div className="flex items-center gap-3 mt-1">
                      <span className="text-xs text-slate-500">
                        {new Date(meeting.createdAt).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                      {meeting.audioDuration && (
                        <span className="text-xs text-slate-500">
                          {formatDuration(meeting.audioDuration)}
                        </span>
                      )}
                      {meeting.language && (
                        <span className="text-xs text-slate-500 uppercase">{meeting.language}</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={meeting.status} />
                  <span className="material-symbols-outlined text-slate-500 group-hover:text-white transition-colors">
                    chevron_right
                  </span>
                </div>
              </div>
              {meeting.summary && (
                <p className="text-sm text-slate-400 mt-3 line-clamp-2 ml-14">
                  {meeting.summary}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  const config = STATUS_CONFIG[status] || { label: status, color: 'bg-slate-500/20 text-slate-400 border-slate-500/30' }
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border', config.color)}>
      {config.spin && (
        <span className="inline-block w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" />
      )}
      {config.label}
    </span>
  )
}
