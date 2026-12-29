import React, { useState, useRef, useEffect } from 'react'
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
  Modal,
  ScrollView,
  Keyboard,
  Image,
  Pressable,
} from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRouter, useSegments, Stack, useFocusEffect } from 'expo-router'
import { cleanFytroResponseText } from '@private-voices/shared'
import Svg, { Path, Rect } from 'react-native-svg'
import { Audio } from 'expo-av'
import * as ImagePicker from 'expo-image-picker'
import * as DocumentPicker from 'expo-document-picker'
import * as Speech from 'expo-speech'
import {
  ChevronLeft,
  ChevronDown,
  History,
  Settings,
  Plus,
  ArrowUp,
  X,
  Check,
  Trash2,
  Brain,
  Volume2,
  Flame,
  MessageSquare,
  Camera,
  Image as ImageIcon,
  FileText,
  Square,
  Sparkles,
  ShieldCheck,
} from 'lucide-react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { FytroService, FytroMobileSession } from '../lib/fytroService'
import { supabase } from '../lib/supabase'
import { setFytroChatActive } from '../lib/fytroUiStore'
import {
  DEFAULT_FYTRO_ECOSYSTEM_ACCESS,
  type FytroMode,
  type FytroMemory,
  type FytroReaction,
  type FytroVoiceId,
  type FytroSpeed,
  type FytroIntelligenceMode,
  type FytroEcosystemAccess,
  type FytroPageContext,
} from '@private-voices/shared'
import {
  FYTRO_VOICE_OPTIONS,
  FYTRO_INTELLIGENCE_MODES,
  isImageGenerationPrompt,
} from '@private-voices/shared'
import { MobileFytroActionBar } from '../components/MobileFytroActionBar'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string
  imageUrl?: string
  fileName?: string
  fileContent?: string
}

type ModeChoice = FytroMode | 'incognito'

const MODE_MENU: Array<{ id: ModeChoice; label: string; desc: string }> = [
  { id: 'sanctuary', label: 'Sanctuary', desc: 'Warm, thoughtful and accurate' },
  { id: 'challenger', label: 'Challenger', desc: 'Stress-test ideas and assumptions' },
  { id: 'creative', label: 'Creative', desc: 'Brainstorm and write vividly' },
  { id: 'incognito', label: 'Masked Incognito', desc: 'Anonymity Shield, nothing saved' },
]

// Palette
const BG = '#05030f'
const TEXT = '#ffffff'
const MUTED = 'rgba(255,255,255,0.6)'
const VIOLET = '#8b7cf6'
const SURFACE = 'rgba(255,255,255,0.06)'
const BORDER = 'rgba(255,255,255,0.12)'

// ─── Custom icons (match reference) ───────────────────────────────────────
function TempChatIcon({ size = 26, color = TEXT }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3a9 9 0 0 1 7.8 13.5L21 21l-4.6-1.2A9 9 0 1 1 12 3z"
        stroke={color}
        strokeWidth={1.6}
        strokeDasharray="2.6 2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  )
}

function NewChatIcon({ size = 22, color = TEXT }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M18.4 2.6a2 2 0 0 1 2.9 2.9L12 14.8l-3.8 1 1-3.8z" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  )
}

function WaveIcon({ size = 20, color = '#0b0820' }: { size?: number; color?: string }) {
  const bars = [
    { x: 3, h: 6 },
    { x: 7, h: 12 },
    { x: 11, h: 18 },
    { x: 15, h: 12 },
    { x: 19, h: 6 },
  ]
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {bars.map((b) => (
        <Rect key={b.x} x={b.x - 1} y={12 - b.h / 2} width={2} height={b.h} rx={1} fill={color} />
      ))}
    </Svg>
  )
}

function cleanContent(text: string) {
  return cleanFytroResponseText(text)
}

