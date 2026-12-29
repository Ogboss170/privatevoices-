'use client'
import { toast } from '@/components/common/ToastProvider'

import React, { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import {
  Sparkles,
  Send,
  Trash2,
  ShieldCheck,
  Compass,
  Flame,
  Lightbulb,
  ArrowLeft,
  Bot,
  RefreshCw,
  Smile,
  Lock,
  Brain,
  Eye,
  EyeOff,
  Plus,
  Check,
  History,
  MessageSquare,
  Pin,
  X,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Feather,
  Scale,
  Shield,
  Zap,
  Image as ImageIcon,
  ChevronDown,
  Settings,
  ArrowUp,
  Square,
  SquarePen,
  FileText,
  Download,
} from 'lucide-react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import {
  DEFAULT_FYTRO_ECOSYSTEM_ACCESS,
  type FytroMode,
  type FytroMemory,
  type FytroReaction,
  type FytroVoiceId,
  type FytroIntelligenceMode,
  type FytroEcosystemAccess,
  type FytroPageContext,
} from '@private-voices/shared'
import {
  FYTRO_VOICE_OPTIONS,
  FYTRO_INTELLIGENCE_MODES,
  isImageGenerationPrompt,
  cleanFytroResponseText,
} from '@private-voices/shared'
import type { FytroSpeed } from '@private-voices/shared'
import { FytroResponseActionBar } from '@/components/fytro/FytroResponseActionBar'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string
  imageUrl?: string
  fileName?: string
  fileContent?: string
}

interface FytroSession {
  id: string
  title: string
  mode: FytroMode
  pinned: boolean
  created_at: string
  updated_at: string
}

const FYTRO_PROMPTS = [
  {
    icon: <Compass size={16} className="text-sky-500" />,
    badge: 'Understand & Learn',
    title: 'Understand a difficult topic',
    desc: 'Break down complex or unfamiliar subjects clearly.',
    starter: 'Explain this complex topic clearly from first principles, and suggest how I can learn it step by step: ',
  },
  {
    icon: <Scale size={16} className="text-amber-500" />,
    badge: 'Opposing Viewpoints',
    title: 'Explore opposing viewpoints',
    desc: 'Steel-man counter-arguments to strengthen independent thinking.',
    starter: 'Here is a perspective I hold strongly. Give me the strongest, good-faith counter-arguments against it: ',
  },
  {
    icon: <Feather size={16} className="text-purple-500" />,
    badge: 'Brainstorm & Decide',
    title: 'Brainstorm & reflect on decisions',
    desc: 'Generate fresh ideas or weigh tradeoffs on personal choices.',
    starter: 'I am weighing a decision or brainstorming a new idea. Help me map the tradeoffs and options clearly: ',
  },
  {
    icon: <Shield size={16} className="text-emerald-500" />,
    badge: 'Anonymity Shield',
    title: 'Audit draft for leaks',
    desc: 'Ensure no identifying details leak before posting masked.',
    starter: 'Review this draft to verify that no identifying details, timestamps, or locations could expose who I am: ',
  },
]

const DEFAULT_WELCOME_MSG: Message = {
  id: 'welcome',
  role: 'assistant',
  content:
    "Fytro — Your Mind Space. Think Freely.\n\nAsk anything to understand difficult topics, explore opposing viewpoints, brainstorm ideas, research unfamiliar subjects, learn new skills, or reflect on personal decisions — with zero engagement hooks.",
  timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
}

