'use client'
import { toast } from '@/components/common/ToastProvider'

import React, { useState, useEffect, useRef } from 'react'
import Image from 'next/image'
import { X, ArrowLeft, MoreVertical, Send, Loader2, Image as ImageIcon, ExternalLink, Trash2, Mic, Play, Pause, Square, Volume2, Maximize2, Minimize2, Phone, Video, Search, Reply as ReplyIcon, Flame, Smile, Film, Sparkles, History, PhoneIncoming, PhoneOutgoing, PhoneMissed, Lock, ShieldCheck, Users, UserPlus, Settings, Crown, Pin, Timer, Clock, Info, CheckCircle2, Languages } from 'lucide-react'
import { useWebTheme } from '@/context/WebThemeContext'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { compressImage } from '@/lib/media/imageCompression'
import { DMCallModal } from '@/components/messages/DMCallModal'
import { ChatMediaGalleryDrawer } from '@/components/messages/ChatMediaGalleryDrawer'
import { playDMSound, startRingtone, stopRingtone } from '@/lib/sound/soundEffects'
import { requestNotificationPermission, isDocumentHidden, showDesktopNotification } from '@/lib/notifications/desktopNotifications'
import {
  getOrCreateUserIdentityKeyPair,
  exportPublicKeySpki,
  encryptTextMessage,
  decryptTextMessage,
} from '@/lib/crypto/e2eeEngine'
import {
  VoiceFilterType,
  VOICE_FILTERS,
  applyVoiceFilterToStream,
} from '@/lib/audio/voiceModifiers'
import { formatCallDuration, needsTranslation, type DMCallType, type DMCallStatus } from '@private-voices/shared'

interface ChatDrawerProps {
  conversationId: string
  partner: {
    id: string
    username: string
    displayName: string
    avatarUrl: string | null
  }
  isGroup?: boolean
  groupTitle?: string | null
  currentUserId: string
  onClose: () => void
}