export default function FytroScreen() {
  const router = useRouter()
  const segments = useSegments()
  const insets = useSafeAreaInsets()
  const inTabs = segments[0] === '(tabs)'
  const [keyboardVisible, setKeyboardVisible] = useState(false)

  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [activeMode, setActiveMode] = useState<FytroMode>('sanctuary')
  const [isIncognito, setIsIncognito] = useState(false)
  const [speed, setSpeed] = useState<FytroSpeed>('fast')
  const [intelligenceMode, setIntelligenceMode] = useState<FytroIntelligenceMode>('quick')
  const [activeProject, setActiveProject] = useState<{ id: string; title: string } | null>(null)
  const [thinking, setThinking] = useState(false)
  const [selectedImage, setSelectedImage] = useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<{ name: string; content: string } | null>(null)
  const [imageGenMode, setImageGenMode] = useState(false)
  const flatListRef = useRef<FlatList>(null)

  // Sheets
  const [showModeMenu, setShowModeMenu] = useState(false)
  const [showSpeedMenu, setShowSpeedMenu] = useState(false)
  const [showAttachMenu, setShowAttachMenu] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showVaultModal, setShowVaultModal] = useState(false)
  const [showSessionsModal, setShowSessionsModal] = useState(false)
  const [showVoiceModal, setShowVoiceModal] = useState(false)

  // Data
  const [memories, setMemories] = useState<FytroMemory[]>([])
  const [newMemoryText, setNewMemoryText] = useState('')
  const [sessions, setSessions] = useState<FytroMobileSession[]>([])
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null)
  const [feedbackMap, setFeedbackMap] = useState<Record<string, FytroReaction>>({})
  const [isTemporaryChat, setIsTemporaryChat] = useState(false)
  const [fytroMemoryEnabled, setFytroMemoryEnabled] = useState(true)
  const [selectedVoice, setSelectedVoice] = useState<FytroVoiceId>('serene')
  const [showEcosystemModal, setShowEcosystemModal] = useState(false)
  const [ecosystemAccess, setEcosystemAccess] = useState<FytroEcosystemAccess>(DEFAULT_FYTRO_ECOSYSTEM_ACCESS)
  const [pageContext, setPageContext] = useState<FytroPageContext | null>(null)

  useEffect(() => {
    AsyncStorage.getItem('pv_fytro_ecosystem_access')
      .then((raw) => {
        if (raw) setEcosystemAccess((prev) => ({ ...prev, ...JSON.parse(raw) }))
      })
      .catch(() => {})
    AsyncStorage.getItem('pv_fytro_page_context')
      .then((raw) => {
        if (raw) setPageContext(JSON.parse(raw))
      })
      .catch(() => {})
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
  }, [])

  async function toggleEcosystemScope(key: keyof FytroEcosystemAccess) {
    const next = { ...ecosystemAccess, [key]: !ecosystemAccess[key] }
    setEcosystemAccess(next)
    AsyncStorage.setItem('pv_fytro_ecosystem_access', JSON.stringify(next)).catch(() => {})
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        await supabase
          .from('privacy_settings')
          .upsert({ user_id: user.id, fytro_ecosystem_access: next }, { onConflict: 'user_id' })
      }
    } catch {}
  }
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null)

  // Voice recording
  const recordingRef = useRef<Audio.Recording | null>(null)
  const [isRecording, setIsRecording] = useState(false)
  const [transcribing, setTranscribing] = useState(false)

  const chatActive = messages.length > 0
  const ephemeral = isTemporaryChat || isIncognito

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'
    const a = Keyboard.addListener(showEvent, () => setKeyboardVisible(true))
    const b = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false))
    return () => {
      a.remove()
      b.remove()
    }
  }, [])

  // Sync dock visibility (only while this screen is focused)
  useFocusEffect(
    React.useCallback(() => {
      setFytroChatActive(chatActive)
      return () => {
        setFytroChatActive(false)
        Speech.stop().catch(() => {})
        setSpeakingMessageId(null)
      }
    }, [chatActive])
  )

  useEffect(() => {
    ;(async () => {
      const [m, s] = await Promise.all([FytroService.getMemories(), FytroService.getSessions()])
      setMemories(m)
      setSessions(s)
    })()
  }, [])

  useEffect(() => {
    if (chatActive) setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 50)
  }, [messages, thinking])

  // ── Session handlers ──
  const stopSpeech = () => {
    Speech.stop().catch(() => {})
    setSpeakingMessageId(null)
  }

  const toggleSpeech = (messageId: string, text: string) => {
    if (speakingMessageId === messageId) {
      stopSpeech()
      return
    }
    Speech.stop().catch(() => {})
    const cleanText = text.replace(/[#*`_~[\]()]/g, '').trim()
    if (!cleanText) return

    const voiceProfile =
      FYTRO_VOICE_OPTIONS.find((v) => v.id === selectedVoice) || FYTRO_VOICE_OPTIONS[0]

    setSpeakingMessageId(messageId)
    Speech.speak(cleanText, {
      language: 'en-US',
      rate: voiceProfile.rate,
      pitch: voiceProfile.pitch,
      onDone: () => setSpeakingMessageId((curr) => (curr === messageId ? null : curr)),
      onStopped: () => setSpeakingMessageId((curr) => (curr === messageId ? null : curr)),
      onError: () => setSpeakingMessageId((curr) => (curr === messageId ? null : curr)),
    })
  }

  const resetConversation = () => {
    stopSpeech()
    setMessages([])
    setCurrentSessionId(null)
    setFeedbackMap({})
    setSelectedImage(null)
    setSelectedFile(null)
    setImageGenMode(false)
    setInput('')
  }

  const handleNewChat = () => {
    resetConversation()
    setShowSessionsModal(false)
  }

  const handleSelectSession = async (session: FytroMobileSession) => {
    setIsTemporaryChat(false)
    setIsIncognito(false)
    setCurrentSessionId(session.id)
    setActiveMode(session.mode)
    setShowSessionsModal(false)
    const msgs = await FytroService.getMessages(session.id)
    setMessages(msgs.map((m) => ({ id: m.id, role: m.role, content: m.content, timestamp: m.timestamp })))
    FytroService.getFeedbackForSession(session.id)
      .then((map) => setFeedbackMap(map as Record<string, FytroReaction>))
      .catch(console.warn)
  }

  const toggleTemporaryChat = () => {
    const next = !isTemporaryChat
    setIsTemporaryChat(next)
    if (!next) setIsIncognito(false)
    resetConversation()
  }

  const handleDeleteSession = (id: string) => {
    Alert.alert('Delete conversation', 'Delete this conversation permanently?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await FytroService.deleteSession(id)
          setSessions((p) => p.filter((s) => s.id !== id))
          if (currentSessionId === id) resetConversation()
        },
      },
    ])
  }

  const handleSelectMode = (choice: ModeChoice) => {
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

  // ── Memory handlers ──
  const handleAddMemory = async () => {
    if (!newMemoryText.trim()) return
    const mem = await FytroService.addMemory('perspective', newMemoryText.trim())
    if (mem) {
      setMemories((p) => [mem, ...p])
      setNewMemoryText('')
    }
  }
  const handleDeleteMemory = async (id: string) => {
    await FytroService.deleteMemory(id)
    setMemories((p) => p.filter((m) => m.id !== id))
  }
  const handleBurnAllMemories = () => {
    Alert.alert('Burn Memory Vault', 'Erase everything Fytro remembers about you?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Burn All',
        style: 'destructive',
        onPress: async () => {
          await FytroService.burnAllMemories()
          setMemories([])
        },
      },
    ])
  }

  // ── Attachments ──
  const pickImage = async (source: 'library' | 'camera') => {
    setShowAttachMenu(false)
    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (!perm.granted) {
        Alert.alert('Permission needed', 'Please allow access to attach images.')
        return
      }
      const opts: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        quality: 0.6,
        base64: true,
        allowsEditing: false,
      }
      const res =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync(opts)
          : await ImagePicker.launchImageLibraryAsync(opts)
      if (res.canceled || !res.assets?.[0]) return
      const asset = res.assets[0]
      if (asset.base64) {
        const mime = asset.mimeType || 'image/jpeg'
        setSelectedImage(`data:${mime};base64,${asset.base64}`)
      } else {
        setSelectedImage(asset.uri)
      }
    } catch (e) {
      console.warn('Image pick failed', e)
    }
  }

  const pickDocument = async () => {
    setShowAttachMenu(false)
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['text/*', 'application/json', 'application/xml', '*/*'],
        copyToCacheDirectory: true,
      })
      if (res.canceled || !res.assets?.[0]) return
      const asset = res.assets[0]
      const isTextLike =
        (asset.mimeType && (asset.mimeType.startsWith('text/') || asset.mimeType.includes('json') || asset.mimeType.includes('xml'))) ||
        /\.(txt|md|markdown|csv|json|log|xml|ya?ml|tsx?|jsx?|py|html|css|sql)$/i.test(asset.name)
      if (!isTextLike) {
        Alert.alert('Unsupported file', 'Please select a text or code document (TXT, MD, CSV, JSON, LOG, etc.).')
        return
      }
      const raw = await (await fetch(asset.uri)).text()
      const maxChars = 24000
      const content =
        raw.length > maxChars
          ? `${raw.slice(0, maxChars)}\n\n[Truncated after ${maxChars.toLocaleString()} characters]`
          : raw
      setSelectedFile({ name: asset.name, content })
    } catch (e) {
      console.warn('Document pick failed', e)
      Alert.alert('Could not read file', 'Please try another text document.')
    }
  }

  // ── Voice ──
  const startRecording = async () => {
    try {
      const perm = await Audio.requestPermissionsAsync()
      if (!perm.granted) {
        Alert.alert('Microphone needed', 'Allow microphone access to talk to Fytro.')
        return
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true })
      const { recording } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY)
      recordingRef.current = recording
      setIsRecording(true)
    } catch (e) {
      console.warn('Recording failed', e)
      Alert.alert('Voice unavailable', 'Could not start recording.')
    }
  }

  const stopRecording = async () => {
    const rec = recordingRef.current
    if (!rec) return
    setIsRecording(false)
    recordingRef.current = null
    try {
      await rec.stopAndUnloadAsync()
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false })
      const uri = rec.getURI()
      if (!uri) return
      setTranscribing(true)
      const text = await FytroService.transcribeAudio(uri)
      if (text) setInput((prev) => (prev ? `${prev} ${text}` : text))
    } catch (e) {
      console.warn('Transcription failed', e)
      Alert.alert('Transcription failed', 'Please try again.')
    } finally {
      setTranscribing(false)
    }
  }

  // ── Send ──
  const handleSend = async (textOverride?: string, baseMessages?: Message[]) => {
    const text = (textOverride ?? input).trim()
    const image = textOverride ? null : selectedImage
    const file = textOverride ? null : selectedFile
    const wantsImageGen = !image && !file && (imageGenMode || isImageGenerationPrompt(text))
    if ((!text && !image && !file) || thinking) return

    let sid = ephemeral ? null : currentSessionId
    if (!ephemeral && !sid) {
      const titleBase = text || file?.name || 'Image'
      const title = titleBase.slice(0, 28) + (titleBase.length > 28 ? '...' : '')
      const s = await FytroService.createSession(title, activeMode)
      if (s) {
        sid = s.id
        setCurrentSessionId(s.id)
        setSessions((p) => [s, ...p])
      }
    }

    const displayContent =
      text ||
      (file ? `Review attached file: ${file.name}` : 'Describe and interact with this image.')

    const userMsg: Message = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: displayContent,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      imageUrl: image || undefined,
      fileName: file?.name,
      fileContent: file?.content,
    }
    const updated = [...(baseMessages ?? messages), userMsg]
    setMessages(updated)
    if (!textOverride) {
      setInput('')
      setSelectedImage(null)
      setSelectedFile(null)
      setImageGenMode(false)
    }
    setThinking(true)
    if (!ephemeral && sid) FytroService.saveMessage(sid, 'user', userMsg.content).catch(console.warn)

    try {
      if (wantsImageGen && text) {
        const cleanPrompt = text.replace(/^\/imagine\s+/i, '').trim()
        const generated = await FytroService.generateImage(cleanPrompt)
        const replyText = `Here is the generated image for "${generated.prompt}".`
        const bot: Message = {
          id: `b-${Date.now()}`,
          role: 'assistant',
          content: replyText,
          imageUrl: generated.imageUrl,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        }
        setMessages((p) => [...p, bot])
        if (!ephemeral && sid) FytroService.saveMessage(sid, 'assistant', replyText).catch(console.warn)
      } else {
        const reply = await FytroService.queryFytro({
          messages: updated.map((m) => ({
            role: m.role,
            content: m.fileContent
              ? `${m.content}\n\n[Attached document: ${m.fileName}]\n${m.fileContent}`
              : m.content,
            imageUrl: m.imageUrl,
          })),
          mode: activeMode,
          memories: (ephemeral || !fytroMemoryEnabled) ? [] : memories,
          speed,
          intelligenceMode,
          projectId: activeProject?.id || null,
          temporary: ephemeral,
          ecosystemAccess,
          pageContext,
        })
        const bot: Message = {
          id: `b-${Date.now()}`,
          role: 'assistant',
          content: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        }
        setMessages((p) => [...p, bot])
        if (!ephemeral && sid) FytroService.saveMessage(sid, 'assistant', reply).catch(console.warn)
      }
    } catch (e: any) {
      console.error(e)
      if (wantsImageGen) {
        setMessages((p) => [
          ...p,
          {
            id: `b-${Date.now()}`,
            role: 'assistant',
            content: e?.message || 'Could not generate that image right now. Please try again.',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ])
      }
    } finally {
      setThinking(false)
    }
  }

  const handleRegenerate = (botId: string) => {
    if (thinking) return
    const idx = messages.findIndex((m) => m.id === botId)
    if (idx === -1) return
    let userIdx = -1
    for (let i = idx - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        userIdx = i
        break
      }
    }
    if (userIdx === -1) return
    handleSend(messages[userIdx].content, messages.slice(0, userIdx))
  }

  const canSend = (!!input.trim() || !!selectedImage || !!selectedFile) && !thinking
  const modeLabel = isIncognito ? 'Masked Incognito' : MODE_MENU.find((m) => m.id === activeMode)?.label
  const subtitle = isIncognito
    ? 'Masked Incognito · nothing is saved'
    : isTemporaryChat
    ? 'Temporary chat · not saved to history'
    : 'Ask Fytro anything...'

  // Leave room for the floating dock on the landing state
  const composerBottomPad =
    inTabs && !chatActive && !keyboardVisible ? Math.max(insets.bottom + 90, 100) : Math.max(insets.bottom, 10)

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Ambient glows */}
      <View pointerEvents="none" style={[styles.glow, { top: -120, right: -140 }]} />
      <View pointerEvents="none" style={[styles.glow, { bottom: 80, left: -180 }]} />

      {/* Top bar */}
      <View style={styles.topBar}>
        <View style={styles.topLeft}>
          {!inTabs && (
            <TouchableOpacity onPress={() => router.back()} style={styles.topIcon}>
              <ChevronLeft size={24} color={TEXT} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={toggleTemporaryChat}
            style={[styles.topIcon, isTemporaryChat && styles.topIconActive]}
            accessibilityLabel="Temporary Chat"
          >
            <TempChatIcon color={isTemporaryChat ? VIOLET : TEXT} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.titleBtn} onPress={() => setShowModeMenu(true)} accessibilityLabel="Fytro modes">
          <Text style={styles.titleText}>Fytro</Text>
          <ChevronDown size={18} color={TEXT} />
        </TouchableOpacity>

        <View style={styles.topRight}>
          <TouchableOpacity style={styles.topIcon} onPress={() => setShowSessionsModal(true)} accessibilityLabel="History">
            <History size={22} color={TEXT} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.topIcon} onPress={handleNewChat} accessibilityLabel="New chat">
            <NewChatIcon />
          </TouchableOpacity>
          <TouchableOpacity style={styles.topIcon} onPress={() => setShowSettings(true)} accessibilityLabel="Settings">
            <Settings size={22} color={TEXT} />
          </TouchableOpacity>
        </View>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {!chatActive ? (
          <View style={styles.landing}>
            <View style={styles.orbHalo}>
              <Image source={require('../assets/images/fytro-emblem.jpg')} style={styles.orb} />
            </View>
            <Text style={styles.heading}>What should we explore?</Text>
            <Text style={styles.subheading}>{subtitle}</Text>
            {activeMode !== 'sanctuary' && !isIncognito && (
              <Text style={styles.modeHint}>{modeLabel} mode</Text>
            )}
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(m) => m.id}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) =>
              item.role === 'user' ? (
                <View style={styles.userRow}>
                  <View style={styles.userBubble}>
                    {item.imageUrl && <Image source={{ uri: item.imageUrl }} style={styles.userImage} />}
                    {item.fileName && (
                      <View style={styles.fileChip}>
                        <FileText size={13} color={VIOLET} />
                        <Text style={styles.fileChipText} numberOfLines={1}>
                          {item.fileName}
                        </Text>
                      </View>
                    )}
                    <Text style={styles.userText}>{item.content}</Text>
                  </View>
                </View>
              ) : (
                <View style={styles.botBlock}>
                  <View style={styles.botHeader}>
                    <Image source={require('../assets/images/fytro-emblem.jpg')} style={styles.botAvatar} />
                    <Text style={styles.botName}>Fytro</Text>
                  </View>
                  {item.imageUrl && <Image source={{ uri: item.imageUrl }} style={styles.botGeneratedImage} />}
                  {cleanContent(item.content)
                    .split('\n\n')
                    .map((p, i) => (
                      <Text key={i} style={styles.botText}>
                        {p.trim()}
                      </Text>
                    ))}
                  <MobileFytroActionBar
                    messageId={item.id}
                    sessionId={currentSessionId}
                    content={item.content}
                    isSpeaking={speakingMessageId === item.id}
                    currentReaction={feedbackMap[item.id] || null}
                    onRegenerate={() => handleRegenerate(item.id)}
                    onToggleSpeech={(txt) => toggleSpeech(item.id, txt)}
                    onReactionChange={(r) =>
                      setFeedbackMap((prev) => {
                        const u = { ...prev }
                        if (r) u[item.id] = r
                        else delete u[item.id]
                        return u
                      })
                    }
                  />
                </View>
              )
            }
            ListFooterComponent={
              thinking ? (
                <View style={styles.thinkingRow}>
                  <ActivityIndicator size="small" color={VIOLET} />
                  <Text style={styles.thinkingText}>{speed === 'thinking' ? 'Thinking deeply...' : 'Thinking...'}</Text>
                </View>
              ) : null
            }
          />
        )}

        {/* Composer */}
        <View style={[styles.composerWrap, { paddingBottom: composerBottomPad }]}>
          {(selectedImage || selectedFile || imageGenMode) && (
            <View style={styles.attachmentsRow}>
              {imageGenMode && (
                <View style={styles.filePreview}>
                  <Sparkles size={15} color={VIOLET} />
                  <Text style={styles.filePreviewName}>Generate image</Text>
                  <TouchableOpacity onPress={() => setImageGenMode(false)} hitSlop={8}>
                    <X size={14} color={MUTED} />
                  </TouchableOpacity>
                </View>
              )}
              {selectedImage && (
                <View style={styles.previewWrap}>
                  <Image source={{ uri: selectedImage }} style={styles.preview} />
                  <TouchableOpacity style={styles.previewClose} onPress={() => setSelectedImage(null)}>
                    <X size={12} color="#fff" />
                  </TouchableOpacity>
                </View>
              )}
              {selectedFile && (
                <View style={styles.filePreview}>
                  <FileText size={15} color={VIOLET} />
                  <Text style={styles.filePreviewName} numberOfLines={1}>
                    {selectedFile.name}
                  </Text>
                  <TouchableOpacity onPress={() => setSelectedFile(null)} hitSlop={8}>
                    <X size={14} color={MUTED} />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
          <View style={styles.composer}>
            <TouchableOpacity style={styles.plusBtn} onPress={() => setShowAttachMenu(true)} accessibilityLabel="Attach">
              <Plus size={24} color={TEXT} />
            </TouchableOpacity>
            <TextInput
              style={styles.input}
              value={input}
              onChangeText={setInput}
              placeholder={
                isRecording
                  ? 'Listening...'
                  : transcribing
                  ? 'Transcribing...'
                  : imageGenMode
                  ? 'Describe the image to generate...'
                  : 'Ask anything...'
              }
              placeholderTextColor="rgba(167,155,255,0.75)"
              multiline
              textAlignVertical="top"
              maxLength={2000}
            />
            <TouchableOpacity style={styles.speedBtn} onPress={() => setShowSpeedMenu(true)} accessibilityLabel="Intelligence mode">
              <Text style={styles.speedText}>
                {FYTRO_INTELLIGENCE_MODES.find((m) => m.id === intelligenceMode)?.shortLabel || 'Quick'}
              </Text>
              <ChevronDown size={16} color={TEXT} />
            </TouchableOpacity>
            {canSend ? (
              <TouchableOpacity style={styles.voiceBtn} onPress={() => handleSend()} accessibilityLabel="Send">
                <ArrowUp size={20} color="#0b0820" strokeWidth={2.6} />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.voiceBtn, isRecording && { backgroundColor: '#f43f5e' }]}
                onPress={isRecording ? stopRecording : startRecording}
                disabled={transcribing || thinking}
                accessibilityLabel="Voice"
              >
                {transcribing ? (
                  <ActivityIndicator size="small" color="#0b0820" />
                ) : isRecording ? (
                  <Square size={14} color="#fff" fill="#fff" />
                ) : (
                  <WaveIcon />
                )}
              </TouchableOpacity>
            )}
          </View>
          <Text style={styles.aiDisclaimer}>
            {isIncognito
              ? 'Fytro AI · Masked Incognito (nothing saved to your history) · Not professional advice'
              : 'Fytro is an AI and can make mistakes · Not professional medical, legal, or financial advice'}
          </Text>
        </View>
      </KeyboardAvoidingView>

      {/* Mode menu */}
      <Sheet visible={showModeMenu} onClose={() => setShowModeMenu(false)} title="Fytro">
        {MODE_MENU.map((m) => {
          const selected = m.id === 'incognito' ? isIncognito : !isIncognito && activeMode === m.id
          return (
            <TouchableOpacity key={m.id} style={styles.sheetRow} onPress={() => handleSelectMode(m.id)}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetRowTitle}>{m.label}</Text>
                <Text style={styles.sheetRowDesc}>{m.desc}</Text>
              </View>
              {selected && <Check size={18} color={VIOLET} />}
            </TouchableOpacity>
          )
        })}
      </Sheet>

      {/* Intelligence mode menu */}
      <Sheet visible={showSpeedMenu} onClose={() => setShowSpeedMenu(false)} title="Intelligence mode">
        {FYTRO_INTELLIGENCE_MODES.map((o) => (
          <TouchableOpacity
            key={o.id}
            style={styles.sheetRow}
            onPress={() => {
              setIntelligenceMode(o.id)
              setSpeed(o.id === 'quick' ? 'fast' : 'thinking')
              setShowSpeedMenu(false)
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetRowTitle}>{o.label}</Text>
              <Text style={styles.sheetRowDesc}>{o.description}</Text>
            </View>
            {intelligenceMode === o.id && <Check size={18} color={VIOLET} />}
          </TouchableOpacity>
        ))}
      </Sheet>

      {/* Attach menu */}
      <Sheet visible={showAttachMenu} onClose={() => setShowAttachMenu(false)} title="Attach">
        <TouchableOpacity style={styles.sheetRow} onPress={() => pickImage('library')}>
          <ImageIcon size={20} color={TEXT} />
          <Text style={[styles.sheetRowTitle, { marginLeft: 12 }]}>Photo library</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.sheetRow} onPress={() => pickImage('camera')}>
          <Camera size={20} color={TEXT} />
          <Text style={[styles.sheetRowTitle, { marginLeft: 12 }]}>Camera</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.sheetRow} onPress={pickDocument}>
          <FileText size={20} color={TEXT} />
          <Text style={[styles.sheetRowTitle, { marginLeft: 12 }]}>Document / File</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.sheetRow}
          onPress={() => {
            setShowAttachMenu(false)
            setImageGenMode(true)
          }}
        >
          <Sparkles size={20} color={VIOLET} />
          <Text style={[styles.sheetRowTitle, { marginLeft: 12 }]}>Generate image</Text>
        </TouchableOpacity>
      </Sheet>

      {/* Settings */}
      <Sheet visible={showSettings} onClose={() => setShowSettings(false)} title="Fytro settings">
        <TouchableOpacity
          style={styles.sheetRow}
          onPress={() => {
            setShowSettings(false)
            setShowVoiceModal(true)
          }}
        >
          <Volume2 size={20} color={TEXT} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.sheetRowTitle}>Voice persona</Text>
            <Text style={styles.sheetRowDesc}>{FYTRO_VOICE_OPTIONS.find((v) => v.id === selectedVoice)?.name}</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.sheetRow}
          onPress={() => {
            setShowSettings(false)
            setShowVaultModal(true)
          }}
        >
          <Brain size={20} color={TEXT} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.sheetRowTitle}>Memory Vault</Text>
            <Text style={styles.sheetRowDesc}>{memories.length} saved memories</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.sheetRow}
          onPress={() => {
            setShowSettings(false)
            setShowEcosystemModal(true)
          }}
        >
          <ShieldCheck size={20} color="#34d399" />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.sheetRowTitle}>Ecosystem Access</Text>
            <Text style={styles.sheetRowDesc}>Feed, Explore, Notifications &amp; Page Context</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.sheetRow}
          onPress={() => {
            setShowSettings(false)
            setShowSpeedMenu(true)
          }}
        >
          <ArrowUp size={20} color={TEXT} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.sheetRowTitle}>Default response mode</Text>
            <Text style={styles.sheetRowDesc}>{speed === 'fast' ? 'Fast' : 'Thinking'}</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.sheetRow}
          onPress={() => {
            setShowSettings(false)
            resetConversation()
          }}
        >
          <Flame size={20} color="#f87171" />
          <Text style={[styles.sheetRowTitle, { marginLeft: 12, color: '#f87171' }]}>Clear conversation</Text>
        </TouchableOpacity>
      </Sheet>

      {/* Ecosystem Access Sheet */}
      <Sheet visible={showEcosystemModal} onClose={() => setShowEcosystemModal(false)} title="Fytro · Ecosystem Access">
        <ScrollView style={{ maxHeight: 440 }}>
          <Text style={[styles.sheetRowDesc, { marginBottom: 10 }]}>
            Your intelligent companion across Private Voices. Control what Fytro can access.
          </Text>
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
              <TouchableOpacity
                key={item.key}
                style={styles.sheetRow}
                onPress={() => toggleEcosystemScope(item.key)}
              >
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={styles.sheetRowTitle}>{item.label}</Text>
                    <Text
                      style={{
                        fontSize: 10,
                        fontWeight: '700',
                        color: isRestricted ? '#fcd34d' : '#c4b5fd',
                        backgroundColor: isRestricted ? 'rgba(245,158,11,0.15)' : 'rgba(139,92,246,0.15)',
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                        borderRadius: 6,
                        overflow: 'hidden',
                      }}
                    >
                      {item.tier}
                    </Text>
                  </View>
                  <Text style={styles.sheetRowDesc}>{item.desc}</Text>
                </View>
                <Text style={{ fontSize: 12, fontWeight: '700', color: enabled ? '#34d399' : MUTED }}>
                  {enabled ? 'Allowed' : 'Off'}
                </Text>
              </TouchableOpacity>
            )
          })}
          <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: BORDER }}>
            <Text style={[styles.sheetRowDesc, { fontWeight: '700', color: '#c4b5fd', marginBottom: 4 }]}>
              3-Level Permission Model
            </Text>
            <Text style={styles.sheetRowDesc}>• Level 1 (Read): Read authorized info &amp; context</Text>
            <Text style={styles.sheetRowDesc}>• Level 2 (Assist): Analyze, recommend &amp; draft actions</Text>
            <Text style={styles.sheetRowDesc}>• Level 3 (Act): Execute approved actions only</Text>
          </View>
        </ScrollView>
      </Sheet>

      {/* Voice persona */}
      <Sheet visible={showVoiceModal} onClose={() => setShowVoiceModal(false)} title="Voice persona">
        <ScrollView style={{ maxHeight: 420 }}>
          {FYTRO_VOICE_OPTIONS.map((v) => (
            <TouchableOpacity
              key={v.id}
              style={styles.sheetRow}
              onPress={() => {
                setSelectedVoice(v.id)
                setShowVoiceModal(false)
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetRowTitle}>{v.name}</Text>
                <Text style={styles.sheetRowDesc}>{v.tone}</Text>
              </View>
              {selectedVoice === v.id && <Check size={18} color={VIOLET} />}
            </TouchableOpacity>
          ))}
        </ScrollView>
      </Sheet>

      {/* History */}
      <Sheet visible={showSessionsModal} onClose={() => setShowSessionsModal(false)} title="History">
        <TouchableOpacity style={styles.primaryBtn} onPress={handleNewChat}>
          <Plus size={16} color="#fff" />
          <Text style={styles.primaryBtnText}>New chat</Text>
        </TouchableOpacity>
        <ScrollView style={{ maxHeight: 420, marginTop: 10 }}>
          {sessions.length === 0 ? (
            <Text style={styles.emptyText}>No conversations yet.</Text>
          ) : (
            sessions.map((s) => (
              <TouchableOpacity
                key={s.id}
                style={[styles.sheetRow, currentSessionId === s.id && { backgroundColor: 'rgba(139,124,246,0.12)' }]}
                onPress={() => handleSelectSession(s)}
              >
                <MessageSquare size={16} color={VIOLET} />
                <Text style={[styles.sheetRowTitle, { flex: 1, marginLeft: 10 }]} numberOfLines={1}>
                  {s.title}
                </Text>
                <TouchableOpacity onPress={() => handleDeleteSession(s.id)} hitSlop={10}>
                  <Trash2 size={15} color={MUTED} />
                </TouchableOpacity>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      </Sheet>

      {/* Memory Vault */}
      <Sheet visible={showVaultModal} onClose={() => setShowVaultModal(false)} title="Memory Vault">
        <Text style={styles.sheetRowDesc}>Control everything Fytro remembers across chats.</Text>
        <View style={styles.memoryAddRow}>
          <TextInput
            style={styles.memoryInput}
            value={newMemoryText}
            onChangeText={setNewMemoryText}
            placeholder="Teach Fytro something about you..."
            placeholderTextColor={MUTED}
          />
          <TouchableOpacity style={styles.memoryAddBtn} onPress={handleAddMemory}>
            <Plus size={16} color="#fff" />
          </TouchableOpacity>
        </View>
        <ScrollView style={{ maxHeight: 320 }}>
          {memories.length === 0 ? (
            <Text style={styles.emptyText}>Vault is empty.</Text>
          ) : (
            memories.map((m) => (
              <View key={m.id} style={styles.sheetRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.memoryCat}>{m.category}</Text>
                  <Text style={styles.sheetRowTitle}>{m.memoryText}</Text>
                </View>
                <TouchableOpacity onPress={() => handleDeleteMemory(m.id)}>
                  <Trash2 size={15} color="#f87171" />
                </TouchableOpacity>
              </View>
            ))
          )}
        </ScrollView>
        {memories.length > 0 && (
          <TouchableOpacity style={{ alignSelf: 'center', padding: 10 }} onPress={handleBurnAllMemories}>
            <Text style={{ color: '#f87171', fontWeight: '700', fontSize: 13 }}>Burn all memories</Text>
          </TouchableOpacity>
        )}
      </Sheet>
    </SafeAreaView>
  )
}

function Sheet({
  visible,
  onClose,
  title,
  children,
}: {
  visible: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
}) {
  const insets = useSafeAreaInsets()
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.sheetOverlay} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]} onPress={() => {}}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={10}>
              <X size={20} color={MUTED} />
            </TouchableOpacity>
          </View>
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  glow: {
    position: 'absolute',
    width: 360,
    height: 360,
    borderRadius: 180,
    backgroundColor: 'rgba(91, 33, 182, 0.22)',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  topLeft: { flexDirection: 'row', alignItems: 'center', minWidth: 110 },
  topRight: { flexDirection: 'row', alignItems: 'center', minWidth: 110, justifyContent: 'flex-end' },
  topIcon: { padding: 7, borderRadius: 20 },
  topIconActive: { backgroundColor: 'rgba(139,124,246,0.18)' },
  titleBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 8 },
  titleText: { color: TEXT, fontSize: 19, fontWeight: '700' },
  landing: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  orbHalo: {
    width: 176,
    height: 176,
    borderRadius: 88,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    shadowColor: '#7c3aed',
    shadowOpacity: 0.8,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: 0 },
    elevation: 20,
  },
  orb: { width: 176, height: 176, borderRadius: 88 },
  heading: { color: TEXT, fontSize: 25, fontWeight: '800', textAlign: 'center' },
  subheading: { color: VIOLET, fontSize: 18, marginTop: 6, textAlign: 'center' },
  modeHint: { color: MUTED, fontSize: 12, marginTop: 10 },
  listContent: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },
  userRow: { alignItems: 'flex-end', marginVertical: 10 },
  userBubble: {
    maxWidth: '82%',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 20,
    borderBottomRightRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  userImage: { width: 200, height: 160, borderRadius: 12, marginBottom: 8 },
  userText: { color: TEXT, fontSize: 15, lineHeight: 21 },
  botBlock: { marginVertical: 8 },
  botHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  botAvatar: { width: 22, height: 22, borderRadius: 11 },
  botGeneratedImage: { width: '100%', maxWidth: 300, height: 280, borderRadius: 16, marginBottom: 10, backgroundColor: 'rgba(255,255,255,0.05)' },
  botName: { color: TEXT, fontWeight: '700', fontSize: 14 },
  botText: { color: 'rgba(255,255,255,0.92)', fontSize: 15, lineHeight: 23, marginBottom: 10 },
  thinkingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  thinkingText: { color: MUTED, fontSize: 13, fontStyle: 'italic' },
  aiDisclaimer: {
    color: 'rgba(167,155,255,0.6)',
    fontSize: 10.5,
    textAlign: 'center',
    marginTop: 6,
    paddingHorizontal: 8,
  },
  composerWrap: { paddingHorizontal: 14, paddingTop: 6 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(20, 16, 40, 0.85)',
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 32,
    paddingLeft: 8,
    paddingRight: 6,
    paddingVertical: 6,
    minHeight: 62,
  },
  plusBtn: { padding: 8 },
  input: {
    flex: 1,
    color: TEXT,
    fontSize: 16,
    maxHeight: 120,
    paddingHorizontal: 6,
    paddingTop: Platform.OS === 'ios' ? 10 : 6,
    paddingBottom: Platform.OS === 'ios' ? 10 : 6,
  },
  speedBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 6 },
  speedText: { color: TEXT, fontSize: 15, fontWeight: '500' },
  voiceBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  attachmentsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8, marginLeft: 8, flexWrap: 'wrap' },
  previewWrap: { alignSelf: 'flex-start' },
  filePreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#141028',
    borderWidth: 1,
    borderColor: 'rgba(139,124,246,0.55)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    maxWidth: 220,
  },
  filePreviewName: { color: TEXT, fontSize: 12, flexShrink: 1 },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 6,
    alignSelf: 'flex-start',
  },
  fileChipText: { color: '#ddd6fe', fontSize: 12, maxWidth: 200 },
  preview: { width: 64, height: 64, borderRadius: 12, borderWidth: 1, borderColor: VIOLET },
  previewClose: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: '#111',
    borderRadius: 10,
    padding: 3,
  },
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#100c22',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 8,
    borderWidth: 1,
    borderColor: BORDER,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    marginBottom: 10,
  },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  sheetTitle: { color: TEXT, fontSize: 18, fontWeight: '700' },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  sheetRowTitle: { color: TEXT, fontSize: 15, fontWeight: '600' },
  sheetRowDesc: { color: MUTED, fontSize: 12, marginTop: 2 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#7c3aed',
    borderRadius: 14,
    paddingVertical: 11,
  },
  primaryBtnText: { color: '#fff', fontWeight: '700' },
  emptyText: { color: MUTED, textAlign: 'center', paddingVertical: 24, fontSize: 13 },
  memoryAddRow: { flexDirection: 'row', gap: 8, marginVertical: 12 },
  memoryInput: {
    flex: 1,
    color: TEXT,
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  memoryAddBtn: {
    backgroundColor: '#7c3aed',
    borderRadius: 12,
    width: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memoryCat: { color: VIOLET, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
})
