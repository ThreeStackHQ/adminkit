'use client'

import { useState, useRef, useEffect } from 'react'
import { cn } from '@/lib/utils'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
  codeBlock?: string
}

export function MoltBotChat() {
  const [collapsed, setCollapsed] = useState(false)
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content:
        'System check complete. All services are operational with 99.9% uptime.',
      timestamp: new Date(),
    },
  ])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim() || isLoading) return

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: new Date(),
    }

    setMessages((prev) => [...prev, userMessage])
    setInput('')
    setIsLoading(true)

    // TODO: Connect to MoltBot Gateway
    setTimeout(() => {
      const botResponse: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content:
          'MoltBot integration coming soon! This will connect to the MoltBot Gateway for real command processing.',
        timestamp: new Date(),
      }
      setMessages((prev) => [...prev, botResponse])
      setIsLoading(false)
    }, 1000)
  }

  // Collapsed: floating button
  if (collapsed) {
    return (
      <button
        onClick={() => setCollapsed(false)}
        className="hidden xl:flex fixed bottom-6 right-6 z-50 size-14 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 items-center justify-center text-white font-bold text-sm shadow-[0_0_25px_rgba(99,102,241,0.5)] border border-white/20 hover:scale-105 transition-transform cursor-pointer"
      >
        MB
      </button>
    )
  }

  return (
    <aside className="hidden xl:flex w-80 bg-[#1a1a1a]/70 backdrop-blur-2xl border-l border-primary/40 flex-col shrink-0 z-40 shadow-[0_0_30px_-5px_rgba(60,131,246,0.15)]">
      {/* Header */}
      <div className="h-16 flex items-center justify-between px-5 border-b border-white/[0.08] bg-white/5">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="size-9 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold text-xs shadow-[0_0_15px_rgba(99,102,241,0.5)] border border-white/20">
              MB
            </div>
            <div className="absolute bottom-0 right-0 size-2.5 rounded-full bg-emerald-500 border-2 border-[#1a1a1a] shadow-lg" />
          </div>
          <div>
            <h3 className="text-white font-semibold text-sm leading-tight tracking-wide">
              MoltBot
            </h3>
            <p className="text-emerald-400 text-[10px] font-medium drop-shadow-sm">
              Online
            </p>
          </div>
        </div>
        <button
          onClick={() => setCollapsed(true)}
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
        {/* Today marker */}
        <div className="flex justify-center">
          <span className="text-[10px] font-medium text-slate-400 uppercase tracking-widest bg-white/5 border border-white/5 px-3 py-1 rounded-full backdrop-blur-sm">
            Today
          </span>
        </div>

        {messages.map((message) => (
          <div
            key={message.id}
            className={cn(
              'flex gap-3 animate-fade-in',
              message.role === 'user' && 'flex-row-reverse'
            )}
          >
            {/* Avatar */}
            {message.role === 'assistant' ? (
              <div className="shrink-0 size-7 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-[10px] font-bold mt-1 shadow-md border border-white/10">
                MB
              </div>
            ) : (
              <div
                className="shrink-0 size-7 rounded-full bg-cover bg-center mt-1 ring-1 ring-white/20"
                style={{
                  backgroundImage: `url("https://ui-avatars.com/api/?name=Ruud&background=3c83f6&color=fff")`,
                }}
              />
            )}

            {/* Message */}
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
                <p>{message.content}</p>
                {message.codeBlock && (
                  <div className="mt-2 bg-black/60 rounded p-3 font-mono text-xs text-red-400 overflow-x-auto border border-white/10 shadow-inner">
                    {message.codeBlock}
                  </div>
                )}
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

        {/* Typing indicator */}
        {isLoading && (
          <div className="flex gap-3 items-end animate-fade-in">
            <div className="shrink-0 size-7 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-[10px] font-bold shadow-md border border-white/10">
              MB
            </div>
            <div className="bg-white/5 backdrop-blur-md px-4 py-3 rounded-2xl rounded-tl-none border border-white/10">
              <div className="flex gap-1">
                <div
                  className="size-1.5 bg-slate-400 rounded-full animate-bounce"
                  style={{ animationDelay: '0s' }}
                />
                <div
                  className="size-1.5 bg-slate-400 rounded-full animate-bounce"
                  style={{ animationDelay: '0.2s' }}
                />
                <div
                  className="size-1.5 bg-slate-400 rounded-full animate-bounce"
                  style={{ animationDelay: '0.4s' }}
                />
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
            placeholder="Ask MoltBot..."
            className="w-full bg-white/5 hover:bg-white/10 focus:bg-white/10 border border-white/10 rounded-xl pl-4 pr-12 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary/50 transition-all shadow-inner backdrop-blur-sm"
            disabled={isLoading}
          />
          <div className="absolute right-2 flex items-center gap-1">
            <button
              type="button"
              className="p-1.5 text-slate-400 hover:text-primary transition-colors rounded-lg hover:bg-white/10"
            >
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                attach_file
              </span>
            </button>
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="p-1.5 bg-primary hover:bg-blue-600 text-white rounded-lg transition-all shadow-[0_0_10px_rgba(60,131,246,0.4)] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                arrow_upward
              </span>
            </button>
          </div>
        </form>
        <p className="text-[10px] text-center text-slate-500 mt-1.5">
          MoltBot can make mistakes. Verify critical ops data.
        </p>
      </div>
    </aside>
  )
}