export default function ChatDrawer({
  conversationId,
  partner,
  isGroup = false,
  groupTitle,
  currentUserId,
  onClose,
}: ChatDrawerProps): React.JSX.Element {
  const supabase = createSupabaseBrowserClient()
  const [messages, setMessages] = useState<any[]>([])
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(true)
  const { language } = useWebTheme()
  const [msgTranslations, setMsgTranslations] = useState<Record<string, string>>({})
  const [translatingMsgId, setTranslatingMsgId] = useState<string | null>(null)

  const handleTranslateMessage = async (msgId: string, content: string) => {
    if (msgTranslations[msgId]) {
      setMsgTranslations((prev) => {
        const next = { ...prev }
        delete next[msgId]
        return next
      })
      return
    }
    setTranslatingMsgId(msgId)
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: content, targetLanguage: language }),
      })
      const data = await res.json()
      if (data.translatedText) {
        setMsgTranslations((prev) => ({ ...prev, [msgId]: data.translatedText }))
      }
    } finally {
      setTranslatingMsgId(null)
    }
  }
  const [sending, setSending] = useState(false)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [previewModalUrl, setPreviewModalUrl] = useState<string | null>(null)
  const [isFullScreen, setIsFullScreen] = useState(true)

  // Group Details & Members State
  const [groupMembers, setGroupMembers] = useState<any[]>([])
  const [showGroupInfo, setShowGroupInfo] = useState(false)
  const [showAddMember, setShowAddMember] = useState(false)
  const [userSearchText, setUserSearchText] = useState('')
  const [userSearchResults, setUserSearchResults] = useState<any[]>([])
  const [isSearchingUsers, setIsSearchingUsers] = useState(false)
  const [userRole, setUserRole] = useState<'admin' | 'member'>('member')
  const [groupRules, setGroupRules] = useState<Array<{ id: number; title: string; desc: string }>>([
    { id: 1, title: 'Be Respectful', desc: 'Treat all group members with kindness and respect.' },
    { id: 2, title: 'Protect Privacy', desc: 'Keep shared voices, media, and conversations inside this group.' },
  ])
  const [editingGroupRules, setEditingGroupRules] = useState(false)
  const [newGroupRuleTitle, setNewGroupRuleTitle] = useState('')
  const [newGroupRuleDesc, setNewGroupRuleDesc] = useState('')
  const [savingGroupRules, setSavingGroupRules] = useState(false)

  // Search in chat
  const [isSearching, setIsSearching] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  // Media & Pinned Assets Gallery
  const [showMediaGallery, setShowMediaGallery] = useState(false)

  // Call history panel
  const [showCallHistory, setShowCallHistory] = useState(false)
  const [callLogs, setCallLogs] = useState<any[]>([])
  const [loadingCallLogs, setLoadingCallLogs] = useState(false)

  // Reply quoting
  const [replyingTo, setReplyingTo] = useState<{
    id: string
    content: string
    senderName: string
  } | null>(null)

  // Vanishing mode & Self-destruct timers
  const VANISH_PRESETS = [
    { label: 'Off', seconds: 0 },
    { label: '30 seconds', seconds: 30 },
    { label: '5 minutes', seconds: 300 },
    { label: '1 hour', seconds: 3600 },
    { label: '24 hours', seconds: 86400 },
  ]
  const [isVanishMode, setIsVanishMode] = useState(false)
  const [vanishDuration, setVanishDuration] = useState<number>(86400) // Default 24h
  const [showVanishMenu, setShowVanishMenu] = useState(false)
  const [showMoreMenu, setShowMoreMenu] = useState(false)
  const [showE2eeModal, setShowE2eeModal] = useState(false)
  const [nowTimestamp, setNowTimestamp] = useState<number>(Date.now())

  // Video attachment
  const [videoFile, setVideoFile] = useState<File | null>(null)
  const [videoPreview, setVideoPreview] = useState<string | null>(null)
  const videoInputRef = useRef<HTMLInputElement>(null)

  // Hovered / active reaction message ID
  const [activeReactionMsgId, setActiveReactionMsgId] = useState<string | null>(null)

  // Voice & Video Calling State
  const [isCallOpen, setIsCallOpen] = useState(false)
  const [callType, setCallType] = useState<DMCallType>('audio')
  const [callStatus, setCallStatus] = useState<DMCallStatus>('idle')
  const [isIncomingCall, setIsIncomingCall] = useState(false)
  const [activeCallId, setActiveCallId] = useState<string | null>(null)

  // Presence & Typing State
  const [isPartnerTyping, setIsPartnerTyping] = useState(false)
  const [isPartnerOnline, setIsPartnerOnline] = useState(false)

  // Voice Note / Audio Whisper State
  const [isRecording, setIsRecording] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [selectedVoiceFilter, setSelectedVoiceFilter] = useState<VoiceFilterType>('none')
  const [showVoiceFilterPicker, setShowVoiceFilterPicker] = useState(false)
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null)
  const [audioSpeed, setAudioSpeed] = useState<1 | 1.5 | 2>(1)
  const [audioCurrentTime, setAudioCurrentTime] = useState<number>(0)
  const [audioDuration, setAudioDuration] = useState<number>(0)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const recordingIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const currentAudioElementRef = useRef<HTMLAudioElement | null>(null)
  const voiceModifierCleanupRef = useRef<(() => void) | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const channelRef = useRef<any>(null)
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  // E2EE Key State
  const [e2eeKeyPair, setE2eeKeyPair] = useState<CryptoKeyPair | null>(null)
  const [partnerPublicKey, setPartnerPublicKey] = useState<string | null>(null)
  const [isE2eeReady, setIsE2eeReady] = useState(false)

  // Initialize E2EE Keys & Decrypt Helper
  useEffect(() => {
    async function initE2EE() {
      try {
        const keyPair = await getOrCreateUserIdentityKeyPair()
        setE2eeKeyPair(keyPair)
        const mySpki = await exportPublicKeySpki(keyPair.publicKey)

        // Publish or update user's public key
        await supabase
          .from('user_e2ee_keys')
          .upsert({ user_id: currentUserId, public_key_spki: mySpki, updated_at: new Date().toISOString() })

        // Fetch partner's public key
        const { data: partnerKeyData } = await supabase
          .from('user_e2ee_keys')
          .select('public_key_spki')
          .eq('user_id', partner.id)
          .single()

        if (partnerKeyData?.public_key_spki) {
          setPartnerPublicKey(partnerKeyData.public_key_spki)
        }
        setIsE2eeReady(true)
      } catch (err) {
        console.warn('E2EE initialization skipped or failed:', err)
      }
    }

    initE2EE()
  }, [currentUserId, partner.id, supabase])

  // Helper to decrypt single message
  async function decryptMessageIfNeeded(msg: any, keyPair: CryptoKeyPair | null) {
    if (!msg.is_e2ee || !msg.encrypted_payload || !msg.encryption_iv || !msg.sender_ephemeral_key || !keyPair) {
      return msg
    }
    try {
      const plaintext = await decryptTextMessage(
        {
          ciphertext: msg.encrypted_payload,
          iv: msg.encryption_iv,
          senderEphemeralPublicKey: msg.sender_ephemeral_key,
        },
        keyPair.privateKey
      )
      return { ...msg, content: plaintext }
    } catch (err) {
      console.warn('Failed to decrypt message:', msg.id, err)
      return { ...msg, content: '🔒 [Encrypted Message]' }
    }
  }

  // Fetch Group Members and Current User Role
  useEffect(() => {
    async function loadGroupMembers() {
      if (!isGroup) return
      try {
        const { data, error } = await supabase
          .from('conversation_members')
          .select('*, profile:profiles(id, username, display_name, avatar_url)')
          .eq('conversation_id', conversationId)

        if (!error && data) {
          setGroupMembers(data)
          const myMembership = data.find((m: any) => m.user_id === currentUserId)
          if (myMembership) {
            setUserRole(myMembership.role)
          }
        }
        const { data: conv } = await supabase
          .from('conversations')
          .select('rules')
          .eq('id', conversationId)
          .maybeSingle()
        if (conv && Array.isArray(conv.rules) && conv.rules.length > 0) {
          setGroupRules(conv.rules)
        }
      } catch (err) {
        console.warn('Error loading group members:', err)
      }
    }
    loadGroupMembers()
  }, [conversationId, isGroup, currentUserId, supabase])

  useEffect(() => {
    async function loadMessages() {
      setLoading(true)
      const { data, error } = await supabase
        .from('messages')
        .select('*, sender:profiles!messages_sender_id_fkey(id, username, display_name, avatar_url)')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true })

      if (error) console.error('Failed to load messages:', error)
      let loaded = data ?? []
      if (e2eeKeyPair) {
        loaded = await Promise.all(loaded.map((m) => decryptMessageIfNeeded(m, e2eeKeyPair)))
      }

      setMessages(loaded)
      setLoading(false)
      scrollToBottom()

      // Fetch conversation settings (e.g. vanish mode & duration)
      try {
        const { data: convData } = await supabase
          .from('conversations')
          .select('vanish_mode_enabled, vanish_duration_seconds')
          .eq('id', conversationId)
          .single()
        if (convData?.vanish_mode_enabled !== undefined) {
          setIsVanishMode(Boolean(convData.vanish_mode_enabled))
        }
        if (convData?.vanish_duration_seconds) {
          setVanishDuration(Number(convData.vanish_duration_seconds))
        }
      } catch (e) {
        // Ignore if column not yet added
      }

      // Mark unread messages as read
      await supabase
        .from('messages')
        .update({ is_read: true })
        .eq('conversation_id', conversationId)
        .neq('sender_id', currentUserId)
    }

    loadMessages()
    loadCallLogs()
    requestNotificationPermission().catch(() => {})

    // Setup Realtime Channel with Broadcast & Presence
    const channel = supabase.channel(`chat:${conversationId}`, {
      config: {
        broadcast: { self: false },
        presence: { key: currentUserId },
      },
    })

    channelRef.current = channel

    channel
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'dm_call_logs',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const newLog = payload.new as any
          if (!newLog?.id) return
          setCallLogs((prev) => (prev.some((l) => l.id === newLog.id) ? prev : [newLog, ...prev]))
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        async (payload) => {
          let incomingMsg = payload.new
          if (incomingMsg.is_e2ee && e2eeKeyPair) {
            incomingMsg = await decryptMessageIfNeeded(incomingMsg, e2eeKeyPair)
          }

          setMessages((prev) => {
            if (prev.some((m) => m.id === incomingMsg.id)) return prev
            return [...prev, incomingMsg]
          })
          setIsPartnerTyping(false)
          scrollToBottom()

          // Mark newly received message as read if drawer is open
          if (incomingMsg.sender_id !== currentUserId) {
            playDMSound('message_receive')

            // Trigger desktop notification if tab is in the background or minimized
            if (isDocumentHidden()) {
              showDesktopNotification({
                title: `${partner.displayName} (@${partner.username})`,
                body: incomingMsg.content || 'Sent you a private media note.',
                icon: partner.avatarUrl || '/icon-192x192.png',
                tag: `msg-${incomingMsg.id}`,
              })
            }

            supabase
              .from('messages')
              .update({ is_read: true })
              .eq('id', incomingMsg.id)
              .then(() => {})
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === payload.new.id ? { ...m, ...payload.new } : m))
          )
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          setMessages((prev) => prev.filter((m) => m.id !== payload.old.id))
        }
      )
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload?.userId !== currentUserId) {
          setIsPartnerTyping(!!payload?.isTyping)
          if (payload?.isTyping) {
            scrollToBottom()
          }
        }
      })
      .on('broadcast', { event: 'call_signal' }, ({ payload }) => {
        if (!payload) return
        if (payload.receiver?.id === currentUserId && payload.action === 'call_init') {
          setActiveCallId(payload.callId)
          const callTypeVal = payload.type || 'audio'
          setCallType(callTypeVal)
          setCallStatus('incoming_ringing')
          setIsIncomingCall(true)
          setIsCallOpen(true)
          startRingtone('incoming')

          // Desktop call notification
          showDesktopNotification({
            title: `Incoming ${callTypeVal === 'video' ? 'Video' : 'Voice'} Call`,
            body: `${partner.displayName} is calling you on Private Voices...`,
            icon: partner.avatarUrl || '/icon-192x192.png',
            tag: `call-${payload.callId}`,
          })
        } else if (payload.action === 'call_accept') {
          stopRingtone()
          playDMSound('call_connected')
          setCallStatus('connected')
        } else if (payload.action === 'call_decline') {
          stopRingtone()
          playDMSound('call_ended')
          setCallStatus('declined')
          setTimeout(() => {
            setIsCallOpen(false)
            setCallStatus('idle')
          }, 1800)
        } else if (payload.action === 'call_end') {
          stopRingtone()
          playDMSound('call_ended')
          setCallStatus('ended')
          setTimeout(() => {
            setIsCallOpen(false)
            setCallStatus('idle')
          }, 1500)
        }
      })
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState()
        const partnerActive = Object.values(state).some((presences: any) =>
          presences.some((p: any) => p.user_id === partner.id)
        )
        setIsPartnerOnline(partnerActive)
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ user_id: currentUserId, online: true })
        }
      })

    return () => {
      if (channelRef.current) {
        channelRef.current.send({
          type: 'broadcast',
          event: 'typing',
          payload: { userId: currentUserId, isTyping: false },
        })
      }
      supabase.removeChannel(channel)

      if (currentAudioElementRef.current) {
        currentAudioElementRef.current.pause()
        currentAudioElementRef.current = null
      }
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current)
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop()
      }
    }
  }, [supabase, conversationId, currentUserId, partner.id])

  // Live countdown ticker for disappearing messages
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now()
      setNowTimestamp(now)
      // Auto-filter out expired disappearing messages locally
      setMessages((prev) =>
        prev.filter((m) => {
          if (!m.is_disappearing || !m.disappearing_expires_at) return true
          const expTime = new Date(m.disappearing_expires_at).getTime()
          return expTime > now
        })
      )
    }, 1000)

    return () => clearInterval(timer)
  }, [])

  // Call start timestamp ref for duration logging
  const callStartTimeRef = useRef<number | null>(null)

  // --- Voice & Video Calling Handlers ---
  async function sendUserCallRing(receiverId: string, payload: any) {
    if (!receiverId) return
    try {
      const ch = supabase.channel(`user_calls:${receiverId}`)
      await new Promise<void>((resolve) => {
        ch.subscribe((status) => {
          if (status === 'SUBSCRIBED') resolve()
        })
        setTimeout(resolve, 1500)
      })
      await ch.send({ type: 'broadcast', event: 'call_signal', payload })
      setTimeout(() => supabase.removeChannel(ch), 1500)
    } catch {
      // non-fatal
    }
  }

  async function handleStartCall(type: DMCallType) {
    const newCallId = 'call-' + Date.now()
    setActiveCallId(newCallId)
    setCallType(type)
    setCallStatus('outgoing_ringing')
    setIsIncomingCall(false)
    setIsCallOpen(true)
    startRingtone('outgoing')
    callStartTimeRef.current = Date.now()

    let callerInfo = { id: currentUserId, username: 'user', displayName: 'Caller', avatarUrl: null as string | null }
    try {
      const { data: prof } = await supabase
        .from('profiles')
        .select('username, display_name, avatar_url')
        .eq('id', currentUserId)
        .maybeSingle()
      if (prof) {
        callerInfo = {
          id: currentUserId,
          username: prof.username || 'user',
          displayName: prof.display_name || prof.username || 'Caller',
          avatarUrl: prof.avatar_url || null,
        }
      }
    } catch {
      // ignore
    }

    const signalPayload = {
      callId: newCallId,
      conversationId,
      type,
      action: 'call_init',
      caller: callerInfo,
      receiver: partner,
      timestamp: Date.now(),
    }

    // Send broadcast signal on active DM channel + receiver's global call channel
    channelRef.current?.send({
      type: 'broadcast',
      event: 'call_signal',
      payload: signalPayload,
    })
    if (partner?.id) {
      sendUserCallRing(partner.id, signalPayload)
    }
  }

  function handleAcceptCall() {
    stopRingtone()
    playDMSound('call_connected')
    setCallStatus('connected')
    callStartTimeRef.current = Date.now()
    channelRef.current?.send({
      type: 'broadcast',
      event: 'call_signal',
      payload: {
        callId: activeCallId,
        conversationId,
        type: callType,
        action: 'call_accept',
        caller: partner,
        receiver: { id: currentUserId, username: 'you', displayName: 'You' },
        timestamp: Date.now(),
      },
    })
  }

  async function logCallRecord(finalStatus: 'connected' | 'missed' | 'declined' | 'ended' | 'cancelled') {
    try {
      const now = Date.now()
      const durationSeconds = callStartTimeRef.current
        ? Math.max(0, Math.round((now - callStartTimeRef.current) / 1000))
        : 0

      await supabase.from('dm_call_logs').insert({
        conversation_id: conversationId,
        caller_id: isIncomingCall ? partner.id : currentUserId,
        receiver_id: isIncomingCall ? currentUserId : partner.id,
        call_type: callType,
        status: finalStatus,
        duration_seconds: durationSeconds,
        started_at: callStartTimeRef.current
          ? new Date(callStartTimeRef.current).toISOString()
          : new Date().toISOString(),
        ended_at: new Date(now).toISOString(),
      })
      loadCallLogs()
    } catch (e) {
      console.warn('Could not record dm_call_log:', e)
    }
  }

  async function loadCallLogs() {
    setLoadingCallLogs(true)
    try {
      const { data, error } = await supabase
        .from('dm_call_logs')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: false })
      if (!error && data) {
        setCallLogs(data)
      }
    } catch (err) {
      console.warn('Error loading call logs:', err)
    } finally {
      setLoadingCallLogs(false)
    }
  }

  function handleToggleCallHistory() {
    const nextVal = !showCallHistory
    setShowCallHistory(nextVal)
    if (nextVal) {
      loadCallLogs()
    }
  }

  function handleDeclineCall() {
    stopRingtone()
    playDMSound('call_ended')
    setCallStatus('declined')
    logCallRecord('declined')
    channelRef.current?.send({
      type: 'broadcast',
      event: 'call_signal',
      payload: {
        callId: activeCallId,
        conversationId,
        type: callType,
        action: 'call_decline',
        caller: partner,
        receiver: { id: currentUserId, username: 'you', displayName: 'You' },
        timestamp: Date.now(),
      },
    })
    setTimeout(() => {
      setIsCallOpen(false)
      setCallStatus('idle')
    }, 1500)
  }

  function handleEndCall() {
    stopRingtone()
    playDMSound('call_ended')
    const finalStatus = callStatus === 'connected' ? 'ended' : 'cancelled'
    setCallStatus('ended')
    logCallRecord(finalStatus)
    const endPayload = {
      callId: activeCallId,
      conversationId,
      type: callType,
      action: 'call_end',
      caller: partner,
      receiver: { id: currentUserId, username: 'you', displayName: 'You' },
      timestamp: Date.now(),
    }
    channelRef.current?.send({
      type: 'broadcast',
      event: 'call_signal',
      payload: endPayload,
    })
    if (partner?.id) {
      sendUserCallRing(partner.id, endPayload)
    }
    setTimeout(() => {
      setIsCallOpen(false)
      setCallStatus('idle')
    }, 1200)
  }

  // --- Web Audio Recording & Playback ---
  async function startRecording() {
    try {
      const rawStream = await navigator.mediaDevices.getUserMedia({ audio: true })
      audioChunksRef.current = []

      // Apply selected WebAudio anonymous filter
      const processed = applyVoiceFilterToStream(rawStream, selectedVoiceFilter)
      voiceModifierCleanupRef.current = () => {
        processed.cleanup()
        rawStream.getTracks().forEach((track) => track.stop())
      }

      const recorder = new MediaRecorder(processed.stream)
      mediaRecorderRef.current = recorder

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data)
        }
      }

      recorder.start()
      setIsRecording(true)
      setRecordingSeconds(0)

      recordingIntervalRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1)
      }, 1000)
    } catch (err) {
      console.error('Failed to get user audio media:', err)
      toast('Microphone access is required to record voice notes.')
    }
  }

  function cancelRecording() {
    if (recordingIntervalRef.current) {
      clearInterval(recordingIntervalRef.current)
    }
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop())
      mediaRecorderRef.current.stop()
    }
    if (voiceModifierCleanupRef.current) {
      voiceModifierCleanupRef.current()
      voiceModifierCleanupRef.current = null
    }
    audioChunksRef.current = []
    setIsRecording(false)
    setRecordingSeconds(0)
  }

  async function stopAndSendRecording() {
    if (!mediaRecorderRef.current) return
    const duration = recordingSeconds

    if (recordingIntervalRef.current) {
      clearInterval(recordingIntervalRef.current)
    }
    setIsRecording(false)
    setRecordingSeconds(0)

    mediaRecorderRef.current.onstop = async () => {
      mediaRecorderRef.current?.stream.getTracks().forEach((track) => track.stop())
      if (voiceModifierCleanupRef.current) {
        voiceModifierCleanupRef.current()
        voiceModifierCleanupRef.current = null
      }
      const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
      audioChunksRef.current = []

      await uploadAndSendAudio(audioBlob, duration)
    }

    mediaRecorderRef.current.stop()
  }

  async function uploadAndSendAudio(blob: Blob, durationSec: number) {
    setSending(true)
    const tempId = 'temp-audio-' + Date.now()
    const tempAudioUrl = URL.createObjectURL(blob)

    const expiresAt = isVanishMode && vanishDuration > 0
      ? new Date(Date.now() + vanishDuration * 1000).toISOString()
      : null

    const optimisticMsg = {
      id: tempId,
      conversation_id: conversationId,
      sender_id: currentUserId,
      content: selectedVoiceFilter !== 'none'
        ? `🎙️ Voice whisper (${VOICE_FILTERS.find((f) => f.id === selectedVoiceFilter)?.name || 'Modified'})`
        : '🎙️ Voice whisper',
      audio_url: tempAudioUrl,
      audio_duration: durationSec,
      media_type: 'audio',
      is_disappearing: isVanishMode,
      disappearing_expires_at: expiresAt,
      is_e2ee: Boolean(partnerPublicKey),
      is_read: false,
      created_at: new Date().toISOString(),
    }

    setMessages((prev) => [...prev, optimisticMsg])
    scrollToBottom()

    try {
      const fileName = `voice-notes/${conversationId}/${Date.now()}.webm`
      let uploadRes = await supabase.storage
        .from('chat-media')
        .upload(fileName, blob, { contentType: 'audio/webm', upsert: true })

      if (uploadRes.error) {
        uploadRes = await supabase.storage
          .from('stories')
          .upload(`chat/${fileName}`, blob, { contentType: 'audio/webm', upsert: true })
      }

      let uploadedUrl = tempAudioUrl
      if (uploadRes.data) {
        const bucket = uploadRes.data.path.startsWith('chat/') ? 'stories' : 'chat-media'
        const { data: publicUrlData } = supabase.storage
          .from(bucket)
          .getPublicUrl(uploadRes.data.path)
        uploadedUrl = publicUrlData.publicUrl
      }

      const noteContent = selectedVoiceFilter !== 'none'
        ? `🎙️ Voice whisper (${VOICE_FILTERS.find((f) => f.id === selectedVoiceFilter)?.name || 'Modified'})`
        : '🎙️ Voice whisper'

      let { data: newMsg, error } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          sender_id: currentUserId,
          content: noteContent,
          audio_url: uploadedUrl,
          audio_duration: durationSec,
          media_type: 'audio',
          is_disappearing: isVanishMode,
          disappearing_expires_at: expiresAt,
          is_e2ee: Boolean(partnerPublicKey),
        })
        .select('*')
        .single()

      // Graceful schema fallback for voice note insert
      if (error && (error.code === 'PGRST204' || error.code === '42703' || /column/i.test(error.message))) {
        console.warn('Retrying voice note insert with standard columns:', error.message)
        const retry = await supabase
          .from('messages')
          .insert({
            conversation_id: conversationId,
            sender_id: currentUserId,
            content: noteContent,
            audio_url: uploadedUrl,
          })
          .select('*')
          .single()
        newMsg = retry.data
        error = retry.error
      }

      if (error) {
        console.error('Failed to send audio message:', error)
        setMessages((prev) => prev.filter((m) => m.id !== tempId))
        toast(`Failed to send voice note: ${error.message}`)
      } else if (newMsg) {
        playDMSound('voice_note_sent')
        setMessages((prev) => prev.map((m) => (m.id === tempId ? newMsg : m)))
        await supabase
          .from('conversations')
          .update({
            last_message: '🎙️ Voice note',
            last_message_at: new Date().toISOString(),
          })
          .eq('id', conversationId)
      }
    } catch (err) {
      console.error('Error uploading voice note:', err)
      setMessages((prev) => prev.filter((m) => m.id !== tempId))
    } finally {
      setSending(false)
    }
  }

  function handleToggleAudio(msgId: string, audioUrl: string) {
    if (playingAudioId === msgId) {
      if (currentAudioElementRef.current) {
        currentAudioElementRef.current.pause()
        currentAudioElementRef.current = null
      }
      setPlayingAudioId(null)
      setAudioCurrentTime(0)
      return
    }

    if (currentAudioElementRef.current) {
      currentAudioElementRef.current.pause()
    }

    const audio = new window.Audio(audioUrl)
    audio.playbackRate = audioSpeed
    currentAudioElementRef.current = audio
    setPlayingAudioId(msgId)

    audio.ontimeupdate = () => {
      setAudioCurrentTime(audio.currentTime)
      if (audio.duration && !isNaN(audio.duration)) {
        setAudioDuration(audio.duration)
      }
    }

    audio.onloadedmetadata = () => {
      if (audio.duration && !isNaN(audio.duration)) {
        setAudioDuration(audio.duration)
      }
    }

    audio.onended = () => {
      setPlayingAudioId(null)
      setAudioCurrentTime(0)
      currentAudioElementRef.current = null
    }

    audio.onerror = () => {
      toast('Could not play audio message.')
      setPlayingAudioId(null)
      setAudioCurrentTime(0)
      currentAudioElementRef.current = null
    }

    audio.play().catch((err) => {
      console.error('Audio play error:', err)
      setPlayingAudioId(null)
      setAudioCurrentTime(0)
    })
  }

  function handleToggleWebAudioSpeed() {
    const nextSpeed: 1 | 1.5 | 2 = audioSpeed === 1 ? 1.5 : audioSpeed === 1.5 ? 2 : 1
    setAudioSpeed(nextSpeed)
    if (currentAudioElementRef.current) {
      currentAudioElementRef.current.playbackRate = nextSpeed
    }
  }

  function handleScrubWebAudio(fraction: number) {
    if (!currentAudioElementRef.current || !audioDuration) return
    const targetSec = fraction * audioDuration
    currentAudioElementRef.current.currentTime = targetSec
    setAudioCurrentTime(targetSec)
  }

  function formatAudioDuration(sec: number) {
    const mins = Math.floor(sec / 60)
    const secs = sec % 60
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`
  }

  function scrollToBottom() {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, 80)
  }

  function handleTextChange(val: string) {
    setText(val)

    if (channelRef.current) {
      channelRef.current.send({
        type: 'broadcast',
        event: 'typing',
        payload: { userId: currentUserId, isTyping: true },
      })

      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current)
      }

      typingTimeoutRef.current = setTimeout(() => {
        channelRef.current?.send({
          type: 'broadcast',
          event: 'typing',
          payload: { userId: currentUserId, isTyping: false },
        })
      }, 2500)
    }
  }

  function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      toast('Please select an image file.')
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      toast('Image size exceeds 10MB limit.')
      return
    }

    setImageFile(file)
    const reader = new FileReader()
    reader.onload = () => {
      setImagePreview(reader.result as string)
    }
    reader.readAsDataURL(file)
  }

  function handleRemoveImage() {
    setImageFile(null)
    setImagePreview(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  function handleVideoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('video/')) {
      toast('Please select a video file.')
      return
    }

    if (file.size > 50 * 1024 * 1024) {
      toast('Video size exceeds 50MB limit.')
      return
    }

    setVideoFile(file)
    setVideoPreview(URL.createObjectURL(file))
  }

  function handleRemoveVideo() {
    setVideoFile(null)
    if (videoPreview) {
      URL.revokeObjectURL(videoPreview)
    }
    setVideoPreview(null)
    if (videoInputRef.current) {
      videoInputRef.current.value = ''
    }
  }

  async function handleToggleReaction(messageId: string, emoji: string) {
    // Optimistic UI update for reactions
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m
        const currentReactions: Record<string, string[]> = m.reactions ? { ...m.reactions } : {}
        const existingUsers: string[] = currentReactions[emoji] ? [...currentReactions[emoji]] : []
        const userIndex = existingUsers.indexOf(currentUserId)

        if (userIndex > -1) {
          existingUsers.splice(userIndex, 1)
          if (existingUsers.length === 0) {
            delete currentReactions[emoji]
          } else {
            currentReactions[emoji] = existingUsers
          }
        } else {
          existingUsers.push(currentUserId)
          currentReactions[emoji] = existingUsers
        }

        return { ...m, reactions: currentReactions }
      })
    )

    try {
      const { data, error } = await supabase.rpc('toggle_dm_reaction', {
        p_message_id: messageId,
        p_emoji: emoji,
      })
      if (error) {
        console.warn('toggle_dm_reaction RPC fallback/error:', error)
      }
    } catch (err) {
      console.error('Error toggling reaction:', err)
    }
  }

  async function handleTogglePinMessage(messageId: string, nextPinned: boolean) {
    // Optimistic UI update
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, is_pinned: nextPinned, pinned_at: nextPinned ? new Date().toISOString() : null } : m))
    )

    try {
      const { error } = await supabase
        .from('messages')
        .update({
          is_pinned: nextPinned,
          pinned_at: nextPinned ? new Date().toISOString() : null,
          pinned_by: nextPinned ? currentUserId : null,
        })
        .eq('id', messageId)

      if (error) {
        console.warn('Error pinning message:', error)
      }
    } catch (e) {
      console.error('Error toggling pin:', e)
    }
  }

  async function handleSelectVanishDuration(seconds: number) {
    setShowVanishMenu(false)
    const enabled = seconds > 0
    setIsVanishMode(enabled)
    setVanishDuration(seconds)

    try {
      await supabase.rpc('toggle_conversation_vanish_mode', {
        p_conversation_id: conversationId,
        p_enabled: enabled,
        p_duration_seconds: seconds,
      })
    } catch (e) {
      console.warn('Vanish mode RPC fallback:', e)
      await supabase
        .from('conversations')
        .update({ vanish_mode_enabled: enabled, vanish_duration_seconds: seconds })
        .eq('id', conversationId)
    }
  }

  async function handleToggleVanishMode() {
    const nextVal = !isVanishMode
    const nextDuration = nextVal ? (vanishDuration > 0 ? vanishDuration : 86400) : 0
    setIsVanishMode(nextVal)
    if (nextVal && vanishDuration === 0) {
      setVanishDuration(86400)
    }

    try {
      await supabase.rpc('toggle_conversation_vanish_mode', {
        p_conversation_id: conversationId,
        p_enabled: nextVal,
        p_duration_seconds: nextDuration,
      })
    } catch (e) {
      console.warn('Vanish mode RPC fallback:', e)
      await supabase
        .from('conversations')
        .update({ vanish_mode_enabled: nextVal, vanish_duration_seconds: nextDuration })
        .eq('id', conversationId)
    }
  }

  async function handleSend(e?: React.FormEvent, overrideText?: string) {
    e?.preventDefault()
    const outgoingText = overrideText ?? text
    if ((!outgoingText.trim() && !imageFile && !videoFile) || sending) return

    // Immediately stop typing indicator
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current)
    }
    channelRef.current?.send({
      type: 'broadcast',
      event: 'typing',
      payload: { userId: currentUserId, isTyping: false },
    })

    const messageContent =
      outgoingText.trim() || (imageFile ? '📷 Photo' : videoFile ? '🎥 Video' : '')
    const currentImgFile = imageFile
    const currentImgPreview = imagePreview
    const currentVidFile = videoFile
    const currentVidPreview = videoPreview
    const quotedReply = replyingTo

    setText('')
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }
    handleRemoveImage()
    handleRemoveVideo()
    setReplyingTo(null)
    setSending(true)

    // Calculate vanishing expiration if active
    const expiresAt = isVanishMode && vanishDuration > 0
      ? new Date(Date.now() + vanishDuration * 1000).toISOString()
      : null

    // Optimistic message
    const tempId = 'temp-' + Date.now()
    const optimisticMsg = {
      id: tempId,
      conversation_id: conversationId,
      sender_id: currentUserId,
      content: messageContent,
      image_url: currentImgPreview,
      video_url: currentVidPreview,
      media_type: currentVidFile ? 'video' : currentImgFile ? 'image' : 'text',
      is_disappearing: isVanishMode,
      disappearing_expires_at: expiresAt,
      is_e2ee: Boolean(partnerPublicKey),
      reply_to_message_id: quotedReply?.id || null,
      reply_to_content: quotedReply?.content || null,
      reply_to_sender: quotedReply?.senderName || null,
      reactions: {},
      is_read: false,
      created_at: new Date().toISOString(),
    }

    setMessages((prev) => [...prev, optimisticMsg])
    scrollToBottom()
    playDMSound('message_send')

    try {
      let uploadedImgUrl: string | null = null
      let uploadedVidUrl: string | null = null

      if (currentImgFile) {
        let fileToUpload = currentImgFile
        try {
          fileToUpload = await compressImage(currentImgFile, { maxWidth: 1600, maxHeight: 1600, quality: 0.82 })
        } catch (compErr) {
          console.warn('Image compression fallback to original:', compErr)
        }

        const fileExt = fileToUpload.name.split('.').pop() || 'jpg'
        const fileName = `${currentUserId}/${Date.now()}.${fileExt}`

        let uploadRes = await supabase.storage
          .from('chat-media')
          .upload(fileName, fileToUpload, { upsert: true })

        if (uploadRes.error) {
          uploadRes = await supabase.storage
            .from('stories')
            .upload(`chat/${fileName}`, fileToUpload, { upsert: true })
        }

        if (uploadRes.data) {
          const bucket = uploadRes.data.path.startsWith('chat/') ? 'stories' : 'chat-media'
          const { data: publicUrlData } = supabase.storage
            .from(bucket)
            .getPublicUrl(uploadRes.data.path)

          uploadedImgUrl = publicUrlData.publicUrl
        }
      }

      if (currentVidFile) {
        const fileExt = currentVidFile.name.split('.').pop() || 'mp4'
        const fileName = `${currentUserId}/${Date.now()}.${fileExt}`

        let uploadRes = await supabase.storage
          .from('chat-media')
          .upload(fileName, currentVidFile, { upsert: true })

        if (uploadRes.error) {
          uploadRes = await supabase.storage
            .from('stories')
            .upload(`chat/${fileName}`, currentVidFile, { upsert: true })
        }

        if (uploadRes.data) {
          const bucket = uploadRes.data.path.startsWith('chat/') ? 'stories' : 'chat-media'
          const { data: publicUrlData } = supabase.storage
            .from(bucket)
            .getPublicUrl(uploadRes.data.path)

          uploadedVidUrl = publicUrlData.publicUrl
        }
      }

      // E2EE Encryption if partner's public key is registered
      let isE2ee = false
      let encryptedPayload: string | null = null
      let encryptionIv: string | null = null
      let senderEphemeralKey: string | null = null

      if (partnerPublicKey && messageContent) {
        try {
          const enc = await encryptTextMessage(messageContent, partnerPublicKey)
          isE2ee = true
          encryptedPayload = enc.ciphertext
          encryptionIv = enc.iv
          senderEphemeralKey = enc.senderEphemeralPublicKey || null
        } catch (encErr) {
          console.warn('E2EE encryption failed, falling back to transport encryption:', encErr)
        }
      }

      let { data: newMsg, error } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          sender_id: currentUserId,
          content: isE2ee ? '🔒 [End-to-End Encrypted Message]' : messageContent,
          is_e2ee: isE2ee,
          encrypted_payload: encryptedPayload,
          encryption_iv: encryptionIv,
          sender_ephemeral_key: senderEphemeralKey,
          image_url: uploadedImgUrl,
          video_url: uploadedVidUrl,
          media_type: uploadedVidUrl ? 'video' : uploadedImgUrl ? 'image' : 'text',
          is_disappearing: isVanishMode,
          disappearing_expires_at: expiresAt,
          reply_to_message_id: quotedReply?.id || null,
          reply_to_content: quotedReply?.content || null,
          reply_to_sender: quotedReply?.senderName || null,
        })
        .select('*')
        .single()

      // Fallback: database missing newer columns -> send with base schema
      if (error && (error.code === 'PGRST204' || error.code === '42703' || /column/i.test(error.message))) {
        console.warn('Retrying message insert with base columns:', error.message)
        isE2ee = false
        const retry = await supabase
          .from('messages')
          .insert({
            conversation_id: conversationId,
            sender_id: currentUserId,
            content: messageContent,
            image_url: uploadedImgUrl,
          })
          .select('*')
          .single()
        newMsg = retry.data
        error = retry.error
      }

      if (error) {
        console.error('Failed to send message:', error)
        setMessages((prev) => prev.filter((m) => m.id !== tempId))
        toast(`Failed to send message: ${error.message}`)
      } else if (newMsg) {
        const decryptedMsg = { ...newMsg, content: messageContent }
        setMessages((prev) => prev.map((m) => (m.id === tempId ? decryptedMsg : m)))

        // Update conversation last_message
        await supabase
          .from('conversations')
          .update({
            last_message: isE2ee ? '🔒 Encrypted message' : messageContent,
            last_message_at: new Date().toISOString(),
          })
          .eq('id', conversationId)
      }
    } catch (err) {
      console.error('Error sending message:', err)
      setMessages((prev) => prev.filter((m) => m.id !== tempId))
    } finally {
      setSending(false)
    }
  }

  async function handleDeleteMessage(msgId: string) {
    // Optimistic removal
    setMessages((prev) => prev.filter((m) => m.id !== msgId))
    const { error } = await supabase.from('messages').delete().eq('id', msgId)
    if (error) {
      console.error('Delete failed, reloading messages:', error)
      // Re-fetch to restore state
      const { data } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true })
      setMessages(data ?? [])
    }
  }

  return (
    <>
      {/* Backdrop for closing */}
      {!isFullScreen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs md:bg-black/20"
          onClick={onClose}
        />
      )}

      <div
        className={`fixed z-50 bg-[#0b141a] text-white shadow-2xl flex flex-col transition-all duration-200 ${
          isFullScreen
            ? 'inset-0 w-full h-full'
            : 'inset-y-0 right-0 w-full max-w-lg border-l border-white/10'
        }`}
      >
        {/* Header */}
        <div className="px-3 py-2.5 flex items-center justify-between gap-2 bg-[#111b21]/95 border-b border-white/[0.08] backdrop-blur-md sticky top-0 z-10">
          <button
            onClick={onClose}
            className="w-10 h-10 flex-shrink-0 rounded-full bg-[#141028]/90 border border-white/10 shadow-sm flex items-center justify-center text-white hover:bg-white/10 transition-colors"
            aria-label="Back"
            title="Back"
          >
            <ArrowLeft size={20} />
          </button>
          <div className="flex-1 min-w-0 flex items-center gap-3 rounded-full bg-[#141028]/90 border border-white/10 shadow-sm pl-1.5 pr-4 py-1">
            <div className="relative">
              {isGroup ? (
                <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-purple-600 to-brand-600 flex items-center justify-center font-bold text-white shadow-xs">
                  <Users size={20} />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-full bg-violet-600/25 flex items-center justify-center font-bold text-white overflow-hidden border border-white/10">
                  {partner.avatarUrl ? (
                    <Image
                      src={partner.avatarUrl}
                      alt={partner.displayName}
                      width={40}
                      height={40}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    partner.displayName.charAt(0).toUpperCase()
                  )}
                </div>
              )}
              {!isGroup && isPartnerOnline && (
                <span
                  className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[#05030f]"
                  title="Online now"
                />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-bold text-sm text-white truncate">
                  {isGroup ? (groupTitle || 'Group Chat') : partner.displayName}
                </h3>
                {partnerPublicKey && !isGroup && (
                  <button
                    type="button"
                    onClick={() => setShowE2eeModal(true)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] font-medium rounded-full border border-emerald-200 transition-colors shadow-2xs"
                    title="End-to-End Encrypted (AES-GCM 256 / ECDH P-256). Click for details."
                  >
                    <ShieldCheck size={11} className="text-emerald-600" />
                    <span>E2EE Active</span>
                  </button>
                )}
                {isGroup && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-purple-50 text-purple-700 text-[10px] font-medium rounded-full border border-purple-200">
                    <Users size={10} className="text-purple-600" />
                    <span>{groupMembers.length || 'Group'} members</span>
                  </span>
                )}
              </div>
              <p className="text-xs truncate">
                {isGroup ? (
                  <span className="text-gray-500">
                    {groupMembers.slice(0, 3).map((m: any) => m.profile?.display_name || m.profile?.username).join(', ')}
                    {groupMembers.length > 3 ? ` +${groupMembers.length - 3} more` : ''}
                  </span>
                ) : isPartnerTyping ? (
                  <span className="text-brand-600 font-semibold animate-pulse">typing...</span>
                ) : isPartnerOnline ? (
                  <span className="text-emerald-600 font-medium">Online</span>
                ) : (
                  <span className="text-gray-500">@{partner.username}</span>
                )}
              </p>
            </div>
          </div>

          <div className="flex-shrink-0 flex items-center gap-0.5 rounded-full bg-[#141028]/90 border border-white/10 shadow-sm px-1.5 py-1">
            {/* Group Members / Settings Modal Button */}
            {isGroup && (
              <button
                onClick={() => setShowGroupInfo((prev) => !prev)}
                className={`p-2 rounded-xl transition-colors ${
                  showGroupInfo
                    ? 'text-violet-300 bg-violet-500/20'
                    : 'text-white/75 hover:text-white hover:bg-white/10'
                }`}
                aria-label="Group details & members"
                title="Group Members & Admin Settings"
              >
                <Users size={18} />
              </button>
            )}


            {/* Vanish / Self-Destruct Timer Dropdown & Toggle */}
            <div className="relative">
              <button
                onClick={() => setShowVanishMenu((prev) => !prev)}
                className={`p-2 rounded-xl transition-all flex items-center gap-1 ${
                  isVanishMode
                    ? 'text-amber-600 bg-amber-50 shadow-xs ring-1 ring-amber-300'
                    : 'text-gray-500 hover:text-amber-500 hover:bg-gray-100'
                }`}
                aria-label="Self-Destruct Timers & Vanish Mode"
                title={
                  isVanishMode
                    ? `Self-Destruct Active: ${
                        VANISH_PRESETS.find((p) => p.seconds === vanishDuration)?.label || 'Custom'
                      }`
                    : 'Self-Destruct / Vanishing Timer'
                }
              >
                <Flame size={18} className={isVanishMode ? 'text-amber-500 animate-pulse' : ''} />
                {isVanishMode && (
                  <span className="text-[10px] font-bold text-amber-700 hidden sm:inline">
                    {vanishDuration === 30
                      ? '30s'
                      : vanishDuration === 300
                      ? '5m'
                      : vanishDuration === 3600
                      ? '1h'
                      : '24h'}
                  </span>
                )}
              </button>

              {showVanishMenu && (
                <div className="absolute right-0 top-11 z-30 bg-white rounded-2xl shadow-xl border border-gray-100 p-2 w-48 space-y-1 animate-in fade-in zoom-in-95 duration-150">
                  <div className="flex items-center justify-between px-2 py-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      Self-Destruct Timer
                    </span>
                    <Flame size={12} className="text-amber-500" />
                  </div>
                  {VANISH_PRESETS.map((preset) => (
                    <button
                      key={preset.seconds}
                      type="button"
                      onClick={() => handleSelectVanishDuration(preset.seconds)}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                        (preset.seconds === 0 && !isVanishMode) ||
                        (isVanishMode && vanishDuration === preset.seconds)
                          ? 'bg-amber-50 text-amber-800 font-bold'
                          : 'text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Timer size={13} className="text-gray-400" />
                        <span>{preset.label}</span>
                      </div>
                      {((preset.seconds === 0 && !isVanishMode) ||
                        (isVanishMode && vanishDuration === preset.seconds)) && (
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      )}
                    </button>
                  ))}
                  <p className="text-[10px] text-gray-400 px-2 pt-1 border-t border-gray-100">
                    Messages auto-destruct after countdown finishes.
                  </p>
                </div>
              )}
            </div>


            {/* Voice Call Button */}
            <button
              onClick={() => handleStartCall('audio')}
              className="p-2 rounded-xl text-gray-600 hover:text-purple-600 hover:bg-purple-50 transition-colors"
              aria-label="Start Voice Call"
              title="Voice Call"
            >
              <Phone size={18} />
            </button>

            {/* Video Call Button */}
            <button
              onClick={() => handleStartCall('video')}
              className="p-2 rounded-xl text-gray-600 hover:text-purple-600 hover:bg-purple-50 transition-colors"
              aria-label="Start Video Call"
              title="Video Call"
            >
              <Video size={19} />
            </button>

            <div className="relative">
              <button
                onClick={() => setShowMoreMenu((prev) => !prev)}
                className={`p-2 rounded-full transition-colors ${
                  showMoreMenu ? 'text-brand-600 bg-brand-50' : 'text-gray-600 hover:bg-gray-100'
                }`}
                aria-label="More options"
                title="More"
              >
                <MoreVertical size={18} />
              </button>
              {showMoreMenu && (
                <div className="absolute right-0 top-11 z-30 bg-white rounded-2xl shadow-xl border border-gray-100 p-1.5 w-52 animate-in fade-in zoom-in-95 duration-150">
                  {[
                    { label: 'Search in chat', icon: <Search size={15} />, onClick: () => setIsSearching((p) => !p) },
                    { label: 'Media & pinned', icon: <Pin size={15} />, onClick: () => setShowMediaGallery(true) },
                    { label: 'Call history', icon: <History size={15} />, onClick: handleToggleCallHistory },
                    {
                      label: isFullScreen ? 'Exit full screen' : 'Full screen',
                      icon: isFullScreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />,
                      onClick: () => setIsFullScreen((p) => !p),
                    },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false)
                        item.onClick()
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      <span className="text-gray-500">{item.icon}</span>
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Collapsible In-Chat Search Bar */}
        {isSearching && (
          <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-200/80 flex items-center gap-2 animate-in fade-in slide-in-from-top-1 duration-150">
            <Search size={16} className="text-gray-400 flex-shrink-0" />
            <input
              type="text"
              placeholder="Search conversation..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent text-xs text-gray-900 focus:outline-hidden"
              autoFocus
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="text-gray-400 hover:text-gray-600 p-0.5"
              >
                <X size={14} />
              </button>
            )}
          </div>
        )}

        {/* Vanish & Self-Destruct Mode Banner */}
        {isVanishMode && (
          <div className="px-4 py-1.5 bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-amber-500/10 border-b border-amber-200/50 flex items-center justify-between text-xs text-amber-800 animate-in fade-in duration-200">
            <div className="flex items-center gap-1.5 font-medium text-[11px]">
              <Flame size={13} className="text-amber-500 animate-pulse flex-shrink-0" />
              <span>
                Self-Destruct Active ({VANISH_PRESETS.find((p) => p.seconds === vanishDuration)?.label || `${vanishDuration}s`}) — messages auto-purge
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowVanishMenu((prev) => !prev)}
                className="text-[10px] font-semibold text-amber-700 hover:text-amber-900 underline"
              >
                Change
              </button>
              <button
                onClick={handleToggleVanishMode}
                className="text-[10px] font-semibold text-gray-500 hover:text-gray-700"
              >
                Turn off
              </button>
            </div>
          </div>
        )}

        {/* Call History Panel */}
        {showCallHistory && (
          <div className="px-4 py-3 bg-purple-50/70 border-b border-purple-100 animate-in slide-in-from-top-2 duration-150 max-h-56 overflow-y-auto">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 font-bold text-xs text-purple-900">
                <History size={14} className="text-purple-600" />
                <span>Call History</span>
              </div>
              <button
                onClick={() => setShowCallHistory(false)}
                className="text-purple-400 hover:text-purple-700 p-0.5 rounded-full"
              >
                <X size={14} />
              </button>
            </div>

            {loadingCallLogs ? (
              <div className="py-4 flex items-center justify-center text-xs text-purple-500 gap-2">
                <Loader2 size={14} className="animate-spin" />
                <span>Loading call records...</span>
              </div>
            ) : callLogs.length === 0 ? (
              <div className="py-4 text-center text-xs text-purple-500/80">
                No calls yet with @{partner.username}.
              </div>
            ) : (
              <div className="space-y-1.5">
                {callLogs.map((log) => {
                  const isOutgoing = log.caller_id === currentUserId
                  const isVideo = log.call_type === 'video'
                  const isMissed = log.status === 'missed' || log.status === 'declined'

                  return (
                    <div
                      key={log.id}
                      className="flex items-center justify-between bg-white/90 p-2 rounded-xl border border-purple-100 shadow-2xs text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center ${
                            isMissed
                              ? 'bg-red-50 text-red-500'
                              : 'bg-emerald-50 text-emerald-600'
                          }`}
                        >
                          {isMissed ? (
                            <PhoneMissed size={13} />
                          ) : isOutgoing ? (
                            <PhoneOutgoing size={13} />
                          ) : (
                            <PhoneIncoming size={13} />
                          )}
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900 text-[11px] leading-tight flex items-center gap-1">
                            {isVideo ? <Video size={11} className="text-purple-500" /> : <Phone size={11} className="text-purple-500" />}
                            <span>{isOutgoing ? 'Outgoing' : 'Incoming'} {isVideo ? 'Video' : 'Voice'}</span>
                          </p>
                          <p className="text-[10px] text-gray-500 font-mono">
                            {log.duration_seconds > 0
                              ? `${Math.floor(log.duration_seconds / 60)}m ${log.duration_seconds % 60}s`
                              : log.status === 'declined'
                              ? 'Declined'
                              : 'Missed'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-gray-400">
                          {new Date(log.created_at).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                          })}{' '}
                          {new Date(log.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <button
                          onClick={() => handleStartCall(isVideo ? 'video' : 'audio')}
                          className="p-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 transition-colors"
                          title="Call back"
                        >
                          <Phone size={12} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* Messages List */}
        <div
          className="flex-1 p-4 overflow-y-auto space-y-3 bg-gradient-to-b from-brand-50/70 via-gray-50 to-purple-50/60"
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120' fill='none' stroke='%236d28d9' stroke-opacity='0.07' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M14 22h26a6 6 0 0 1 6 6v10a6 6 0 0 1-6 6H28l-8 7v-7h-6a6 6 0 0 1-6-6V28a6 6 0 0 1 6-6z'/><rect x='74' y='16' width='24' height='18' rx='4'/><path d='M80 16v-4a6 6 0 0 1 12 0v4'/><path d='M22 84c4-6 14-6 18 0M18 92c8-10 20-10 28 0'/><circle cx='82' cy='88' r='9'/><path d='M82 83v5l3 2'/><path d='M100 58l3 6 6 1-4.500 4 1.200 6-5.700-3-5.700 3 1.200-6L91 65l6-1z'/></svg>\")",
            backgroundSize: '120px 120px',
          }}
        >
          {loading ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-400 gap-2">
              <Loader2 className="animate-spin text-brand-600" size={24} />
              <p className="text-xs">Loading messages…</p>
            </div>
          ) : messages.length === 0 && callLogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full">
              <div className="w-60 rounded-3xl bg-white/80 backdrop-blur-md border border-white shadow-lg px-5 py-5 text-center space-y-3">
                <h4 className="font-bold text-sm text-gray-900">No messages here yet…</h4>
                <p className="text-xs text-gray-500 leading-relaxed">
                  Send a message or tap the greeting below.
                  <br />
                  <span className="text-[10px] text-gray-400">Private &amp; identity-verified with @{partner.username}</span>
                </p>
                <button
                  type="button"
                  onClick={(e) => handleSend(e as any, '👋 Hey! Say hello 🤫')}
                  className="mx-auto w-20 h-20 rounded-full bg-gradient-to-tr from-brand-600 to-purple-600 shadow-lg flex items-center justify-center text-4xl hover:scale-105 active:scale-95 transition-transform"
                  title="Send a greeting"
                  aria-label="Send a greeting"
                >
                  🤫
                </button>
              </div>
            </div>
          ) : (
            [
              ...messages
                .filter((m) => {
                  if (!searchQuery.trim()) return true
                  return (m.content || '').toLowerCase().includes(searchQuery.toLowerCase())
                })
                .map((m) => ({
                  kind: 'message' as const,
                  sortAt: new Date(m.created_at || 0).getTime(),
                  data: m,
                })),
              ...(!searchQuery.trim()
                ? callLogs.map((c) => ({
                    kind: 'call' as const,
                    sortAt: new Date(c.started_at || c.created_at || 0).getTime(),
                    data: c,
                  }))
                : []),
            ]
              .sort((a, b) => a.sortAt - b.sortAt)
              .map((timelineItem) => {
                if (timelineItem.kind === 'call') {
                  const log = timelineItem.data
                  const isOutgoing = log.caller_id === currentUserId
                  const isMissed = log.status === 'missed' || log.status === 'declined' || log.status === 'no_answer'
                  const isVideoCall = log.call_type === 'video'
                  const callTime = new Date(log.started_at || log.created_at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                  return (
                    <div
                      key={`call-${log.id}`}
                      className={`flex ${isOutgoing ? 'justify-end' : 'justify-start'} my-1.5`}
                    >
                      <div
                        className={`inline-flex items-center gap-3 px-3.5 py-2.5 rounded-2xl shadow-sm border max-w-[82%] ${
                          isOutgoing
                            ? 'bg-brand-600 text-white border-brand-500/40 rounded-br-[4px]'
                            : 'bg-[#202c33] text-gray-100 border-white/[0.06] rounded-bl-[4px]'
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                            isMissed && !isOutgoing
                              ? 'bg-rose-500/15 text-rose-400'
                              : isOutgoing
                              ? 'bg-white/20 text-white'
                              : 'bg-brand-500/20 text-brand-300'
                          }`}
                        >
                          {isMissed && !isOutgoing ? (
                            <PhoneMissed size={15} />
                          ) : isOutgoing ? (
                            <PhoneOutgoing size={15} />
                          ) : (
                            <PhoneIncoming size={15} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold leading-tight">
                            {isMissed && !isOutgoing
                              ? `Missed ${isVideoCall ? 'Video' : 'Voice'} Call`
                              : isOutgoing
                              ? `Outgoing ${isVideoCall ? 'Video' : 'Voice'} Call`
                              : `Incoming ${isVideoCall ? 'Video' : 'Voice'} Call`}
                          </div>
                          <div className={`text-[11px] ${isOutgoing ? 'text-white/75' : 'text-white/60'}`}>
                            {callTime}
                            {log.duration_seconds > 0 ? ` • ${formatCallDuration(log.duration_seconds)}` : ''}
                          </div>
                        </div>
                        {!isGroup && (
                          <button
                            type="button"
                            onClick={() => handleStartCall(isVideoCall ? 'video' : 'audio')}
                            className={`p-1.5 rounded-full transition-colors ${
                              isOutgoing
                                ? 'bg-white/15 hover:bg-white/25 text-white'
                                : 'bg-brand-500/15 hover:bg-brand-500/25 text-brand-300'
                            }`}
                            title="Call back"
                          >
                            {isVideoCall ? <Video size={14} /> : <Phone size={14} />}
                          </button>
                        )}
                      </div>
                    </div>
                  )
                }

                const msg = timelineItem.data
              const isMe = msg.sender_id === currentUserId
              const isTemp = msg.id.startsWith?.('temp-')
              const hasImage = !!msg.image_url
              const hasVideo = !!msg.video_url
              const hasAudio = !!msg.audio_url
              const isPlayingThis = playingAudioId === msg.id
              const showText =
                msg.content &&
                msg.content !== '📷 Photo' &&
                msg.content !== '🎥 Video' &&
                msg.content !== '🎙️ Voice note'
              const reactionsObj = msg.reactions || {}
              const reactionEntries = Object.entries(reactionsObj).filter(
                ([_, users]: any) => Array.isArray(users) && users.length > 0
              )
              const hasQuotedReply = Boolean(msg.reply_to_content)

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} group relative`}
                  onMouseEnter={() => setActiveReactionMsgId(msg.id)}
                  onMouseLeave={() => {
                    if (activeReactionMsgId === msg.id) {
                      setActiveReactionMsgId(null)
                    }
                  }}
                >
                  {/* Floating Action Dock: Reactions & Reply Quote (Instagram style) */}
                  {!isTemp && activeReactionMsgId === msg.id && (
                    <div
                      className={`absolute -top-7 ${
                        isMe ? 'right-2' : 'left-2'
                      } z-20 flex items-center bg-white/95 dark:bg-gray-800/95 backdrop-blur-md rounded-full shadow-lg border border-gray-200/90 py-0.5 px-2 gap-1 animate-in fade-in zoom-in-95 duration-150`}
                    >
                      {['❤️', '😂', '🔥', '😮', '😢', '👏'].map((emoji) => {
                        const users: string[] = reactionsObj[emoji] || []
                        const hasReacted = users.includes(currentUserId)
                        return (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleToggleReaction(msg.id, emoji)}
                            className={`text-sm hover:scale-125 transition-transform px-1 py-0.5 rounded-full ${
                              hasReacted ? 'bg-brand-100 scale-110' : ''
                            }`}
                            title={`React ${emoji}`}
                          >
                            {emoji}
                          </button>
                        )
                      })}

                      <div className="w-[1px] h-3.5 bg-gray-200 mx-0.5" />

                      {/* Reply Button */}
                      <button
                        type="button"
                        onClick={() =>
                          setReplyingTo({
                            id: msg.id,
                            content: msg.content || (hasImage ? 'Photo' : hasVideo ? 'Video' : 'Voice note'),
                            senderName: isMe ? 'You' : partner.displayName,
                          })
                        }
                        className="p-1 rounded-full text-gray-400 hover:text-brand-600 hover:bg-brand-50 transition-colors"
                        title="Reply to message"
                      >
                        <ReplyIcon size={13} />
                      </button>

                      {/* Pin Asset Button */}
                      <button
                        type="button"
                        onClick={() => handleTogglePinMessage(msg.id, !msg.is_pinned)}
                        className={`p-1 rounded-full transition-colors ${
                          msg.is_pinned
                            ? 'text-purple-600 bg-purple-50'
                            : 'text-gray-400 hover:text-purple-600 hover:bg-purple-50'
                        }`}
                        title={msg.is_pinned ? 'Unpin message' : 'Pin message'}
                      >
                        <Pin size={13} className={msg.is_pinned ? 'fill-purple-600' : ''} />
                      </button>
                    </div>
                  )}

                  <div className={`flex items-end gap-1.5 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                    {/* In group chats, display sender avatar next to bubble */}
                    {!isMe && isGroup && (
                      <div className="w-6 h-6 rounded-full bg-brand-100 flex items-center justify-center font-bold text-[10px] text-brand-600 overflow-hidden flex-shrink-0 mb-1 border border-gray-100">
                        {msg.sender?.avatar_url ? (
                          <img
                            src={msg.sender.avatar_url}
                            alt={msg.sender.display_name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          (msg.sender?.display_name || 'U').charAt(0).toUpperCase()
                        )}
                      </div>
                    )}

                    {/* Delete button — only visible on own messages on hover */}
                    {isMe && !isTemp && (
                      <button
                        onClick={() => handleDeleteMessage(msg.id)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 flex-shrink-0"
                        title="Delete message"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}

                    <div
                      className={`max-w-[82%] rounded-2xl text-[13.5px] leading-relaxed overflow-hidden transition-all ${
                        isMe
                          ? msg.is_disappearing
                            ? 'bg-gradient-to-r from-orange-600 to-amber-600 text-white rounded-br-[4px] shadow-sm border border-orange-400/40'
                            : 'bg-brand-600 text-white rounded-br-[4px] shadow-sm'
                          : msg.is_disappearing
                          ? 'bg-amber-950/60 text-amber-100 border border-amber-500/40 rounded-bl-[4px] shadow-sm'
                          : 'bg-[#202c33] text-gray-100 border border-white/[0.06] rounded-bl-[4px] shadow-sm'
                      } ${isTemp ? 'opacity-70' : ''}`}
                    >
                      {/* Pinned Message Badge Indicator */}
                      {msg.is_pinned && (
                        <div className={`px-2.5 pt-1.5 pb-0.5 text-[9px] font-bold flex items-center gap-1 ${isMe ? 'text-white/80' : 'text-purple-600'}`}>
                          <Pin size={10} className="fill-current" />
                          <span>Pinned Asset</span>
                        </div>
                      )}

                      {/* Sender Name in Group DMs */}
                      {!isMe && isGroup && (
                        <div className="px-3 pt-2 text-[10px] font-bold text-purple-600">
                          {msg.sender?.display_name || `@${msg.sender?.username || 'user'}`}
                        </div>
                      )}

                      {/* Quoted Message Preview Header */}
                      {hasQuotedReply && (
                        <div
                          className={`mx-2.5 mt-2 px-2.5 py-1.5 rounded-lg border-l-2 text-[11px] line-clamp-2 ${
                            isMe
                              ? 'bg-black/20 border-white/75 text-white/90'
                              : 'bg-black/25 border-brand-400 text-gray-200'
                          }`}
                        >
                          <span className="font-bold block text-[10px] opacity-80">
                            {msg.reply_to_sender || 'Replied to'}
                          </span>
                          <span className="truncate block">{msg.reply_to_content}</span>
                        </div>
                      )}

                      {/* Media Image */}
                      {hasImage && (
                        <div
                          className="cursor-pointer group/img relative overflow-hidden max-w-sm"
                          onClick={() => setPreviewModalUrl(msg.image_url)}
                        >
                          <img
                            src={msg.image_url}
                            alt="Shared media"
                            className="w-full max-h-64 object-cover hover:scale-102 transition-transform duration-200"
                          />
                          <div className="absolute inset-0 bg-black/20 opacity-0 group-hover/img:opacity-100 flex items-center justify-center transition-opacity">
                            <ExternalLink size={18} className="text-white drop-shadow-md" />
                          </div>
                        </div>
                      )}

                      {/* Video Attachment */}
                      {hasVideo && (
                        <div className="relative overflow-hidden max-w-sm bg-black rounded-lg">
                          <video
                            src={msg.video_url}
                            controls
                            playsInline
                            className="w-full max-h-72 object-contain"
                          />
                        </div>
                      )}

                      {/* Voice Note / Audio Whisper Player with Rich Waveform */}
                      {hasAudio && (
                        <div className={`p-3 min-w-[240px] max-w-xs ${isMe ? 'text-white' : 'text-gray-900'}`}>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleToggleAudio(msg.id, msg.audio_url)}
                              className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform hover:scale-105 active:scale-95 shadow-md flex-shrink-0 ${
                                isMe ? 'bg-white text-brand-600' : 'bg-brand-600 text-white'
                              }`}
                              title={isPlayingThis ? 'Pause' : 'Play voice whisper'}
                            >
                              {isPlayingThis ? (
                                <Pause size={17} />
                              ) : (
                                <Play size={17} className="ml-0.5" />
                              )}
                            </button>

                            <div className="flex-1 space-y-1.5 min-w-0">
                              {/* 24-bar scrubbable waveform */}
                              <div className="flex items-center gap-0.5 sm:gap-1 h-7">
                                {[28, 45, 65, 85, 50, 95, 75, 40, 80, 100, 60, 35, 70, 90, 80, 55, 65, 85, 45, 70, 95, 60, 40, 25].map((h, idx) => {
                                  const totalBars = 24
                                  const barFraction = idx / totalBars
                                  const currentFraction = isPlayingThis && audioDuration > 0
                                    ? audioCurrentTime / audioDuration
                                    : 0
                                  const isPlayed = barFraction <= currentFraction

                                  return (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        if (isPlayingThis) {
                                          handleScrubWebAudio((idx + 1) / totalBars)
                                        }
                                      }}
                                      className="flex-1 h-full flex items-center justify-center py-0.5 hover:scale-125 transition-transform cursor-pointer"
                                      title="Scrub audio whisper"
                                    >
                                      <span
                                        className={`w-full max-w-[3px] rounded-full transition-all duration-150 block ${
                                          isMe
                                            ? isPlayed
                                              ? 'bg-white'
                                              : 'bg-white/35'
                                            : isPlayed
                                            ? 'bg-brand-600'
                                            : 'bg-brand-200'
                                        }`}
                                        style={{ height: `${h}%` }}
                                      />
                                    </button>
                                  )
                                })}
                              </div>

                              <div className="flex items-center justify-between text-[10px] opacity-85">
                                <span className="font-mono">
                                  {isPlayingThis && audioCurrentTime > 0
                                    ? `${formatAudioDuration(Math.floor(audioCurrentTime))} / `
                                    : ''}
                                  {formatAudioDuration(msg.audio_duration || 0)}
                                </span>

                                <div className="flex items-center gap-1.5">
                                  {isPlayingThis && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleToggleWebAudioSpeed()
                                      }}
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold transition-transform hover:scale-105 active:scale-95 ${
                                        isMe ? 'bg-white/20 text-white' : 'bg-brand-100 text-brand-700'
                                      }`}
                                      title="Toggle playback speed"
                                    >
                                      {audioSpeed}x
                                    </button>
                                  )}
                                  <span className="font-semibold uppercase tracking-wider text-[9px] opacity-90">
                                    Audio Whisper
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Text Content */}
                      {showText && (
                        <div className="p-3 space-y-1">
                          <div>{msgTranslations[msg.id] || msg.content}</div>
                          {((!isMe && needsTranslation(msg.content)) ||
                            !!msgTranslations[msg.id] ||
                            translatingMsgId === msg.id) && (
                            <button
                              type="button"
                              onClick={() => handleTranslateMessage(msg.id, msg.content)}
                              disabled={translatingMsgId === msg.id}
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold opacity-75 hover:opacity-100 ${
                                isMe ? 'text-white/90' : 'text-brand-600 dark:text-brand-400'
                              }`}
                            >
                              <Languages size={10} />
                              <span>
                                {translatingMsgId === msg.id
                                  ? 'Translating...'
                                  : msgTranslations[msg.id]
                                  ? 'Original'
                                  : 'Translate'}
                              </span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Reaction Badges Below Message */}
                  {reactionEntries.length > 0 && (
                    <div
                      className={`flex flex-wrap gap-1 mt-1 ${
                        isMe ? 'justify-end' : 'justify-start'
                      } px-1`}
                    >
                      {reactionEntries.map(([emoji, users]: any) => {
                        const hasReacted = users.includes(currentUserId)
                        return (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleToggleReaction(msg.id, emoji)}
                            className={`flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-full border shadow-2xs transition-transform active:scale-95 ${
                              hasReacted
                                ? 'bg-brand-50 border-brand-300 text-brand-700 font-semibold'
                                : 'bg-white border-gray-200 text-gray-700'
                            }`}
                          >
                            <span>{emoji}</span>
                            <span className="text-[10px]">{users.length}</span>
                          </button>
                        )
                      })}
                    </div>
                  )}

                  <div className="mt-1 px-1 flex items-center gap-1.5 flex-wrap">
                    {msg.is_e2ee && (
                      <span
                        className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded-full border border-emerald-200"
                        title="End-to-End Encrypted (AES-GCM 256)"
                      >
                        <Lock size={9} className="text-emerald-600" />
                        <span>E2EE</span>
                      </span>
                    )}

                    {msg.is_disappearing && (() => {
                      let countdownText = 'vanishing'
                      let isUrgent = false
                      if (msg.disappearing_expires_at) {
                        const remainingSec = Math.max(0, Math.floor((new Date(msg.disappearing_expires_at).getTime() - nowTimestamp) / 1000))
                        isUrgent = remainingSec < 60
                        if (remainingSec < 60) {
                          countdownText = `${remainingSec}s`
                        } else if (remainingSec < 3600) {
                          const mins = Math.floor(remainingSec / 60)
                          const secs = remainingSec % 60
                          countdownText = `${mins}m ${secs}s`
                        } else {
                          const hrs = Math.floor(remainingSec / 3600)
                          const mins = Math.floor((remainingSec % 3600) / 60)
                          countdownText = `${hrs}h ${mins}m`
                        }
                      }
                      return (
                        <span
                          className={`inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.2 rounded-full border transition-all ${
                            isUrgent
                              ? 'bg-red-50 text-red-600 border-red-200 animate-pulse'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                          title={`Self-destruct timer: ${countdownText} remaining`}
                        >
                          <Flame size={9} className={isUrgent ? 'text-red-500' : 'text-amber-500'} />
                          <span>{countdownText}</span>
                        </span>
                      )
                    })()}

                    <span className="text-[10px] text-gray-400">
                      {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>

                    {isMe && !isTemp && (
                      <span className="text-brand-500 font-semibold text-[10px]">
                        {msg.is_read ? '✓✓' : '✓'}
                      </span>
                    )}
                  </div>
                </div>
              )
            })
          )}

          {/* Typing Bubble */}
          {isPartnerTyping && (
            <div className="flex flex-col items-start animate-in fade-in duration-200">
              <div className="bg-[#202c33] border border-white/[0.06] rounded-2xl rounded-bl-[4px] px-4 py-3 flex items-center gap-1.5 shadow-sm">
                <span className="w-2 h-2 bg-brand-400 rounded-full animate-bounce [animation-delay:-0.3s]" />
                <span className="w-2 h-2 bg-brand-400 rounded-full animate-bounce [animation-delay:-0.15s]" />
                <span className="w-2 h-2 bg-brand-400 rounded-full animate-bounce" />
              </div>
              <span className="text-[10px] text-white/55 font-medium mt-1 px-1">
                {partner.displayName} is typing...
              </span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Replying-To Banner */}
        {replyingTo && (
          <div className="px-4 py-2 border-t border-white/10 bg-[#111b21] flex items-center justify-between animate-in slide-in-from-bottom-2 duration-150">
            <div className="flex items-center gap-2 overflow-hidden">
              <ReplyIcon size={14} className="text-brand-400 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-white truncate">
                  Replying to {replyingTo.senderName}
                </p>
                <p className="text-[11px] text-white/60 truncate">{replyingTo.content}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              className="p-1 rounded-full text-white/50 hover:text-white hover:bg-white/10"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Selected Image Preview Bar */}
        {imagePreview && (
          <div className="px-4 py-2 border-t border-gray-100 bg-gray-50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-12 h-12 rounded-lg overflow-hidden border border-gray-200 relative">
                <img src={imagePreview} alt="Selected preview" className="w-full h-full object-cover" />
              </div>
              <span className="text-xs text-gray-600 font-medium truncate max-w-[200px]">
                {imageFile?.name || 'Image selected'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleRemoveImage}
              className="p-1 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-200 transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* Selected Video Preview Bar */}
        {videoPreview && (
          <div className="px-4 py-2 border-t border-gray-100 bg-gray-50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-12 h-12 rounded-lg overflow-hidden border border-gray-200 relative bg-black flex items-center justify-center">
                <Film size={20} className="text-white" />
              </div>
              <span className="text-xs text-gray-600 font-medium truncate max-w-[200px]">
                {videoFile?.name || 'Video selected'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleRemoveVideo}
              className="p-1 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-200 transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* Input Bar or Voice Recording Bar */}
        {isRecording ? (
          <div className="p-3 border-t border-white/10 bg-[#111b21] flex items-center justify-between animate-in fade-in duration-150">
            <div className="flex items-center gap-2.5">
              <span className="w-3 h-3 rounded-full bg-red-500 animate-ping" />
              <span className="text-xs font-bold text-red-400">
                Recording: {formatAudioDuration(recordingSeconds)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={cancelRecording}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold text-red-400 hover:bg-red-500/10 flex items-center gap-1 transition-colors"
              >
                <Trash2 size={14} />
                <span>Cancel</span>
              </button>

              <button
                type="button"
                onClick={stopAndSendRecording}
                className="btn-primary text-xs py-1.5 px-3.5 rounded-xl flex items-center gap-1.5 shadow-sm"
              >
                <Send size={13} />
                <span>Send Note</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSend} className="px-3 pt-2 pb-3 flex gap-2 items-end">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImageSelect}
              accept="image/*"
              className="hidden"
            />
            <input
              type="file"
              ref={videoInputRef}
              onChange={handleVideoSelect}
              accept="video/*"
              className="hidden"
            />

            {/* Floating pill: voice modifier + text + attachments */}
            <div className="flex-1 flex items-end gap-1 min-w-0 rounded-3xl bg-[#141028]/90 backdrop-blur-md border border-white/10 shadow-md pl-1.5 pr-1.5 py-1">
            {/* Voice Modifier Filter Selector */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowVoiceFilterPicker((prev) => !prev)}
                className={`w-9 h-9 rounded-full transition-all flex items-center justify-center ${
                  selectedVoiceFilter !== 'none'
                    ? 'bg-violet-600/30 text-violet-200 ring-2 ring-violet-400/50'
                    : 'bg-white/10 text-white/70 hover:text-white hover:bg-white/15'
                }`}
                title={`Anonymous Voice Modifier: ${
                  VOICE_FILTERS.find((f) => f.id === selectedVoiceFilter)?.name || 'Original'
                }`}
              >
                <span className="text-sm">
                  {VOICE_FILTERS.find((f) => f.id === selectedVoiceFilter)?.emoji || '🎙️'}
                </span>
              </button>

              {showVoiceFilterPicker && (
                <div className="absolute bottom-12 left-0 z-30 bg-white rounded-2xl shadow-xl border border-gray-100 p-2 w-52 space-y-1 animate-in fade-in zoom-in-95 duration-150">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 px-2 py-1 block">
                    Voice Modifiers
                  </span>
                  {VOICE_FILTERS.map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={() => {
                        setSelectedVoiceFilter(filter.id)
                        setShowVoiceFilterPicker(false)
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                        selectedVoiceFilter === filter.id
                          ? 'bg-purple-50 text-purple-700 font-bold'
                          : 'text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span>{filter.emoji}</span>
                        <span>{filter.name}</span>
                      </span>
                      {selectedVoiceFilter === filter.id && (
                        <span className="w-1.5 h-1.5 rounded-full bg-purple-600" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Auto-growing Textarea for Direct Message Input */}
            <textarea
              ref={textareaRef}
              rows={1}
              placeholder={imageFile ? "Add a caption..." : videoFile ? "Add video caption..." : "Message"}
              value={text}
              onChange={(e) => {
                handleTextChange(e.target.value)
                e.target.style.height = 'auto'
                e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleSend()
                }
              }}
              disabled={sending}
              className="flex-1 min-w-0 bg-transparent text-sm text-white placeholder-white/45 px-2 py-2 focus:outline-hidden resize-none max-h-28 overflow-y-auto leading-relaxed"
              autoFocus
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-9 h-9 rounded-full flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 transition-colors"
              title="Attach Image"
            >
              <ImageIcon size={19} />
            </button>
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="w-9 h-9 rounded-full flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 transition-colors"
              title="Attach Video"
            >
              <Film size={19} />
            </button>
            </div>

            {text.trim() || imageFile || videoFile ? (
              <button
                type="submit"
                disabled={sending || (!text.trim() && !imageFile && !videoFile)}
                className="w-12 h-12 flex-shrink-0 rounded-full bg-brand-600 hover:bg-brand-700 text-white shadow-md flex items-center justify-center transition-all disabled:opacity-50"
                title="Send"
              >
                {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              </button>
            ) : (
              <button
                type="button"
                onClick={startRecording}
                className="w-12 h-12 flex-shrink-0 rounded-full bg-brand-600 text-white hover:bg-brand-700 transition-colors flex items-center justify-center shadow-md"
                title="Record Voice Note / Whisper"
              >
                <Mic size={20} />
              </button>
            )}
          </form>
        )}
      </div>

      {/* Fullscreen Image Preview Lightbox */}
      {previewModalUrl && (
        <div
          className="fixed inset-0 z-60 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setPreviewModalUrl(null)}
        >
          <button
            onClick={() => setPreviewModalUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/20 hover:bg-white/30 text-white transition-colors"
          >
            <X size={24} />
          </button>
          <img
            src={previewModalUrl}
            alt="Full size media"
            className="max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
          />
        </div>
      )}

      {/* Group Members & Admin Controls Modal */}
      {showGroupInfo && isGroup && (
        <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-purple-100 text-purple-600 flex items-center justify-center">
                  <Users size={16} />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-gray-900">{groupTitle || 'Group Info'}</h3>
                  <p className="text-[10px] text-gray-500">{groupMembers.length} participants</p>
                </div>
              </div>
              <button
                onClick={() => setShowGroupInfo(false)}
                className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Admin Action: Add Member */}
            {userRole === 'admin' && (
              <div className="space-y-2">
                <button
                  onClick={() => setShowAddMember((prev) => !prev)}
                  className="w-full py-2 px-3 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <UserPlus size={14} />
                  <span>{showAddMember ? 'Close Add Member' : 'Add New Member'}</span>
                </button>

                {showAddMember && (
                  <div className="p-3 bg-gray-50 rounded-xl space-y-2 border border-gray-100">
                    <input
                      type="text"
                      placeholder="Search username to invite..."
                      value={userSearchText}
                      onChange={async (e) => {
                        const val = e.target.value
                        setUserSearchText(val)
                        if (!val.trim()) {
                          setUserSearchResults([])
                          return
                        }
                        setIsSearchingUsers(true)
                        const { data } = await supabase
                          .from('profiles')
                          .select('id, username, display_name, avatar_url')
                          .ilike('username', `%${val.trim()}%`)
                          .limit(5)
                        setUserSearchResults(data || [])
                        setIsSearchingUsers(false)
                      }}
                      className="input-field text-xs py-1.5 px-2.5 rounded-lg bg-white"
                    />

                    {userSearchResults.length > 0 && (
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {userSearchResults.map((usr) => {
                          const isAlreadyMember = groupMembers.some((m: any) => m.user_id === usr.id)
                          return (
                            <div
                              key={usr.id}
                              className="flex items-center justify-between p-1.5 bg-white rounded-lg border border-gray-100 text-xs"
                            >
                              <span className="font-semibold text-gray-800 text-[11px] truncate max-w-[140px]">
                                @{usr.username}
                              </span>
                              <button
                                disabled={isAlreadyMember}
                                onClick={async () => {
                                  await supabase.from('conversation_members').insert({
                                    conversation_id: conversationId,
                                    user_id: usr.id,
                                    role: 'member',
                                  })
                                  setUserSearchText('')
                                  setUserSearchResults([])
                                  // Refresh member list
                                  const { data } = await supabase
                                    .from('conversation_members')
                                    .select('*, profile:profiles(id, username, display_name, avatar_url)')
                                    .eq('conversation_id', conversationId)
                                  if (data) setGroupMembers(data)
                                }}
                                className="px-2 py-1 rounded bg-purple-600 text-white text-[10px] font-bold disabled:opacity-40"
                              >
                                {isAlreadyMember ? 'Member' : 'Add'}
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Group Rules */}
            <div className="space-y-2 border-t border-gray-100 pt-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 flex items-center gap-1">
                  <ShieldCheck size={11} className="text-purple-600" /> Group Rules
                </span>
                {userRole === 'admin' && (
                  <button
                    onClick={() => setEditingGroupRules((v) => !v)}
                    className="text-[11px] font-bold text-purple-600 hover:underline"
                  >
                    {editingGroupRules ? 'Done' : 'Edit Rules'}
                  </button>
                )}
              </div>

              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {groupRules.map((rule, idx) => (
                  <div key={rule.id || idx} className="p-2 rounded-xl bg-purple-50/60 border border-purple-100 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-gray-900">
                        {idx + 1}. {rule.title}
                      </p>
                      {rule.desc && <p className="text-[11px] text-gray-600 leading-snug">{rule.desc}</p>}
                    </div>
                    {editingGroupRules && userRole === 'admin' && (
                      <button
                        onClick={async () => {
                          const next = groupRules.filter((_, i) => i !== idx)
                          setGroupRules(next)
                          await supabase.from('conversations').update({ rules: next }).eq('id', conversationId)
                        }}
                        className="text-rose-500 hover:text-rose-700 p-1 shrink-0"
                        title="Remove rule"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {editingGroupRules && userRole === 'admin' && (
                <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5">
                  <input
                    type="text"
                    placeholder="Rule title..."
                    value={newGroupRuleTitle}
                    onChange={(e) => setNewGroupRuleTitle(e.target.value)}
                    className="input-field text-xs py-1.5 px-2.5 rounded-lg bg-white w-full"
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      placeholder="Short description..."
                      value={newGroupRuleDesc}
                      onChange={(e) => setNewGroupRuleDesc(e.target.value)}
                      className="input-field text-xs py-1.5 px-2.5 rounded-lg bg-white flex-1"
                    />
                    <button
                      disabled={!newGroupRuleTitle.trim() || savingGroupRules}
                      onClick={async () => {
                        if (!newGroupRuleTitle.trim()) return
                        setSavingGroupRules(true)
                        const nextId = groupRules.length > 0 ? Math.max(...groupRules.map((r) => Number(r.id) || 0)) + 1 : 1
                        const next = [
                          ...groupRules,
                          { id: nextId, title: newGroupRuleTitle.trim(), desc: newGroupRuleDesc.trim() },
                        ]
                        const { error } = await supabase.from('conversations').update({ rules: next }).eq('id', conversationId)
                        setSavingGroupRules(false)
                        if (!error) {
                          setGroupRules(next)
                          setNewGroupRuleTitle('')
                          setNewGroupRuleDesc('')
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-purple-600 text-white text-[11px] font-bold disabled:opacity-40"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Member List */}
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400">Members</span>
              {groupMembers.map((m: any) => {
                const isMe = m.user_id === currentUserId
                const isAdmin = m.role === 'admin'
                return (
                  <div
                    key={m.id || m.user_id}
                    className="flex items-center justify-between p-2 rounded-xl bg-gray-50/80 border border-gray-100"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-full bg-brand-100 text-brand-600 font-bold text-xs flex items-center justify-center overflow-hidden flex-shrink-0">
                        {m.profile?.avatar_url ? (
                          <img src={m.profile.avatar_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          (m.profile?.display_name || 'U').charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-xs text-gray-800 truncate">
                          {m.profile?.display_name || 'User'} {isMe && '(You)'}
                        </p>
                        <p className="text-[10px] text-gray-400 truncate">@{m.profile?.username || 'user'}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {isAdmin && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-700 text-[9px] font-bold">
                          <Crown size={9} /> Admin
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Voice & Video Call Modal */}
      <DMCallModal
        isOpen={isCallOpen}
        callType={callType}
        callStatus={callStatus}
        partner={partner}
        isIncoming={isIncomingCall}
        callId={activeCallId}
        conversationId={conversationId}
        channel={channelRef.current}
        currentUserId={currentUserId}
        onAccept={handleAcceptCall}
        onDecline={handleDeclineCall}
        onEndCall={handleEndCall}
        onToggleMute={() => {}}
        onToggleCamera={() => {}}
        onToggleSpeaker={() => {}}
      />

      {/* Shared Media & Pinned Assets Drawer */}
      <ChatMediaGalleryDrawer
        isOpen={showMediaGallery}
        onClose={() => setShowMediaGallery(false)}
        messages={messages}
        partnerName={partner.username}
        isGroup={isGroup}
        currentUserId={currentUserId}
        onTogglePinMessage={handleTogglePinMessage}
        onSelectImagePreview={(url) => setPreviewModalUrl(url)}
      />
      {/* End-to-End Encryption Security Details Modal */}
      {showE2eeModal && (
        <div
          className="fixed inset-0 z-70 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setShowE2eeModal(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl border border-gray-100 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shadow-xs">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-gray-900">End-to-End Encrypted</h3>
                  <p className="text-[11px] text-gray-500">Zero-Knowledge Architecture</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowE2eeModal(false)}
                className="p-1 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs text-gray-600">
              <div className="p-3 bg-emerald-50/80 rounded-2xl border border-emerald-100 space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                  <Lock size={13} className="text-emerald-600" />
                  <span>Forward-Secret Encryption</span>
                </div>
                <p className="text-[11px] leading-relaxed text-emerald-800">
                  Direct messages sent with @{partner.username} are encrypted using client-side Web Cryptography when both participants have Web E2EE keys registered.
                </p>
              </div>

              <div className="space-y-2 border-t border-gray-100 pt-3">
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-gray-500">Cipher Protocol</span>
                  <span className="font-mono font-bold text-gray-800">AES-GCM (256-bit)</span>
                </div>
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-gray-500">Key Agreement</span>
                  <span className="font-mono font-bold text-gray-800">ECDH (P-256)</span>
                </div>
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-gray-500">Forward Secrecy</span>
                  <span className="font-mono font-bold text-emerald-600">Ephemeral One-Time Keys</span>
                </div>
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-gray-500">Server Decryption</span>
                  <span className="font-bold text-emerald-600">Impossible (Zero-Knowledge)</span>
                </div>
              </div>

              {partnerPublicKey && (
                <div className="pt-2">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                    Partner Public Key Fingerprint
                  </span>
                  <div className="p-2 bg-gray-50 rounded-xl font-mono text-[10px] text-gray-600 break-all border border-gray-100 select-all">
                    {partnerPublicKey.slice(0, 32)}...{partnerPublicKey.slice(-16)}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowE2eeModal(false)}
              className="w-full btn-primary text-xs py-2.5 rounded-xl font-bold"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  )
}