export default function FytroPage(): React.JSX.Element {
  const supabase = createSupabaseBrowserClient()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [activeMode, setActiveMode] = useState<FytroMode>('sanctuary')
  const [thinking, setThinking] = useState(false)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [userName, setUserName] = useState<string>('')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Multi-Session Chat History State
  const [sessions, setSessions] = useState<FytroSession[]>([])
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null)
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false)
  const [loadingSessions, setLoadingSessions] = useState(false)
  const [isTemporaryChat, setIsTemporaryChat] = useState(false)

  // Memory Vault State
  const [showVault, setShowVault] = useState(false)
  const [memories, setMemories] = useState<FytroMemory[]>([])
  const [vaultLoading, setVaultLoading] = useState(false)
  const [newMemoryText, setNewMemoryText] = useState('')
  const [newMemoryCategory, setNewMemoryCategory] = useState<'perspective' | 'value' | 'dilemma' | 'goal' | 'context'>('perspective')
  const [savingMemory, setSavingMemory] = useState(false)

  // Message feedback map: messageId -> reaction
  const [feedbackMap, setFeedbackMap] = useState<Record<string, FytroReaction>>({})

  // Voice Interaction State (Speech Recognition & Multi-Voice TTS)
  const [isListening, setIsListening] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [speechSupported, setSpeechSupported] = useState(false)
  const [selectedVoice, setSelectedVoice] = useState<FytroVoiceId>('serene')
  const [showVoiceMenu, setShowVoiceMenu] = useState(false)
  const [selectedImage, setSelectedImage] = useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<{ name: string; content: string } | null>(null)
  const [imageGenMode, setImageGenMode] = useState(false)
  const [showAttachMenu, setShowAttachMenu] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const recognitionRef = useRef<any>(null)
  const [speed, setSpeed] = useState<FytroSpeed>('fast')
  const [intelligenceMode, setIntelligenceMode] = useState<FytroIntelligenceMode>('quick')
  const [activeProject, setActiveProject] = useState<{ id: string; title: string } | null>(null)
  const [isIncognito, setIsIncognito] = useState(false)
  const [fytroMemoryEnabled, setFytroMemoryEnabled] = useState(true)
  const [showModeMenu, setShowModeMenu] = useState(false)
  const [showSpeedMenu, setShowSpeedMenu] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showEcosystemModal, setShowEcosystemModal] = useState(false)
  const [ecosystemAccess, setEcosystemAccess] = useState<FytroEcosystemAccess>(DEFAULT_FYTRO_ECOSYSTEM_ACCESS)
  const [pageContext, setPageContext] = useState<FytroPageContext | null>(null)

  useEffect(() => {
    try {
      const cached = localStorage.getItem('pv_fytro_ecosystem_access')
      if (cached) setEcosystemAccess((prev) => ({ ...prev, ...JSON.parse(cached) }))
      const ctxRaw = localStorage.getItem('pv_fytro_page_context')
      if (ctxRaw) setPageContext(JSON.parse(ctxRaw))
    } catch {}
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) return
      supabase
        .from('privacy_settings')
        .select('fytro_memory_enabled, fytro_ecosystem_access')
        .eq('user_id', data.user.id)
        .maybeSingle()
        .then(({ data: priv }) => {
          if (priv && typeof priv.fytro_memory_enabled === 'boolean') {
            setFytroMemoryEnabled(priv.fytro_memory_enabled)
          }
          if (priv?.fytro_ecosystem_access && typeof priv.fytro_ecosystem_access === 'object') {
            setEcosystemAccess((prev) => ({ ...prev, ...priv.fytro_ecosystem_access }))
          }
        })
    })
  }, [supabase])

  async function toggleEcosystemScope(key: keyof FytroEcosystemAccess) {
    const next = { ...ecosystemAccess, [key]: !ecosystemAccess[key] }
    setEcosystemAccess(next)
    try { localStorage.setItem('pv_fytro_ecosystem_access', JSON.stringify(next)) } catch {}
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        await supabase
          .from('privacy_settings')
          .upsert({ user_id: user.id, fytro_ecosystem_access: next }, { onConflict: 'user_id' })
      }
    } catch {}
  }

  // Tell AppShell to hide the mobile dock once a conversation starts
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('fytro:chat-active', { detail: { active: messages.length > 0 } }))
  }, [messages.length])
  useEffect(() => {
    return () => {
      window.dispatchEvent(new CustomEvent('fytro:chat-active', { detail: { active: false } }))
    }
  }, [])

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      if (SpeechRecognition) {
        setSpeechSupported(true)
        const reco = new SpeechRecognition()
        reco.continuous = false
        reco.interimResults = true
        reco.lang = 'en-US'

        reco.onresult = (event: any) => {
          const transcript = Array.from(event.results)
            .map((res: any) => res[0].transcript)
            .join('')
          setInput(transcript)
        }

        reco.onerror = (e: any) => {
          console.warn('Speech recognition error:', e)
          setIsListening(false)
        }

        reco.onend = () => {
          setIsListening(false)
        }

        recognitionRef.current = reco
      }
    }
  }, [])

  const toggleListening = () => {
    if (!recognitionRef.current) {
      toast('Speech-to-text is not supported by your current browser. Please try Chrome, Edge, or Safari.')
      return
    }

    if (isListening) {
      recognitionRef.current.stop()
      setIsListening(false)
    } else {
      try {
        recognitionRef.current.start()
        setIsListening(true)
      } catch (err) {
        console.warn('Recognition start error:', err)
      }
    }
  }

  // Initialize voice from localStorage if available
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedVoice = localStorage.getItem('fytro_selected_voice') as FytroVoiceId
      if (savedVoice && FYTRO_VOICE_OPTIONS.some((v) => v.id === savedVoice)) {
        setSelectedVoice(savedVoice)
      }
    }
  }, [])

  const handleSelectVoice = (voiceId: FytroVoiceId) => {
    setSelectedVoice(voiceId)
    setShowVoiceMenu(false)
    if (typeof window !== 'undefined') {
      localStorage.setItem('fytro_selected_voice', voiceId)
    }
  }

  const speakText = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      toast('Text-to-speech is not supported by your browser.')
      return
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel()
      setIsSpeaking(false)
      return
    }

    window.speechSynthesis.cancel() // clear queue
    const cleanText = text.replace(/[#*`_~[\]()]/g, '').trim()
    const utterance = new SpeechSynthesisUtterance(cleanText)

    // Lookup chosen voice profile
    const voiceProfile = FYTRO_VOICE_OPTIONS.find((v) => v.id === selectedVoice) || FYTRO_VOICE_OPTIONS[0]
    utterance.rate = voiceProfile.rate
    utterance.pitch = voiceProfile.pitch

    // Find browser matching voice from preferred candidates
    const availableVoices = window.speechSynthesis.getVoices()
    let matchedVoice: SpeechSynthesisVoice | undefined

    for (const pref of voiceProfile.preferredVoices) {
      matchedVoice = availableVoices.find(
        (v) => v.name.toLowerCase().includes(pref.toLowerCase()) || v.voiceURI.toLowerCase().includes(pref.toLowerCase())
      )
      if (matchedVoice) break
    }

    // Fallback: match by language and gender preference
    if (!matchedVoice) {
      if (voiceProfile.gender === 'male') {
        matchedVoice = availableVoices.find(
          (v) => v.lang.startsWith('en') && (v.name.toLowerCase().includes('male') || v.name.toLowerCase().includes('david') || v.name.toLowerCase().includes('george'))
        )
      } else if (voiceProfile.gender === 'female') {
        matchedVoice = availableVoices.find(
          (v) => v.lang.startsWith('en') && (v.name.toLowerCase().includes('female') || v.name.toLowerCase().includes('zira') || v.name.toLowerCase().includes('susan'))
        )
      }
    }

    if (matchedVoice) {
      utterance.voice = matchedVoice
    }

    utterance.onstart = () => setIsSpeaking(true)
    utterance.onend = () => setIsSpeaking(false)
    utterance.onerror = () => setIsSpeaking(false)

    window.speechSynthesis.speak(utterance)
  }

  // Load memories
  const loadMemories = async () => {
    setVaultLoading(true)
    try {
      const res = await fetch('/api/fytro/memories')
      const data = await res.json()
      if (data.memories) {
        setMemories(data.memories)
      }
    } catch (err) {
      console.error('Failed to load memories:', err)
    } finally {
      setVaultLoading(false)
    }
  }

  // Load Sessions
  const loadSessions = async () => {
    setLoadingSessions(true)
    try {
      const res = await fetch('/api/fytro/sessions')
      const data = await res.json()
      if (data.sessions) {
        setSessions(data.sessions)
      }
    } catch (err) {
      console.error('Failed to load sessions:', err)
    } finally {
      setLoadingSessions(false)
    }
  }

  // Switch or open a session
  const selectSession = async (session: FytroSession) => {
    setIsTemporaryChat(false)
    setCurrentSessionId(session.id)
    setActiveMode(session.mode || 'sanctuary')
    setShowHistoryDrawer(false)
    setShowVault(false)
    try {
      const res = await fetch(`/api/fytro/messages?sessionId=${session.id}`)
      const data = await res.json()
      if (data.messages && data.messages.length > 0) {
        setMessages(
          data.messages.map((m: any) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            timestamp: new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          }))
        )
      } else {
        setMessages([])
      }

      // Also fetch user feedback for this session
      fetch(`/api/fytro/feedback?sessionId=${session.id}`)
        .then((r) => r.json())
        .then((fbData) => {
          if (fbData.feedback) {
            const map: Record<string, FytroReaction> = {}
            for (const fb of fbData.feedback) {
              map[fb.message_id] = fb.reaction
            }
            setFeedbackMap(map)
          }
        })
        .catch(console.warn)
    } catch (e) {
      console.error(e)
    }
  }

  // Create a brand new session
  const startNewSession = async () => {
    setIsTemporaryChat(false)
    try {
      const res = await fetch('/api/fytro/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'New Exploration',
          mode: activeMode,
        }),
      })
      const data = await res.json()
      if (data.session) {
        setSessions((prev) => [data.session, ...prev])
        setCurrentSessionId(data.session.id)
        setMessages([])
        setShowHistoryDrawer(false)
        setShowVault(false)
      }
    } catch (e) {
      console.error(e)
    }
  }

  // Toggle Temporary Chat (no session history, no Memory Vault context)
  const toggleTemporaryChat = (forceState?: boolean) => {
    const next = typeof forceState === 'boolean' ? forceState : !isTemporaryChat
    setIsTemporaryChat(next)
    setCurrentSessionId(null)
    setMessages([])
    setFeedbackMap({})
    setShowHistoryDrawer(false)
    setShowVault(false)
  }

  // Delete a session
  const handleDeleteSession = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!confirm('Permanently delete this chat exploration?')) return
    try {
      await fetch(`/api/fytro/sessions?id=${id}`, { method: 'DELETE' })
      setSessions((prev) => prev.filter((s) => s.id !== id))
      if (currentSessionId === id) {
        setCurrentSessionId(null)
        setMessages([])
      }
    } catch (err) {
      console.error(err)
    }
  }

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (data.user) {
        setCurrentUserId(data.user.id)
        
        // Fetch current profile to get exact display_name or username
        let resolvedName = ''
        try {
          const { data: profile } = await supabase
            .from('profiles')
            .select('display_name, username')
            .eq('id', data.user.id)
            .maybeSingle()

          if (profile?.display_name?.trim()) {
            resolvedName = profile.display_name.trim()
          } else if (profile?.username?.trim()) {
            resolvedName = profile.username.trim()
          }
        } catch {}

        if (!resolvedName) {
          resolvedName =
            data.user.user_metadata?.full_name ||
            data.user.user_metadata?.display_name ||
            data.user.user_metadata?.username ||
            data.user.email?.split('@')[0] ||
            ''
        }

        if (resolvedName) {
          setUserName(resolvedName.charAt(0).toUpperCase() + resolvedName.slice(1))
        } else {
          setUserName('')
        }

        loadMemories()
        loadSessions()
      } else {
        setUserName('')
        setCurrentUserId(null)
      }
    })
  }, [supabase])

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newMemoryText.trim() || savingMemory) return

    setSavingMemory(true)
    try {
      const res = await fetch('/api/fytro/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memoryText: newMemoryText.trim(),
          category: newMemoryCategory,
        }),
      })
      const data = await res.json()
      if (data.memory) {
        setMemories((prev) => [data.memory, ...prev])
        setNewMemoryText('')
      }
    } catch (err) {
      console.error('Failed to add memory:', err)
    } finally {
      setSavingMemory(false)
    }
  }

  const handleDeleteMemory = async (id: string) => {
    try {
      await fetch(`/api/fytro/memories?id=${id}`, { method: 'DELETE' })
      setMemories((prev) => prev.filter((m) => m.id !== id))
    } catch (err) {
      console.error('Failed to delete memory:', err)
    }
  }

  const handleBurnMemories = async () => {
    if (!confirm('Burn Memory Vault? Fytro will forget everything stored about your perspective.')) return
    try {
      await fetch('/api/fytro/memories?burnAll=true', { method: 'DELETE' })
      setMemories([])
    } catch (err) {
      console.error('Failed to burn memories:', err)
    }
  }

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    if (file.type.startsWith('image/')) {
      const reader = new FileReader()
      reader.onload = () => {
        setSelectedImage(reader.result as string)
      }
      reader.readAsDataURL(file)
      return
    }

    const isTextLike =
      file.type.startsWith('text/') ||
      /\.(txt|md|markdown|csv|json|log|xml|ya?ml|tsx?|jsx?|py|html|css|sql)$/i.test(file.name)

    if (!isTextLike) {
      toast('Supported attachments: images (PNG, JPG, WEBP) and text/code documents (TXT, MD, CSV, JSON, LOG, etc.).')
      return
    }

    try {
      const raw = await file.text()
      const maxChars = 24000
      const content =
        raw.length > maxChars
          ? `${raw.slice(0, maxChars)}\n\n[Truncated after ${maxChars.toLocaleString()} characters]`
          : raw
      setSelectedFile({ name: file.name, content })
    } catch {
      toast('Could not read the selected file.')
    }
  }

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend || input).trim()
    const imagePayload = textToSend ? null : selectedImage
    const filePayload = textToSend ? null : selectedFile
    const wantsImageGen = !imagePayload && !filePayload && (imageGenMode || isImageGenerationPrompt(text))
    if ((!text && !imagePayload && !filePayload) || thinking) return

    setInput('')
    setSelectedImage(null)
    setSelectedFile(null)
    setImageGenMode(false)
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }

    // Auto-create session only when NOT in Temporary Chat mode
    let activeSid = isTemporaryChat ? null : currentSessionId
    if (!isTemporaryChat && !activeSid && currentUserId) {
      try {
        const titleBase = text || filePayload?.name || 'Image interaction'
        const titleSnippet = titleBase.length > 30 ? titleBase.slice(0, 30) + '...' : titleBase
        const sRes = await fetch('/api/fytro/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: titleSnippet,
            mode: activeMode,
          }),
        })
        const sData = await sRes.json()
        if (sData.session) {
          activeSid = sData.session.id
          setCurrentSessionId(activeSid)
          setSessions((prev) => [sData.session, ...prev])
        }
      } catch (err) {
        console.error('Failed auto-session creation:', err)
      }
    }

    const displayContent =
      text ||
      (filePayload
        ? `Review attached file: ${filePayload.name}`
        : imagePayload
        ? 'Describe and interact with this image.'
        : '')

    const userMsg: Message = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: displayContent,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      imageUrl: imagePayload || undefined,
      fileName: filePayload?.name,
      fileContent: filePayload?.content,
    }

    const updatedMessages = [...messages, userMsg]
    setMessages(updatedMessages)
    if (!textToSend) setInput('')
    setThinking(true)

    // Persist user message to DB only if persistent session exists
    if (!isTemporaryChat && activeSid) {
      fetch('/api/fytro/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: activeSid,
          role: 'user',
          content: displayContent,
        }),
      }).catch(console.error)
    }

    // Prepare assistant message placeholder for live streaming
    const botMsgId = `b-${Date.now()}`
    const botTimestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    let accumulatedContent = ''

    try {
      if (wantsImageGen && text) {
        const cleanPrompt = text.replace(/^\/imagine\s+/i, '').trim()
        const imgRes = await fetch('/api/fytro/image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: cleanPrompt }),
        })
        const imgData = await imgRes.json()
        if (!imgRes.ok || !imgData.imageUrl) {
          throw new Error(imgData?.error || 'Image generation failed')
        }
        const replyText = `Here is the generated image for "${imgData.prompt}".`
        setMessages((prev) => [
          ...prev,
          {
            id: botMsgId,
            role: 'assistant',
            content: replyText,
            imageUrl: imgData.imageUrl,
            timestamp: botTimestamp,
          },
        ])
        if (!isTemporaryChat && activeSid) {
          fetch('/api/fytro/messages', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sessionId: activeSid,
              role: 'assistant',
              content: replyText,
            }),
          }).catch(console.error)
        }
        return
      }

      const res = await fetch('/api/fytro/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedMessages.map((m) => ({
            role: m.role,
            content: m.fileContent
              ? `${m.content}\n\n[Attached document: ${m.fileName}]\n${m.fileContent}`
              : m.content,
            imageUrl: m.imageUrl,
          })),
          mode: activeMode,
          speed,
          intelligenceMode,
          projectId: activeProject?.id || null,
          temporary: isTemporaryChat || isIncognito,
          ecosystemAccess,
          pageContext,
          memories: (isTemporaryChat || isIncognito || !fytroMemoryEnabled)
            ? []
            : memories.map((m) => ({
                category: m.category,
                memoryText: m.memoryText,
              })),
        }),
      })

      if (!res.ok || !res.body) {
        throw new Error('Inference connection failed')
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()

      // Add initial empty bot message
      setMessages((prev) => [
        ...prev,
        {
          id: botMsgId,
          role: 'assistant',
          content: '',
          timestamp: botTimestamp,
        },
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

      // Persist completed bot message only when not in Temporary Chat mode
      if (!isTemporaryChat && activeSid && accumulatedContent.trim()) {
        fetch('/api/fytro/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: activeSid,
            role: 'assistant',
            content: accumulatedContent,
          }),
        }).catch(console.error)
      }
    } catch (err) {
      console.error('Error during streaming Fytro response:', err)
      // Only set error message if nothing was streamed yet
      if (!accumulatedContent.trim()) {
        setMessages((prev) => {
          const exists = prev.some((msg) => msg.id === botMsgId)
          if (exists) {
            return prev.map((msg) =>
              msg.id === botMsgId
                ? {
                    ...msg,
                    content:
                      "I'm here with you. Something momentarily disrupted my response stream, but your mind space is safe. What were you thinking?",
                  }
                : msg
            )
          }
          return [
            ...prev,
            {
              id: botMsgId,
              role: 'assistant',
              content:
                "I'm here with you. Something momentarily disrupted my response stream, but your mind space is safe. What were you thinking?",
              timestamp: botTimestamp,
            },
          ]
        })
      }
    } finally {
      setThinking(false)
    }
  }

  const handleClear = () => {
    if (confirm('Burn this view? All messages will be cleared from your screen.')) {
      setMessages([])
      setCurrentSessionId(null)
      setFeedbackMap({})
    }
  }

  // Regenerate last assistant response
  const handleRegenerate = async (botMsgId: string) => {
    if (thinking) return
    // Find index of bot message
    const botIdx = messages.findIndex((m) => m.id === botMsgId)
    if (botIdx === -1) return

    // Find preceding user message
    let precedingUserText = ''
    for (let i = botIdx - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        precedingUserText = messages[i].content
        break
      }
    }

    if (!precedingUserText) return

    // Filter messages up to the user message
    const truncated = messages.slice(0, botIdx)
    setMessages(truncated)
    handleSend(precedingUserText)
  }

  const ephemeral = isTemporaryChat || isIncognito
  const chatActive = messages.length > 0

  const resetConversation = () => {
    setMessages([])
    setCurrentSessionId(null)
    setFeedbackMap({})
    setSelectedImage(null)
    setSelectedFile(null)
    setImageGenMode(false)
    setInput('')
    setShowVault(false)
  }

  const handleSelectMode = (choice: FytroMode | 'incognito') => {
    setShowModeMenu(false)
    if (choice === 'incognito') {
      setActiveMode('shield')
      setIsIncognito(true)
      setIsTemporaryChat(true)
      resetConversation()
      return
    }
    if (isIncognito) {
      setIsIncognito(false)
      setIsTemporaryChat(false)
      resetConversation()
    }
    setActiveMode(choice)
  }

  const MODE_MENU: Array<{ id: FytroMode | 'incognito'; label: string; desc: string }> = [
    { id: 'sanctuary', label: 'Sanctuary', desc: 'Warm, thoughtful and accurate' },
    { id: 'challenger', label: 'Challenger', desc: 'Stress-test ideas and assumptions' },
    { id: 'creative', label: 'Creative', desc: 'Brainstorm and write vividly' },
    { id: 'incognito', label: 'Masked Incognito', desc: 'Anonymity Shield, nothing saved' },
  ]

  const subtitle = isIncognito
    ? 'Masked Incognito · nothing is saved'
    : isTemporaryChat
    ? 'Temporary chat · not saved to history'
    : 'Ask Fytro anything...'

  const canSend = (!!input.trim() || !!selectedImage || !!selectedFile) && !thinking

  return (
    <div
      className={`fytro-root flex flex-col relative overflow-hidden bg-[#05030f] text-white ${
        chatActive ? 'h-[100dvh]' : 'h-[calc(100dvh-4rem)]'
      } md:h-screen`}
    >
      {/* Ambient glows */}
      <div className="pointer-events-none absolute -top-32 -right-40 w-[420px] h-[420px] rounded-full bg-violet-700/25 blur-3xl" />
      <div className="pointer-events-none absolute bottom-10 -left-48 w-[420px] h-[420px] rounded-full bg-indigo-700/20 blur-3xl" />

      {/* Top bar */}
      <div className="relative z-20 flex items-center justify-between px-3 py-2.5">
        <div className="flex items-center min-w-[120px]">
          <button
            onClick={() => {
              const next = !isTemporaryChat
              setIsTemporaryChat(next)
              if (!next) setIsIncognito(false)
              resetConversation()
            }}
            title={isTemporaryChat ? 'Exit temporary chat' : 'Temporary chat'}
            aria-label="Temporary Chat"
            className={`p-2 rounded-full transition-colors ${isTemporaryChat ? 'bg-violet-500/20 text-violet-300' : 'hover:bg-white/10'}`}
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 3a9 9 0 0 1 7.8 13.5L21 21l-4.6-1.2A9 9 0 1 1 12 3z"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeDasharray="2.6 2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        <div className="relative">
          <button
            onClick={() => setShowModeMenu((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-white/10 text-lg font-bold"
            aria-label="Fytro modes"
          >
            Fytro <ChevronDown size={18} />
          </button>
          {showModeMenu && (
            <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 w-72 rounded-2xl bg-[#100c22] border border-white/10 shadow-2xl p-1.5 z-40">
              {MODE_MENU.map((m) => {
                const selected = m.id === 'incognito' ? isIncognito : !isIncognito && activeMode === m.id
                return (
                  <button
                    key={m.id}
                    onClick={() => handleSelectMode(m.id)}
                    className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-white/5 flex items-center justify-between"
                  >
                    <span>
                      <span className="block text-sm font-semibold">{m.label}</span>
                      <span className="block text-xs text-white/50">{m.desc}</span>
                    </span>
                    {selected && <Check size={16} className="text-violet-400" />}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end min-w-[120px] gap-1">
          <button
            type="button"
            onClick={() => setShowVault(true)}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
            title="Fytro's memory is separate from your social messages. Tap to manage Memory Vault."
          >
            <Shield size={12} />
            <span>Isolated Memory</span>
          </button>
          <button
            onClick={() => setShowHistoryDrawer(true)}
            className="p-2 rounded-full hover:bg-white/10"
            title="History"
            aria-label="History"
          >
            <History size={21} />
          </button>
          <button onClick={resetConversation} className="p-2 rounded-full hover:bg-white/10" title="New chat" aria-label="New chat">
            <SquarePen size={20} />
          </button>
          <button
            onClick={() => setShowSettings((v) => !v)}
            className="p-2 rounded-full hover:bg-white/10"
            title="Settings"
            aria-label="Settings"
          >
            <Settings size={21} />
          </button>
        </div>

        {showSettings && (
          <div className="absolute right-3 top-full mt-1 w-72 rounded-2xl bg-[#100c22] border border-white/10 shadow-2xl p-1.5 z-40">
            <p className="px-3 pt-2 pb-1 text-[11px] uppercase tracking-wider text-white/40 font-bold">Voice persona</p>
            {FYTRO_VOICE_OPTIONS.map((v) => (
              <button
                key={v.id}
                onClick={() => handleSelectVoice(v.id)}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/5 flex items-center justify-between text-sm"
              >
                <span>
                  {v.name}
                  <span className="block text-xs text-white/50">{v.tone}</span>
                </span>
                {selectedVoice === v.id && <Check size={14} className="text-violet-400" />}
              </button>
            ))}
            <div className="h-px bg-white/10 my-1" />
            <button
              onClick={() => {
                setShowVault(true)
                setShowSettings(false)
              }}
              className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-white/5 flex items-center gap-2 text-sm"
            >
              <Brain size={16} /> Memory Vault ({memories.length})
            </button>
            <button
              onClick={() => {
                setShowEcosystemModal(true)
                setShowSettings(false)
              }}
              className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-white/5 flex items-center gap-2 text-sm"
            >
              <ShieldCheck size={16} className="text-emerald-400" /> Ecosystem Access
            </button>
            <button
              onClick={() => {
                setShowSettings(false)
                setShowSpeedMenu(true)
              }}
              className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-white/5 flex items-center gap-2 text-sm"
            >
              <Zap size={16} /> Response mode: {speed === 'fast' ? 'Fast' : 'Thinking'}
            </button>
            <button
              onClick={() => {
                setShowSettings(false)
                resetConversation()
              }}
              className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-white/5 flex items-center gap-2 text-sm text-rose-400"
            >
              <Flame size={16} /> Clear conversation
            </button>
          </div>
        )}
      </div>

      {/* History drawer */}
      {showHistoryDrawer && (
        <div className="absolute inset-0 z-30 flex justify-end bg-black/50" onClick={() => setShowHistoryDrawer(false)}>
          <div
            className="w-80 max-w-[85%] h-full bg-[#100c22] border-l border-white/10 p-4 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3">
              <h3 className="font-bold">History</h3>
              <button onClick={() => setShowHistoryDrawer(false)} className="p-1 text-white/60 hover:text-white">
                <X size={18} />
              </button>
            </div>
            <button
              onClick={() => {
                resetConversation()
                setShowHistoryDrawer(false)
              }}
              className="w-full py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-sm font-bold flex items-center justify-center gap-2"
            >
              <Plus size={15} /> New chat
            </button>
            <div className="flex-1 overflow-y-auto mt-3 space-y-1">
              {loadingSessions ? (
                <p className="text-xs text-white/40 text-center py-8">Loading...</p>
              ) : sessions.length === 0 ? (
                <p className="text-xs text-white/40 text-center py-8">No conversations yet.</p>
              ) : (
                sessions.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => {
                      setIsIncognito(false)
                      selectSession(s)
                    }}
                    className={`group p-2.5 rounded-xl cursor-pointer text-sm flex items-center justify-between ${
                      currentSessionId === s.id ? 'bg-violet-500/15' : 'hover:bg-white/5'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <MessageSquare size={14} className="text-violet-400 shrink-0" />
                      <span className="truncate">{s.title}</span>
                    </span>
                    <button
                      onClick={(e) => handleDeleteSession(s.id, e)}
                      className="opacity-0 group-hover:opacity-100 p-1 text-white/40 hover:text-rose-400"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Ecosystem Access Modal (Fytro -> Ecosystem Access) */}
      {showEcosystemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setShowEcosystemModal(false)}>
          <div
            className="w-full max-w-lg rounded-2xl bg-[#100c22] border border-white/15 p-5 space-y-4 max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base flex items-center gap-2">
                  <ShieldCheck size={18} className="text-emerald-400" />
                  <span>Fytro · Ecosystem Access</span>
                </h3>
                <p className="text-xs text-white/60 mt-0.5">
                  Your intelligent companion across Private Voices. Control what Fytro can access.
                </p>
              </div>
              <button onClick={() => setShowEcosystemModal(false)} className="p-1 text-white/60 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2">
              {(
                [
                  { key: 'readFeed', label: 'Home / Feed', desc: 'Understand posts and discussions', tier: 'Read' },
                  { key: 'readExplore', label: 'Explore', desc: 'Discover topics, people and conversations', tier: 'Discover' },
                  { key: 'readNotifications', label: 'Notifications', desc: 'Understand activity and updates', tier: 'Read' },
                  { key: 'readTodaysThought', label: "Today's Thought", desc: 'Reflect and explore daily ideas', tier: 'Read' },
                  { key: 'readCurrentPage', label: 'Current Page Context', desc: 'Understand the post or discussion you opened', tier: 'Read' },
                  { key: 'readProfile', label: 'Profile (Read)', desc: 'Read your profile & posting activity', tier: 'Read' },
                  { key: 'assistProfile', label: 'Profile (Assist)', desc: 'Suggest bio & profile improvements', tier: 'Assist' },
                  { key: 'assistCreate', label: 'Create', desc: 'Help create and prepare content', tier: 'Draft + Approve' },
                  { key: 'readDMs', label: 'DMs (Read)', desc: 'Read authorized DM conversations', tier: 'Restricted' },
                  { key: 'assistDMs', label: 'DMs (Assist)', desc: 'Help draft and understand DM replies', tier: 'Restricted' },
                  { key: 'proactiveSuggestions', label: 'Proactive Suggestions', desc: 'Non-intrusive suggestions without auto-acting', tier: 'Hybrid' },
                ] as const
              ).map((item) => {
                const enabled = ecosystemAccess[item.key]
                const isRestricted = item.tier === 'Restricted'
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleEcosystemScope(item.key)}
                    className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-left transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-white">{item.label}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isRestricted
                              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              : 'bg-violet-500/15 text-violet-300 border border-violet-500/30'
                          }`}
                        >
                          {item.tier}
                        </span>
                      </div>
                      <div className="text-xs text-white/55 mt-0.5">{item.desc}</div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                        enabled ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-white/10 text-white/50'
                      }`}
                    >
                      {enabled ? 'Allowed' : 'Off'}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-1.5">
              <div className="text-xs font-bold text-violet-300 uppercase tracking-wider">3-Level Permission Model</div>
              <div className="text-[11px] text-white/70 space-y-1">
                <div>• <strong>Level 1 — Read:</strong> Read authorized information &amp; understand context</div>
                <div>• <strong>Level 2 — Assist:</strong> Analyze, recommend, draft &amp; prepare actions</div>
                <div>• <strong>Level 3 — Act:</strong> Execute approved actions (explicit approval + backend auth)</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Body */}
      {showVault ? (
        <div className="relative z-10 flex-1 overflow-y-auto px-4 py-3 space-y-4 max-w-2xl w-full mx-auto">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold flex items-center gap-2">
              <Brain size={18} className="text-violet-400" /> Memory Vault
            </h2>
            <button onClick={() => setShowVault(false)} className="p-1 text-white/60 hover:text-white">
              <X size={18} />
            </button>
          </div>
          <form onSubmit={handleAddMemory} className="flex gap-2">
            <input
              value={newMemoryText}
              onChange={(e) => setNewMemoryText(e.target.value)}
              placeholder="Teach Fytro something about you..."
              className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm placeholder-white/40 focus:outline-none focus:ring-1 focus:ring-violet-500"
            />
            <button
              type="submit"
              disabled={!newMemoryText.trim() || savingMemory}
              className="px-3 rounded-xl bg-violet-600 disabled:opacity-40"
            >
              <Plus size={16} />
            </button>
          </form>
          {vaultLoading ? (
            <p className="text-xs text-white/40">Loading...</p>
          ) : memories.length === 0 ? (
            <p className="text-xs text-white/40 text-center py-8">Vault is empty.</p>
          ) : (
            <div className="space-y-2">
              {memories.map((m) => (
                <div key={m.id} className="group p-3 rounded-xl bg-white/5 border border-white/10 flex justify-between gap-3">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-violet-400">{m.category}</span>
                    <p className="text-sm">{m.memoryText}</p>
                  </div>
                  <button onClick={() => handleDeleteMemory(m.id)} className="text-white/40 hover:text-rose-400">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              <button onClick={handleBurnMemories} className="text-xs font-bold text-rose-400 hover:underline">
                Burn all memories
              </button>
            </div>
          )}
        </div>
      ) : !chatActive ? (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/fytro-emblem.jpg"
            alt="Fytro"
            className="w-40 h-40 md:w-44 md:h-44 rounded-full object-cover mb-6 shadow-[0_0_80px_rgba(124,58,237,0.55)]"
          />
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">What should we explore?</h1>
          <p className="text-lg text-violet-400 mt-1.5">{subtitle}</p>
        </div>
      ) : (
        <div className="relative z-10 flex-1 overflow-y-auto">
          <div className="max-w-2xl mx-auto px-4 py-3 space-y-5">
            {messages.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[82%] bg-white/10 rounded-3xl rounded-br-md px-4 py-2.5 text-[15px] leading-relaxed">
                    {m.imageUrl && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={m.imageUrl} alt="Attachment" className="mb-2 max-h-56 rounded-xl object-cover" />
                    )}
                    {m.fileName && (
                      <div className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 text-xs text-violet-200">
                        <FileText size={13} />
                        <span className="truncate max-w-[200px]">{m.fileName}</span>
                      </div>
                    )}
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  </div>
                </div>
              ) : (
                <div key={m.id}>
                  <div className="flex items-center gap-2 mb-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/images/fytro-emblem.jpg" alt="" className="w-6 h-6 rounded-full object-cover" />
                    <span className="text-sm font-bold">Fytro</span>
                  </div>
                  {m.imageUrl && (
                    <div className="mb-3 relative inline-block group">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={m.imageUrl}
                        alt="Generated by Fytro"
                        className="w-full max-w-sm rounded-2xl border border-white/10 shadow-lg"
                      />
                      <a
                        href={m.imageUrl}
                        download={`fytro-${m.id}.png`}
                        className="absolute bottom-2.5 right-2.5 px-2.5 py-1.5 rounded-full bg-black/70 hover:bg-black text-white text-xs font-medium flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Download image"
                      >
                        <Download size={13} /> Save
                      </a>
                    </div>
                  )}
                  <div className="space-y-3 text-[15px] leading-7 text-white/90">
                    {m.content ? (
                      cleanFytroResponseText(m.content)
                        .split('\n\n')
                        .map((p, i) => (
                          <p key={i} className="whitespace-pre-wrap">
                            {p.trim()}
                          </p>
                        ))
                    ) : (
                      <p className="italic text-white/50">{speed === 'thinking' ? 'Thinking deeply...' : 'Thinking...'}</p>
                    )}
                  </div>
                  <div className="dark">
                    <FytroResponseActionBar
                      messageId={m.id}
                      sessionId={currentSessionId}
                      content={m.content}
                      isStreaming={thinking && messages[messages.length - 1]?.id === m.id}
                      isSpeaking={isSpeaking}
                      currentReaction={feedbackMap[m.id] || null}
                      onRegenerate={() => handleRegenerate(m.id)}
                      onToggleSpeech={speakText}
                      onReactionChange={(reaction) =>
                        setFeedbackMap((prev) => {
                          const u = { ...prev }
                          if (reaction) u[m.id] = reaction
                          else delete u[m.id]
                          return u
                        })
                      }
                    />
                  </div>
                </div>
              )
            )}
            {thinking && messages[messages.length - 1]?.role === 'user' && (
              <div className="flex items-center gap-2 text-white/50 text-sm">
                <span className="w-2 h-2 rounded-full bg-violet-500 animate-ping" />
                {speed === 'thinking' ? 'Thinking deeply...' : 'Thinking...'}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>
      )}

      {/* Composer */}
      <div className="relative z-20 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-2xl mx-auto">
          {(selectedImage || selectedFile || imageGenMode) && (
            <div className="mb-2 ml-2 flex flex-wrap items-center gap-2">
              {imageGenMode && (
                <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#141028] border border-violet-500/60 text-xs">
                  <Sparkles size={15} className="text-violet-400 shrink-0" />
                  <span className="text-white/90">Generate image</span>
                  <button type="button" onClick={() => setImageGenMode(false)} className="text-white/60 hover:text-white">
                    <X size={13} />
                  </button>
                </div>
              )}
              {selectedImage && (
                <div className="relative inline-block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={selectedImage} alt="Selected" className="w-16 h-16 object-cover rounded-xl border border-violet-500" />
                  <button
                    type="button"
                    onClick={() => setSelectedImage(null)}
                    className="absolute -top-1.5 -right-1.5 bg-black/90 rounded-full p-1"
                  >
                    <X size={11} />
                  </button>
                </div>
              )}
              {selectedFile && (
                <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#141028] border border-violet-500/60 text-xs">
                  <FileText size={15} className="text-violet-400 shrink-0" />
                  <span className="truncate max-w-[180px] text-white/90">{selectedFile.name}</span>
                  <button type="button" onClick={() => setSelectedFile(null)} className="text-white/60 hover:text-white">
                    <X size={13} />
                  </button>
                </div>
              )}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleSend()
            }}
            className="flex items-end gap-1 rounded-[32px] bg-[#141028]/90 border border-white/10 pl-2 pr-1.5 py-1.5 backdrop-blur"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.txt,.md,.markdown,.csv,.json,.log,.xml,.yaml,.yml,.ts,.tsx,.js,.jsx,.py,.html,.css,.sql"
              onChange={handleFileSelect}
              className="hidden"
            />
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowAttachMenu((v) => !v)}
                className="p-2.5 rounded-full hover:bg-white/10"
                title="Attach or generate image"
                aria-label="Attach"
              >
                <Plus size={22} />
              </button>
              {showAttachMenu && (
                <div className="absolute left-0 bottom-full mb-2 w-56 rounded-2xl bg-[#100c22] border border-white/10 shadow-2xl p-1.5 z-40">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false)
                      fileInputRef.current?.click()
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-white/5 flex items-center gap-2.5 text-sm"
                  >
                    <ImageIcon size={16} className="text-white/80" /> Attach image or file
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false)
                      setImageGenMode(true)
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-white/5 flex items-center gap-2.5 text-sm"
                  >
                    <Sparkles size={16} className="text-violet-400" /> Generate image
                  </button>
                </div>
              )}
            </div>
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => {
                setInput(e.target.value)
                e.target.style.height = 'auto'
                e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleSend()
                }
              }}
              placeholder={
                isListening
                  ? 'Listening...'
                  : imageGenMode
                  ? 'Describe the image to generate...'
                  : 'Ask anything...'
              }
              className="flex-1 bg-transparent py-3 px-1 text-[15px] text-white placeholder-violet-300/70 focus:outline-none resize-none max-h-36 leading-relaxed"
            />
            <div className="relative shrink-0 self-center">
              <button
                type="button"
                onClick={() => setShowSpeedMenu((v) => !v)}
                className="flex items-center gap-1 px-2.5 py-2 rounded-full hover:bg-white/10 text-sm"
                aria-label="Intelligence mode"
              >
                {FYTRO_INTELLIGENCE_MODES.find((m) => m.id === intelligenceMode)?.shortLabel || 'Quick'}{' '}
                <ChevronDown size={15} />
              </button>
              {showSpeedMenu && (
                <div className="absolute right-0 bottom-full mb-2 w-64 rounded-2xl bg-[#100c22] border border-white/10 shadow-2xl p-1.5 z-40">
                  {FYTRO_INTELLIGENCE_MODES.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => {
                        setIntelligenceMode(o.id)
                        setSpeed(o.id === 'quick' ? 'fast' : 'thinking')
                        setShowSpeedMenu(false)
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/5 flex items-center justify-between"
                    >
                      <span>
                        <span className="block text-sm font-semibold">{o.label}</span>
                        <span className="block text-xs text-white/50">{o.description}</span>
                      </span>
                      {intelligenceMode === o.id && <Check size={14} className="text-violet-400" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {canSend ? (
              <button
                type="submit"
                className="w-12 h-12 rounded-full bg-white text-[#0b0820] flex items-center justify-center shrink-0 hover:scale-105 active:scale-95 transition-transform"
                aria-label="Send"
              >
                <ArrowUp size={20} strokeWidth={2.6} />
              </button>
            ) : (
              <button
                type="button"
                onClick={toggleListening}
                disabled={!speechSupported || thinking}
                className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 transition-transform hover:scale-105 disabled:opacity-60 ${
                  isListening ? 'bg-rose-500 text-white animate-pulse' : 'bg-white text-[#0b0820]'
                }`}
                title={speechSupported ? (isListening ? 'Stop' : 'Voice') : 'Voice not supported in this browser'}
                aria-label="Voice"
              >
                {isListening ? (
                  <Square size={14} fill="currentColor" />
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                    <rect x="2" y="9" width="2" height="6" rx="1" />
                    <rect x="6" y="6" width="2" height="12" rx="1" />
                    <rect x="10" y="3" width="2" height="18" rx="1" />
                    <rect x="14" y="6" width="2" height="12" rx="1" />
                    <rect x="18" y="9" width="2" height="6" rx="1" />
                  </svg>
                )}
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  )
}
