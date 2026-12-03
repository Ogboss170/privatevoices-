'use client'

import React, { useState, useEffect, useRef } from 'react'
import {
  Sparkles,
  Send,
  X,
  Mic,
  MicOff,
  Volume2,
  Trash2,
  Lock,
  EyeOff,
  Feather,
  Copy,
  Check,
  RefreshCw,
  Plus,
  MessageSquare,
  Bot,
  Image as ImageIcon,
} from 'lucide-react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { FYTRO_VOICE_OPTIONS, FytroVoiceId } from '@private-voices/shared'
import GuestAuthModal from '@/components/auth/GuestAuthModal'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string
  imageUrl?: string
}

interface FytroCompanionDrawerProps {
  isOpen: boolean
  onClose: () => void
  initialPrompt?: string
}

export default function FytroCompanionDrawer({
  isOpen,
  onClose,
  initialPrompt,
}: FytroCompanionDrawerProps) {
  const supabase = createSupabaseBrowserClient()
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        "Hey, I'm Fytro—your private companion. Think freely, untangle difficult feelings, or review thoughts with me right here alongside your feed.",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ])
  const [input, setInput] = useState('')
  const [thinking, setThinking] = useState(false)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [isMaskedSession, setIsMaskedSession] = useState(false)
  const [selectedVoice, setSelectedVoice] = useState<FytroVoiceId>('serene')
  const [showVoicePicker, setShowVoicePicker] = useState(false)
  const [showMoodChips, setShowMoodChips] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [selectedImage, setSelectedImage] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Speech Recognition state
  const [isListening, setIsListening] = useState(false)
  const [speechSupported, setSpeechSupported] = useState(false)
  const recognitionRef = useRef<any>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Guest modal
  const [guestAuthOpen, setGuestAuthOpen] = useState(false)

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) setCurrentUserId(data.user.id)
    })
  }, [supabase])

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      setInput(initialPrompt)
    }
  }, [initialPrompt])

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      if (SpeechRecognition) {
        setSpeechSupported(true)
        const rec = new SpeechRecognition()
        rec.continuous = false
        rec.interimResults = false
        rec.lang = 'en-US'
        rec.onresult = (e: any) => {
          const transcript = e.results[0]?.[0]?.transcript || ''
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript))
          setIsListening(false)
        }
        rec.onerror = () => setIsListening(false)
        rec.onend = () => setIsListening(false)
        recognitionRef.current = rec
      }
    }
  }, [])

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    if (isOpen) {
      setTimeout(scrollToBottom, 150)
    }
  }, [isOpen, messages])

  function toggleSpeechRecognition() {
    if (!speechSupported || !recognitionRef.current) {
      alert('Speech-to-text is not supported in this browser.')
      return
    }
    if (isListening) {
      recognitionRef.current.stop()
      setIsListening(false)
    } else {
      try {
        recognitionRef.current.start()
        setIsListening(true)
      } catch {
        setIsListening(false)
      }
    }
  }

  function handleVoiceReadAloud(text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()

    const utterance = new SpeechSynthesisUtterance(text)
    const voiceConfig = FYTRO_VOICE_OPTIONS.find((v) => v.id === selectedVoice)
    if (voiceConfig) {
      utterance.pitch = voiceConfig.pitch
      utterance.rate = voiceConfig.rate
    }
    window.speechSynthesis.speak(utterance)
  }

  function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      alert('Please upload an image file (PNG, JPG, WEBP).')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setSelectedImage(reader.result as string)
    }
    reader.readAsDataURL(file)
  }

  async function handleSendMessage(textToSend?: string) {
    const content = (textToSend || input).trim()
    const imagePayload = selectedImage
    if ((!content && !imagePayload) || thinking) return

    setInput('')
    setSelectedImage(null)
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }
    const userMsgId = `user-${Date.now()}`
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

    const updatedMessages: Message[] = [
      ...messages,
      {
        id: userMsgId,
        role: 'user' as const,
        content: content || (imagePayload ? 'Describe and interact with this image.' : ''),
        timestamp,
        imageUrl: imagePayload || undefined,
      },
    ]
    setMessages(updatedMessages)
    setThinking(true)

    const botMsgId = `bot-${Date.now()}`
    let accumulatedContent = ''

    try {
      const res = await fetch('/api/fytro/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedMessages.map((m) => ({
            role: m.role,
            content: m.content,
            imageUrl: m.imageUrl,
          })),
          mode: isMaskedSession ? 'creative' : 'sanctuary',
          voicePersona: selectedVoice,
        }),
      })

      if (!res.ok || !res.body) throw new Error('Failed to connect to Fytro')

      const reader = res.body.getReader()
      const decoder = new TextDecoder()

      setMessages((prev) => [
        ...prev,
        { id: botMsgId, role: 'assistant', content: '', timestamp },
      ])

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = decoder.decode(value, { stream: true })
        accumulatedContent += chunk

        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === botMsgId ? { ...msg, content: accumulatedContent } : msg
          )
        )
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: botMsgId,
          role: 'assistant',
          content:
            "I'm right here with you. Something momentarily hiccuped with my connection, but your mind space is safe. What were you thinking?",
          timestamp,
        },
      ])
    } finally {
      setThinking(false)
    }
  }

  function handleCopy(id: string, text: string) {
    navigator.clipboard.writeText(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 pointer-events-none flex justify-end animate-fade-in">
      {/* Backdrop overlay */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/40 backdrop-blur-xs pointer-events-auto transition-opacity"
      />

      {/* Drawer Surface */}
      <aside
        className="relative w-full max-w-md sm:max-w-lg bg-white dark:bg-slate-900 border-l border-gray-100 dark:border-slate-800 shadow-2xl flex flex-col h-full pointer-events-auto transition-transform"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 px-5 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between bg-white/80 dark:bg-slate-900/80 backdrop-blur-md">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/fytro-emblem.jpg"
              alt="Fytro"
              className="w-10 h-10 rounded-full object-cover shadow-md shadow-purple-500/25 ring-1 ring-purple-400/30"
            />
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-sm text-gray-900 dark:text-white leading-tight">
                  Fytro Companion
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950/40 text-brand-600 border border-brand-200 dark:border-brand-900/60">
                  Private AI
                </span>
              </div>
              <p className="text-[11px] text-gray-400">Ambient confidant & reflection space</p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {/* Temporary Chat Toggle */}
            <button
              onClick={() => {
                const next = !isMaskedSession
                setIsMaskedSession(next)
                setMessages([
                  {
                    id: 'welcome',
                    role: 'assistant',
                    content: next
                      ? "Temporary Chat active. Nothing here is saved to your history or Memory Vault."
                      : "Hey, I'm Fytro—your private companion. Think freely, untangle difficult feelings, or review thoughts with me right here alongside your feed.",
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                  },
                ])
              }}
              className={`px-2.5 py-1.5 rounded-xl transition-all flex items-center gap-1 text-[11px] font-bold ${
                isMaskedSession
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-slate-800'
              }`}
              title={isMaskedSession ? 'Exit Temporary Chat' : 'Start Temporary Chat (not saved)'}
            >
              <EyeOff size={14} />
              <span className="hidden sm:inline">{isMaskedSession ? 'Temporary' : 'Temp'}</span>
            </button>

            {/* Voice Persona Selector */}
            <button
              onClick={() => setShowVoicePicker(!showVoicePicker)}
              className="p-2 text-gray-400 hover:text-brand-600 dark:hover:text-gray-200 rounded-xl hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
              title="Voice Tone"
            >
              <Volume2 size={16} />
            </button>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 rounded-xl hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors ml-1"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Voice Persona Dropdown */}
        {showVoicePicker && (
          <div className="p-3 bg-purple-50/70 dark:bg-slate-800/80 border-b border-purple-100 dark:border-slate-700 flex items-center justify-between text-xs">
            <span className="font-bold text-gray-700 dark:text-gray-300">Vocal Tone:</span>
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {FYTRO_VOICE_OPTIONS.map((v) => (
                <button
                  key={v.id}
                  onClick={() => {
                    setSelectedVoice(v.id)
                    setShowVoicePicker(false)
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all ${
                    selectedVoice === v.id
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100'
                  }`}
                >
                  {v.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Temporary Chat Banner */}
        {isMaskedSession && (
          <div className="px-4 py-2 bg-indigo-50/80 dark:bg-indigo-950/30 border-b border-dashed border-indigo-200 dark:border-indigo-800 flex items-center justify-between text-[11px] text-indigo-700 dark:text-indigo-300">
            <span className="font-medium flex items-center gap-1.5">
              <EyeOff size={13} />
              Temporary Chat • Not saved to history or Memory Vault
            </span>
          </div>
        )}

        {/* Message Feed */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {messages.map((msg) => {
            const isUser = msg.role === 'user'
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} group`}
              >
                <div
                  className={`p-3.5 sm:p-4 rounded-3xl text-sm leading-relaxed max-w-[88%] break-words shadow-2xs ${
                    isUser
                      ? 'bg-brand-600 text-white rounded-tr-xs'
                      : 'bg-gray-100 dark:bg-slate-800 text-gray-900 dark:text-gray-100 rounded-tl-xs'
                  }`}
                >
                  {msg.imageUrl && (
                    <div className="mb-2.5 overflow-hidden rounded-2xl border border-white/20 dark:border-slate-700/60 max-w-xs">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={msg.imageUrl}
                        alt="Uploaded context"
                        className="w-full h-auto max-h-56 object-cover rounded-xl"
                      />
                    </div>
                  )}
                  {/* Formatted message content */}
                  <div className="space-y-2 text-sm leading-relaxed">
                    {msg.content ? (
                      msg.content
                        .replace(/^#{1,6}\s+/gm, '') // Strip raw markdown headers (#, ##, ###)
                        .replace(/\n{3,}/g, '\n\n')  // Normalize excessive line breaks
                        .split('\n\n')
                        .map((paragraph, idx) => (
                          <p key={idx} className="whitespace-pre-wrap">
                            {paragraph.trim()}
                          </p>
                        ))
                    ) : (
                      thinking && <p className="italic opacity-70">Thinking...</p>
                    )}
                  </div>
                </div>

                {/* Message footer actions */}
                {!isUser && msg.content && (
                  <div className="flex items-center gap-2 mt-1.5 px-1 opacity-0 group-hover:opacity-100 transition-opacity text-[11px] text-gray-400">
                    <button
                      onClick={() => handleCopy(msg.id, msg.content)}
                      className="hover:text-gray-700 dark:hover:text-gray-200 flex items-center gap-1"
                      title="Copy response"
                    >
                      {copiedId === msg.id ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                      <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                    </button>
                    <span>•</span>
                    <button
                      onClick={() => handleVoiceReadAloud(msg.content)}
                      className="hover:text-gray-700 dark:hover:text-gray-200 flex items-center gap-1"
                      title="Listen with vocal persona"
                    >
                      <Volume2 size={12} />
                      <span>Listen</span>
                    </button>
                  </div>
                )}
              </div>
            )
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* Prompt Starters & Mood Chips (Minimal & Collapsible) */}
        <div className="px-4 py-1.5 border-t border-gray-100 dark:border-slate-800 bg-gray-50/60 dark:bg-slate-900/40">
          <div className="flex items-center justify-between">
            <button
              onClick={() => setShowMoodChips(!showMoodChips)}
              className="text-[11px] font-semibold text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 flex items-center gap-1 transition-colors"
            >
              <span>{showMoodChips ? 'Hide mood prompts' : '✦ Prompts'}</span>
            </button>
            {showMoodChips && (
              <span className="text-[10px] text-gray-400">Click to start with a tone</span>
            )}
          </div>

          {showMoodChips && (
            <div className="flex items-center gap-1.5 pt-2 pb-1 overflow-x-auto scrollbar-none animate-fade-in">
              <button
                onClick={() => handleSendMessage('I just need to vent and get this off my chest: ')}
                className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 hover:border-brand-500 text-gray-700 dark:text-gray-300 shrink-0 shadow-2xs"
              >
                💭 Vent
              </button>
              <button
                onClick={() => handleSendMessage('Challenge my assumptions on this perspective: ')}
                className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 hover:border-brand-500 text-gray-700 dark:text-gray-300 shrink-0 shadow-2xs"
              >
                ⚔️ Steel-Man
              </button>
              <button
                onClick={() => handleSendMessage('Help me reframe this thought without judgment: ')}
                className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 hover:border-brand-500 text-gray-700 dark:text-gray-300 shrink-0 shadow-2xs"
              >
                ✨ Reframe
              </button>
            </div>
          )}
        </div>

        {/* Input Bar */}
        <div className="p-4 border-t border-gray-100 dark:border-slate-800 bg-white dark:bg-slate-900">
          {/* Selected Image Preview */}
          {selectedImage && (
            <div className="mb-2 relative inline-block group">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selectedImage}
                alt="Selected preview"
                className="w-16 h-16 object-cover rounded-xl border border-brand-500 shadow-sm"
              />
              <button
                type="button"
                onClick={() => setSelectedImage(null)}
                className="absolute -top-1.5 -right-1.5 bg-gray-900/90 text-white rounded-full p-1 hover:bg-black transition-all"
                title="Remove image"
              >
                <X size={12} />
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleSendMessage()
            }}
            className="flex items-end gap-2 bg-gray-100 dark:bg-slate-800 rounded-2xl p-1.5 pr-2 ring-1 ring-transparent focus-within:ring-brand-500 transition-all"
          >
            {/* Hidden file input */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageSelect}
              className="hidden"
            />

            {/* Image upload button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-2 text-gray-400 hover:text-brand-600 dark:hover:text-gray-200 transition-colors rounded-xl"
              title="Add Image"
            >
              <ImageIcon size={18} />
            </button>

            {/* Auto-growing Textarea */}
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => {
                setInput(e.target.value)
                e.target.style.height = 'auto'
                e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleSendMessage()
                }
              }}
              placeholder={selectedImage ? 'Ask about this image...' : 'Ask Fytro or speak a thought...'}
              className="flex-1 bg-transparent px-2 py-1.5 text-sm text-gray-900 dark:text-white outline-none resize-none max-h-28 overflow-y-auto leading-relaxed"
            />

            {/* Speech to text mic */}
            {speechSupported && (
              <button
                type="button"
                onClick={toggleSpeechRecognition}
                className={`p-2 rounded-xl transition-all ${
                  isListening
                    ? 'bg-rose-500 text-white animate-pulse'
                    : 'text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                }`}
                title={isListening ? 'Listening...' : 'Voice Input'}
              >
                {isListening ? <MicOff size={16} /> : <Mic size={16} />}
              </button>
            )}

            <button
              type="submit"
              disabled={thinking || !input.trim()}
              className="p-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-40 text-white shadow-sm transition-all shrink-0"
            >
              <Send size={15} />
            </button>
          </form>
        </div>
      </aside>

      <GuestAuthModal
        isOpen={guestAuthOpen}
        onClose={() => setGuestAuthOpen(false)}
        actionTitle="Join Private Voices"
        actionDescription="Sign in or create an account to save memories and engage with Fytro."
      />
    </div>
  )
}
