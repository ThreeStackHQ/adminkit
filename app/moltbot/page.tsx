'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'

// ============================================
// Types
// ============================================

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

interface ChatContext {
  page: string
  projectId?: string
  projectName?: string
  taskId?: string
  epicId?: string
}

// ============================================
// Simple Markdown Renderer
// ============================================

function renderMarkdown(text: string): string {
  let html = text
    // Escape HTML
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

  // Code blocks (```)
  html = html.replace(/```(\w*)\n([\s\S]*?)```/g, (_match, _lang, code) => {
    return `<pre class="bg-white/5 border border-white/[0.08] rounded-lg p-3 my-2 overflow-x-auto text-xs font-mono text-slate-300"><code>${code.trim()}</code></pre>`
  })

  // Inline code
  html = html.replace(/`([^`]+)`/g, '<code class="bg-white/10 px-1.5 py-0.5 rounded text-xs font-mono text-indigo-300">$1</code>')

  // Bold
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-white">$1</strong>')

  // Italic
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>')

  // Links
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener" class="text-indigo-400 hover:text-indigo-300 underline">$1</a>')

  // Headers
  html = html.replace(/^### (.+)$/gm, '<h3 class="text-white font-semibold text-sm mt-3 mb-1">$1</h3>')
  html = html.replace(/^## (.+)$/gm, '<h2 class="text-white font-semibold text-base mt-3 mb-1">$1</h2>')
  html = html.replace(/^# (.+)$/gm, '<h1 class="text-white font-bold text-lg mt-3 mb-1">$1</h1>')

  // Bullet lists
  html = html.replace(/^- (.+)$/gm, '<li class="ml-4 list-disc">$1</li>')
  html = html.replace(/(<li[^>]*>.*<\/li>\n?)+/g, '<ul class="my-1 space-y-0.5">$&</ul>')

  // Numbered lists
  html = html.replace(/^\d+\. (.+)$/gm, '<li class="ml-4 list-decimal">$1</li>')

  // Line breaks (preserve paragraphs)
  html = html.replace(/\n\n/g, '</p><p class="mt-2">')
  html = html.replace(/\n/g, '<br/>')

  return `<p>${html}</p>`
}

// ============================================
// Quick Action Chips
// ============================================

const quickActions = [
  { label: '📊 Samenvatting', prompt: 'Geef een samenvatting van de huidige status van alle projecten.' },
  { label: '🐛 Open bugs', prompt: 'Welke open bugs of kritieke taken zijn er?' },
  { label: '🚀 Deploy status', prompt: 'Wat is de status van recente deployments?' },
  { label: '📋 Mijn taken', prompt: 'Welke taken zijn er op dit moment?' },
]

// ============================================
// Message Component
// ============================================

function ChatMessage({ message }: { message: Message }) {
  const isUser = message.role === 'user'
  const timeStr = message.timestamp.toLocaleTimeString('nl-NL', {
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <div className={cn('flex gap-3 px-4 py-2', isUser ? 'flex-row-reverse' : '')}>
      {/* Avatar */}
      <div className={cn(
        'size-8 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-bold',
        isUser
          ? 'bg-primary/20 text-primary border border-primary/30'
          : 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white border border-white/20'
      )}>
        {isUser ? (
          <span className="material-symbols-outlined text-[16px]">person</span>
        ) : (
          '⚡'
        )}
      </div>

      {/* Content */}
      <div className={cn('flex flex-col gap-1 max-w-[80%]', isUser ? 'items-end' : 'items-start')}>
        <div className={cn(
          'rounded-2xl px-4 py-2.5 text-sm leading-relaxed',
          isUser
            ? 'bg-primary text-white rounded-tr-md'
            : 'bg-[#141414] border border-white/[0.08] text-slate-300 rounded-tl-md'
        )}>
          {isUser ? (
            <span>{message.content}</span>
          ) : (
            <div
              className="prose-invert max-w-none [&_pre]:my-2 [&_p]:leading-relaxed"
              dangerouslySetInnerHTML={{ __html: renderMarkdown(message.content) }}
            />
          )}
        </div>
        <span className="text-[10px] text-slate-600 px-2">{timeStr}</span>
      </div>
    </div>
  )
}

// ============================================
// Typing Indicator
// ============================================

function TypingIndicator() {
  return (
    <div className="flex gap-3 px-4 py-2">
      <div className="size-8 rounded-full flex-shrink-0 flex items-center justify-center bg-gradient-to-br from-indigo-500 to-purple-600 text-white border border-white/20 text-xs">
        ⚡
      </div>
      <div className="bg-[#141414] border border-white/[0.08] rounded-2xl rounded-tl-md px-4 py-3">
        <div className="flex gap-1.5">
          <div className="w-2 h-2 rounded-full bg-slate-500 animate-bounce [animation-delay:0ms]" />
          <div className="w-2 h-2 rounded-full bg-slate-500 animate-bounce [animation-delay:150ms]" />
          <div className="w-2 h-2 rounded-full bg-slate-500 animate-bounce [animation-delay:300ms]" />
        </div>
      </div>
    </div>
  )
}

// ============================================
// Main Chat Page
// ============================================

export default function QuintChatPage() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isOnline, setIsOnline] = useState<boolean | null>(null)
  const [context] = useState<ChatContext>({ page: 'Quint Chat' })
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // Auto-scroll to bottom
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [messages, isLoading, scrollToBottom])

  // Check gateway health on mount
  useEffect(() => {
    apiFetch<{ gateway: string }>('/api/chat/health')
      .then((data) => setIsOnline(data.gateway === 'reachable'))
      .catch(() => setIsOnline(false))
  }, [])

  // Auto-resize textarea
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value)
    const textarea = e.target
    textarea.style.height = 'auto'
    textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`
  }

  // Send message
  const sendMessage = async (content?: string) => {
    const messageText = (content || input).trim()
    if (!messageText || isLoading) return

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content: messageText,
      timestamp: new Date(),
    }

    setMessages(prev => [...prev, userMessage])
    setInput('')
    setIsLoading(true)

    // Reset textarea height
    if (inputRef.current) {
      inputRef.current.style.height = 'auto'
    }

    try {
      const data = await apiFetch<{ response: string }>('/api/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: messageText,
          context,
        }),
      })

      const assistantMessage: Message = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: data.response || 'Geen response ontvangen.',
        timestamp: new Date(),
      }

      setMessages(prev => [...prev, assistantMessage])
    } catch (error: any) {
      const errorMessage: Message = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: `⚠️ Er ging iets mis: ${error.message || 'Kon geen verbinding maken met Quint.'}`,
        timestamp: new Date(),
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
      inputRef.current?.focus()
    }
  }

  // Handle Enter key
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  const hasMessages = messages.length > 0

  return (
    <div className="flex flex-col h-full max-w-[900px] mx-auto">
      {/* Header */}
      <header className="flex-shrink-0 flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="size-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold shadow-[0_0_20px_rgba(99,102,241,0.3)] border border-white/20">
              ⚡
            </div>
            {isOnline !== null && (
              <div className={cn(
                'absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full border-2 border-[#0a0a0a]',
                isOnline ? 'bg-emerald-500' : 'bg-red-500'
              )} />
            )}
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Quint</h1>
            <p className="text-xs text-slate-500">
              {isOnline === null ? 'Verbinden...' : isOnline ? 'Online' : 'Offline'}
            </p>
          </div>
        </div>

        {/* Context Badge */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 h-7 px-3 bg-white/5 border border-white/[0.08] text-slate-400 text-xs rounded-full">
            <span className="material-symbols-outlined text-[14px]">chat</span>
            {context.page}
          </div>
          {messages.length > 0 && (
            <button
              onClick={() => setMessages([])}
              className="flex items-center gap-1 h-7 px-3 bg-white/5 border border-white/[0.08] text-slate-500 text-xs rounded-full hover:text-white hover:border-white/20 transition-colors"
              title="Nieuw gesprek"
            >
              <span className="material-symbols-outlined text-[14px]">refresh</span>
            </button>
          )}
        </div>
      </header>

      {/* Chat Area */}
      <div className="flex-1 overflow-y-auto">
        {!hasMessages ? (
          /* Empty State */
          <div className="flex flex-col items-center justify-center h-full gap-6 px-6">
            <div className="size-16 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-purple-600/20 flex items-center justify-center border border-indigo-500/20">
              <span className="text-3xl">⚡</span>
            </div>
            <div className="text-center">
              <h2 className="text-xl font-bold text-white mb-2">Hoi, ik ben Quint</h2>
              <p className="text-sm text-slate-400 max-w-md">
                Ik kan je helpen met projecten, taken, deployments en meer.
                Stel een vraag of klik op een snelle actie.
              </p>
            </div>

            {/* Quick Actions */}
            <div className="flex flex-wrap justify-center gap-2 max-w-lg">
              {quickActions.map((action) => (
                <button
                  key={action.label}
                  onClick={() => sendMessage(action.prompt)}
                  disabled={isLoading}
                  className="flex items-center gap-1.5 h-9 px-4 bg-[#141414] border border-white/[0.08] text-slate-300 text-sm rounded-full hover:border-primary/50 hover:text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {action.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* Messages */
          <div className="flex flex-col gap-1 py-4">
            {messages.map((msg) => (
              <ChatMessage key={msg.id} message={msg} />
            ))}
            {isLoading && <TypingIndicator />}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Quick Actions (when messages exist) */}
      {hasMessages && !isLoading && (
        <div className="flex-shrink-0 px-6 py-2 flex gap-2 overflow-x-auto scrollbar-none">
          {quickActions.map((action) => (
            <button
              key={action.label}
              onClick={() => sendMessage(action.prompt)}
              className="flex-shrink-0 h-7 px-3 bg-white/5 border border-white/[0.08] text-slate-400 text-xs rounded-full hover:border-primary/50 hover:text-white transition-all whitespace-nowrap"
            >
              {action.label}
            </button>
          ))}
        </div>
      )}

      {/* Input Area */}
      <div className="flex-shrink-0 px-4 pb-4 pt-2">
        <div className="flex items-end gap-2 bg-[#141414] border border-white/[0.08] rounded-2xl px-4 py-3 focus-within:border-primary/50 transition-colors">
          <textarea
            ref={inputRef}
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder="Stel een vraag aan Quint..."
            rows={1}
            disabled={isLoading}
            className="flex-1 bg-transparent text-white text-sm placeholder-slate-500 resize-none outline-none max-h-40 leading-relaxed disabled:opacity-50"
          />
          <button
            onClick={() => sendMessage()}
            disabled={!input.trim() || isLoading}
            className={cn(
              'flex-shrink-0 size-8 rounded-full flex items-center justify-center transition-all',
              input.trim() && !isLoading
                ? 'bg-primary text-white hover:bg-blue-600 shadow-lg shadow-primary/25'
                : 'bg-white/5 text-slate-600 cursor-not-allowed'
            )}
          >
            <span className="material-symbols-outlined text-[18px]">
              {isLoading ? 'hourglass_empty' : 'arrow_upward'}
            </span>
          </button>
        </div>
        <p className="text-center text-[10px] text-slate-600 mt-2">
          Quint kan fouten maken. Controleer belangrijke informatie.
        </p>
      </div>
    </div>
  )
}
