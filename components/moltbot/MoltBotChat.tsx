'use client'

import { useState, useRef, useEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import { useQuintContext } from '@/lib/quint-context'
import { useQuintStatus, type QuintState } from '@/lib/useQuintStatus'
import { QuintAvatar } from '@/components/quint/QuintAvatar'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string
}

const STORAGE_KEY = 'quint-chat-messages'
const WELCOME_MESSAGE: Message = {
  id: '1',
  role: 'assistant',
  content: 'Hey! Ik ben Quint, jullie team AI. Vraag me iets over projecten, taken, of geef me een opdracht.',
  timestamp: new Date().toISOString(),
}

function loadMessages(): Message[] {
  if (typeof window === 'undefined') return [WELCOME_MESSAGE]
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) {
      const parsed = JSON.parse(stored) as Message[]
      return parsed.length > 0 ? parsed : [WELCOME_MESSAGE]
    }
  } catch {}
  return [WELCOME_MESSAGE]
}

function saveMessages(messages: Message[]) {
  try {
    const toSave = messages.slice(-100)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave))
  } catch {}
}

export function MoltBotChat() {
  const { pageContext, isOpen, setIsOpen } = useQuintContext()
  const { state: quintState } = useQuintStatus()
  const [messages, setMessages] = useState<Message[]>(loadMessages)
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
    saveMessages(messages)
  }, [messages])

  const formatTime = (iso: string) => {
    return new Date(iso).toLocaleTimeString('nl-NL', {
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  // Build rich context from page context + URL params
  function buildContext() {
    const ctx: Record<string, string> = {
      page: pathname,
    }

    // URL search params (filters, selected task, etc.)
    searchParams.forEach((value, key) => {
      ctx[`param_${key}`] = value
    })

    // Page-level context from QuintContext provider
    if (pageContext.filters) {
      Object.entries(pageContext.filters).forEach(([k, v]) => {
        if (v) ctx[`filter_${k}`] = v
      })
    }
    if (pageContext.selectedTaskId) ctx.selectedTaskId = pageContext.selectedTaskId
    if (pageContext.selectedTaskTitle) ctx.selectedTaskTitle = pageContext.selectedTaskTitle
    if (pageContext.selectedProjectId) ctx.selectedProjectId = pageContext.selectedProjectId
    if (pageContext.selectedProjectName) ctx.selectedProjectName = pageContext.selectedProjectName
    if (pageContext.selectedEpicId) ctx.selectedEpicId = pageContext.selectedEpicId
    if (pageContext.viewMode) ctx.viewMode = pageContext.viewMode
    if (pageContext.extra) {
      Object.entries(pageContext.extra).forEach(([k, v]) => {
        if (v) ctx[k] = v
      })
    }

    return ctx
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim() || isLoading) return

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: new Date().toISOString(),
    }

    setMessages((prev) => [...prev, userMessage])
    const currentInput = input
    setInput('')
    setIsLoading(true)

    try {
      const data = await apiFetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: currentInput,
          context: buildContext(),
        }),
      })
      const botResponse: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: data.response || data.error || 'Geen response ontvangen',
        timestamp: new Date().toISOString(),
      }
      setMessages((prev) => [...prev, botResponse])
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: `⚠️ Fout: ${err.message}`,
          timestamp: new Date().toISOString(),
        },
      ])
    } finally {
      setIsLoading(false)
    }
  }

  // Collapsed: floating button
  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="hidden xl:flex fixed bottom-6 right-6 z-50 size-14 rounded-full items-center justify-center shadow-[0_0_25px_rgba(99,102,241,0.5)] border-2 border-white/20 hover:scale-105 transition-transform cursor-pointer overflow-hidden"
      >
        <img src="/quint-avatar.png" alt="Quint" className="size-full object-cover" />
      </button>
    )
  }

  return (
    <aside className="hidden xl:flex w-80 bg-[#1a1a1a]/70 backdrop-blur-2xl border-l border-primary/40 flex-col shrink-0 z-40 shadow-[0_0_30px_-5px_rgba(60,131,246,0.15)] overflow-hidden">
      {/* Header */}
      <div className="h-16 flex items-center justify-between px-5 border-b border-white/[0.08] bg-white/5">
        <div className="flex items-center gap-3">
          <QuintAvatar state={quintState} size="sm" />
          <div>
            <h3 className="text-white font-semibold text-sm leading-tight tracking-wide">
              Quint
            </h3>
            <p className={cn(
              'text-[10px] font-medium drop-shadow-sm',
              quintState.status === 'sleeping' ? 'text-slate-400' :
              quintState.status === 'idle' ? 'text-emerald-400' :
              'text-purple-400'
            )}>
              {quintState.status === 'sleeping' ? 'Slaapt' :
               quintState.status === 'idle' ? 'Online' :
               quintState.status === 'thinking' ? 'Denkt na...' :
               quintState.activity || 'Bezig'}
            </p>
          </div>
        </div>
        <button
          onClick={() => setIsOpen(false)}
          className="text-slate-400 hover:text-white transition-colors p-1 rounded-lg hover:bg-white/5"
          title="Collapse chat"
        >
          <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
            close
          </span>
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {messages.map((message) => (
          <div
            key={message.id}
            className={cn(
              'flex gap-3 animate-fade-in',
              message.role === 'user' && 'flex-row-reverse'
            )}
          >
            {message.role === 'assistant' ? (
              <img src="/quint-avatar.png" alt="Quint" className="shrink-0 size-7 rounded-full object-cover mt-1 shadow-md border border-white/10" />
            ) : (
              <div
                className="shrink-0 size-7 rounded-full bg-cover bg-center mt-1 ring-1 ring-white/20"
                style={{
                  backgroundImage: `url("https://ui-avatars.com/api/?name=U&background=3c83f6&color=fff")`,
                }}
              />
            )}

            <div
              className={cn(
                'flex flex-col gap-1',
                message.role === 'user' ? 'items-end max-w-[85%]' : 'max-w-[85%]'
              )}
            >
              <div
                className={cn(
                  'p-3 text-sm leading-relaxed shadow-sm',
                  message.role === 'user'
                    ? 'bg-primary/90 backdrop-blur-md rounded-2xl rounded-tr-none text-white shadow-[0_4px_15px_-3px_rgba(60,131,246,0.4)] border border-primary/50'
                    : 'bg-white/10 backdrop-blur-md rounded-2xl rounded-tl-none border border-white/10 text-gray-200'
                )}
              >
                <div className="prose prose-invert prose-sm max-w-none overflow-x-hidden break-words prose-p:my-1 prose-ul:my-1 prose-ol:my-1 prose-li:my-0.5 prose-headings:my-2 prose-code:bg-white/10 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:text-xs prose-pre:bg-black/30 prose-pre:rounded-lg prose-pre:overflow-x-auto prose-a:text-primary">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
                </div>
              </div>
              <span
                className={cn(
                  'text-[10px] text-slate-500',
                  message.role === 'user' ? 'mr-1' : 'ml-1'
                )}
              >
                {formatTime(message.timestamp)}
              </span>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex gap-3 items-end animate-fade-in">
            <img src="/quint-avatar.png" alt="Quint" className="shrink-0 size-7 rounded-full object-cover shadow-md border border-white/10" />
            <div className="bg-white/5 backdrop-blur-md px-4 py-3 rounded-2xl rounded-tl-none border border-white/10">
              <div className="flex gap-1">
                <div className="size-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0s' }} />
                <div className="size-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
                <div className="size-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0.4s' }} />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="p-3 border-t border-white/[0.08] bg-black/20 backdrop-blur-xl">
        <form onSubmit={handleSubmit} className="relative flex items-center">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Vraag Quint iets..."
            className="w-full bg-white/5 hover:bg-white/10 focus:bg-white/10 border border-white/10 rounded-xl pl-4 pr-12 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary/50 transition-all shadow-inner backdrop-blur-sm"
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="absolute right-2 p-1.5 bg-primary hover:bg-blue-600 text-white rounded-lg transition-all shadow-[0_0_10px_rgba(60,131,246,0.4)] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
              arrow_upward
            </span>
          </button>
        </form>
      </div>
    </aside>
  )
}
