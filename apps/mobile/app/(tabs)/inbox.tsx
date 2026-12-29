import React, { useState, useEffect, useCallback, useMemo } from 'react'
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Share,
  Modal,
  TextInput,
  ScrollView,
} from 'react-native'
import Svg, { Path, Rect } from 'react-native-svg'
import {
  Trash2,
  Share2,
  ShieldCheck,
  Search,
  X,
  Lock,
  Users,
  Check,
  Phone,
  Video,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Archive,
  ArchiveRestore,
} from 'lucide-react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { formatCallDuration } from '@private-voices/shared'
import { Image } from 'expo-image'
import { supabase } from '../../lib/supabase'
import { colors } from '../../constants/colors'
import { ChatModal } from '../../components/ChatModal'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

type FilterTab = 'all' | 'calls' | 'unread' | 'whispers' | 'groups' | 'archived'

const BG = '#05030f'
const TEXT = '#ffffff'
const MUTED = 'rgba(255,255,255,0.58)'
const VIOLET = '#7c3aed'
const VIOLET_LIGHT = '#a78bfa'
const SURFACE = 'rgba(255,255,255,0.06)'
const BORDER = 'rgba(255,255,255,0.12)'

function ComposeIcon({ size = 22, color = TEXT }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M18.4 2.6a2 2 0 0 1 2.9 2.9L12 14.8l-3.8 1 1-3.8z"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  )
}

function MiniWaveIcon({ color = VIOLET_LIGHT }: { color?: string }) {
  const bars = [
    { x: 2, h: 6 },
    { x: 6, h: 11 },
    { x: 10, h: 15 },
    { x: 14, h: 10 },
    { x: 18, h: 5 },
  ]
  return (
    <Svg width={16} height={14} viewBox="0 0 20 16">
      {bars.map((b) => (
        <Rect key={b.x} x={b.x - 1} y={8 - b.h / 2} width={2} height={b.h} rx={1} fill={color} />
      ))}
    </Svg>
  )
}

function formatCompactTime(isoString?: string) {
  if (!isoString) return ''
  try {
    const date = new Date(isoString)
    const now = new Date()
    const diffMs = Math.max(0, now.getTime() - date.getTime())
    const mins = Math.floor(diffMs / 60000)
    if (mins < 1) return 'now'
    if (mins < 60) return `${mins}m`
    const hrs = Math.floor(mins / 60)
    if (hrs < 24 && date.getDate() === now.getDate()) return `${hrs}h`
    const days = Math.floor(diffMs / 86400000)
    if (days <= 1) return 'Yesterday'
    if (days < 7) return date.toLocaleDateString([], { weekday: 'short' })
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
  } catch {
    return ''
  }
}

export default function InboxScreen() {
  const insets = useSafeAreaInsets()
  const [filter, setFilter] = useState<FilterTab>('all')
  const [whispers, setWhispers] = useState<any[]>([])
  const [callLogs, setCallLogs] = useState<any[]>([])
  const [replyingWhisperId, setReplyingWhisperId] = useState<string | null>(null)
  const [whisperReplyText, setWhisperReplyText] = useState('')
  const [sendingWhisperReply, setSendingWhisperReply] = useState(false)
  const [whisperPaused, setWhisperPaused] = useState(false)
  const [togglingPause, setTogglingPause] = useState(false)
  const [conversations, setConversations] = useState<any[]>([])
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set())

  const [inboxSearchQuery, setInboxSearchQuery] = useState('')

  // Active chat modal state
  const [selectedConversation, setSelectedConversation] = useState<{
    id: string
    partner: any
  } | null>(null)
  const [chatModalVisible, setChatModalVisible] = useState(false)

  // New Chat / Group modal state
  const [showNewChatModal, setShowNewChatModal] = useState(false)
  const [composeMode, setComposeMode] = useState<'direct' | 'group'>('direct')
  const [newGroupTitle, setNewGroupTitle] = useState('')
  const [selectedGroupUsers, setSelectedGroupUsers] = useState<any[]>([])
  const [creatingGroup, setCreatingGroup] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) setCurrentUserId(data.user.id)
      else setLoading(false)
    })
  }, [])

  const fetchInboxData = useCallback(async () => {
    if (!currentUserId) return
    try {
      // Fetch whispers + 1-on-1 conversations + group memberships in parallel
      const [whisperRes, directRes, memberRes] = await Promise.all([
        supabase
          .from('whispers')
          .select('*')
          .eq('recipient_id', currentUserId)
          .order('created_at', { ascending: false }),
        supabase
          .from('conversations')
          .select(`
            *,
            user_a:profiles!conversations_user_a_id_fkey(id, username, display_name, avatar_url),
            user_b:profiles!conversations_user_b_id_fkey(id, username, display_name, avatar_url)
          `)
          .or(`user_a_id.eq.${currentUserId},user_b_id.eq.${currentUserId}`)
          .order('last_message_at', { ascending: false }),
        supabase
          .from('conversation_members')
          .select('conversation_id')
          .eq('user_id', currentUserId),
      ])

      setWhispers(whisperRes.data ?? [])

      const { data: privRow } = await supabase
        .from('privacy_settings')
        .select('whisper_visibility')
        .eq('user_id', currentUserId)
        .maybeSingle()
      setWhisperPaused(privRow?.whisper_visibility === 'nobody')

      const directConvs = (directRes.data ?? []).filter((c: any) => !c.is_group)
      let groupConvs: any[] = []
      const memberRows = memberRes.data ?? []
      if (memberRows.length > 0) {
        const groupIds = memberRows.map((r: any) => r.conversation_id)
        const { data: groupData } = await supabase
          .from('conversations')
          .select('*')
          .in('id', groupIds)
          .eq('is_group', true)
          .order('last_message_at', { ascending: false })
        groupConvs = groupData ?? []
      }

      const merged = [...groupConvs, ...directConvs].sort(
        (a, b) =>
          new Date(b.last_message_at || b.created_at || 0).getTime() -
          new Date(a.last_message_at || a.created_at || 0).getTime()
      )
      setConversations(merged)

      if (merged.length > 0) {
        const convIds = merged.map((c: any) => c.id)
        const { data: unreadMsgs } = await supabase
          .from('messages')
          .select('conversation_id')
          .in('conversation_id', convIds)
          .eq('is_read', false)
          .neq('sender_id', currentUserId)

        const counts: Record<string, number> = {}
        for (const m of unreadMsgs || []) {
          counts[m.conversation_id] = (counts[m.conversation_id] || 0) + 1
        }
        setUnreadCounts(counts)
      } else {
        setUnreadCounts({})
      }

      try {
        const { data: logsData } = await supabase
          .from('dm_call_logs')
          .select('*')
          .or(`caller_id.eq.${currentUserId},receiver_id.eq.${currentUserId}`)
          .order('created_at', { ascending: false })
          .limit(40)

        if (logsData && logsData.length > 0) {
          const partnerIds = Array.from(
            new Set(
              logsData
                .map((l: any) => (l.caller_id === currentUserId ? l.receiver_id : l.caller_id))
                .filter(Boolean)
            )
          )
          const { data: partnerProfiles } =
            partnerIds.length > 0
              ? await supabase
                  .from('profiles')
                  .select('id, username, display_name, avatar_url')
                  .in('id', partnerIds)
              : { data: [] as any[] }

          const profMap = new Map((partnerProfiles || []).map((p: any) => [p.id, p]))
          setCallLogs(
            logsData.map((l: any) => {
              const pid = l.caller_id === currentUserId ? l.receiver_id : l.caller_id
              return { ...l, partnerProfile: profMap.get(pid) || null }
            })
          )
        } else {
          setCallLogs([])
        }
      } catch {
        setCallLogs([])
      }
    } catch (err) {
      console.error('Error fetching inbox data:', err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [currentUserId])

  useEffect(() => {
    fetchInboxData()
  }, [fetchInboxData])

  useEffect(() => {
    if (!currentUserId) return

    const presenceChannel = supabase.channel('online_presence', {
      config: { presence: { key: currentUserId } },
    })

    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState()
        const onlineSet = new Set<string>()
        Object.values(state).forEach((presences: any) => {
          presences.forEach((p: any) => {
            if (p.user_id) onlineSet.add(p.user_id)
          })
        })
        setOnlineUsers(onlineSet)
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await presenceChannel.track({ user_id: currentUserId, online: true })
        }
      })

    const channel = supabase
      .channel('mobile:inbox_updates')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
        fetchInboxData()
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'whispers' }, (payload) => {
        if (payload.new?.recipient_id === currentUserId) {
          fetchInboxData()
        }
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'dm_call_logs' }, (payload) => {
        if (
          payload.new?.caller_id === currentUserId ||
          payload.new?.receiver_id === currentUserId
        ) {
          fetchInboxData()
        }
      })
      .subscribe()

    return () => {
      supabase.removeChannel(presenceChannel)
      supabase.removeChannel(channel)
    }
  }, [currentUserId, fetchInboxData])

  const handleSearchUsers = async (query: string) => {
    setSearchQuery(query)
    if (!query.trim() || !currentUserId) {
      setSearchResults([])
      return
    }
    setSearching(true)
    const clean = query.trim().replace(/^@/, '')
    const { data } = await supabase
      .from('profiles')
      .select('id, username, display_name, avatar_url')
      .neq('id', currentUserId)
      .or(`username.ilike.%${clean}%,display_name.ilike.%${clean}%`)
      .limit(10)
    setSearchResults(data ?? [])
    setSearching(false)
  }

  async function handleStartNewChat(targetUser: any) {
    if (!currentUserId) return
    setShowNewChatModal(false)
    setSearchQuery('')
    setSearchResults([])

    const [userA, userB] =
      currentUserId < targetUser.id ? [currentUserId, targetUser.id] : [targetUser.id, currentUserId]
    const { data } = await supabase
      .from('conversations')
      .upsert({ user_a_id: userA, user_b_id: userB }, { onConflict: 'user_a_id,user_b_id' })
      .select('id')
      .single()

    if (data) {
      setSelectedConversation({ id: data.id, partner: targetUser })
      setChatModalVisible(true)
    }
  }

  const toggleGroupUser = (user: any) => {
    setSelectedGroupUsers((prev) =>
      prev.some((u) => u.id === user.id) ? prev.filter((u) => u.id !== user.id) : [...prev, user]
    )
  }

  const closeComposeModal = () => {
    setShowNewChatModal(false)
    setComposeMode('direct')
    setNewGroupTitle('')
    setSelectedGroupUsers([])
    setSearchQuery('')
    setSearchResults([])
  }

  async function handleCreateGroup() {
    if (!currentUserId || !newGroupTitle.trim() || selectedGroupUsers.length === 0 || creatingGroup) return
    setCreatingGroup(true)
    try {
      const title = newGroupTitle.trim()
      const memberIds = [currentUserId, ...selectedGroupUsers.map((u) => u.id)]

      const { data: rpcConvId, error: rpcErr } = await supabase.rpc('create_group_conversation', {
        p_title: title,
        p_member_ids: memberIds,
      })

      let finalConvId = rpcConvId
      if (rpcErr || !finalConvId) {
        const { data: newConv, error: convErr } = await supabase
          .from('conversations')
          .insert({
            is_group: true,
            title,
            created_by: currentUserId,
            last_message: 'Group created',
            last_message_at: new Date().toISOString(),
          })
          .select('id')
          .single()
        if (convErr || !newConv) throw convErr || new Error('Could not create group')
        finalConvId = newConv.id

        await supabase.from('conversation_members').insert([
          { conversation_id: finalConvId, user_id: currentUserId, role: 'admin' },
          ...selectedGroupUsers.map((u) => ({
            conversation_id: finalConvId,
            user_id: u.id,
            role: 'member',
          })),
        ])
      }

      closeComposeModal()
      setSelectedConversation({
        id: finalConvId,
        partner: { id: 'group', username: 'group', display_name: title, avatar_url: null },
      })
      setChatModalVisible(true)
      fetchInboxData()
    } catch (e: any) {
      Alert.alert('Group Creation Failed', e?.message || 'Could not create group.')
    } finally {
      setCreatingGroup(false)
    }
  }

  function openChat(conversation: any) {
    if (conversation.is_group) {
      setSelectedConversation({
        id: conversation.id,
        partner: {
          id: 'group',
          username: 'group',
          display_name: conversation.title || 'Group Chat',
          avatar_url: conversation.avatar_url || null,
        },
      })
      setChatModalVisible(true)
      return
    }
    const partner =
      conversation.user_a?.id === currentUserId ? conversation.user_b : conversation.user_a
    setSelectedConversation({ id: conversation.id, partner })
    setChatModalVisible(true)
  }

  function handleCloseChat() {
    setChatModalVisible(false)
    setSelectedConversation(null)
    fetchInboxData()
  }

  function handleDeleteWhisper(whisperId: string) {
    Alert.alert('Delete Whisper', 'Are you sure you want to delete this whisper?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('whispers').delete().eq('id', whisperId)
          if (!error) setWhispers((prev) => prev.filter((w) => w.id !== whisperId))
        },
      },
    ])
  }

  async function handleToggleWhisperPause() {
    if (!currentUserId || togglingPause) return
    setTogglingPause(true)
    const nextPaused = !whisperPaused
    const nextVis = nextPaused ? 'nobody' : 'anyone'
    const { data: existing } = await supabase
      .from('privacy_settings')
      .select('user_id')
      .eq('user_id', currentUserId)
      .maybeSingle()
    if (existing) {
      await supabase.from('privacy_settings').update({ whisper_visibility: nextVis }).eq('user_id', currentUserId)
    } else {
      await supabase.from('privacy_settings').insert({ user_id: currentUserId, whisper_visibility: nextVis })
    }
    setWhisperPaused(nextPaused)
    setTogglingPause(false)
  }

  async function handleReportWhisper(whisper: any) {
    if (!currentUserId) return
    Alert.alert('Report Whisper', 'Report this anonymous Whisper for harassment, threats, or abuse?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Report',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('content_reports').insert({
            reporter_id: currentUserId,
            target_type: 'whisper',
            target_id: whisper.id,
            reason: 'Anonymous Whisper Harassment / Abuse',
            details: whisper.content?.slice(0, 300) || null,
            status: 'pending',
          })
          Alert.alert('Reported', 'Our moderation team will review this Whisper.')
        },
      },
    ])
  }

  function handleSilentBlockWhisper(whisper: any) {
    Alert.alert(
      'Silent Block & Delete',
      'Block this sender silently and delete the whisper? Their identity stays hidden.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block & Delete',
          style: 'destructive',
          onPress: async () => {
            if (currentUserId && whisper.sender_id) {
              await supabase
                .from('user_blocks')
                .upsert(
                  { blocker_id: currentUserId, blocked_id: whisper.sender_id },
                  { onConflict: 'blocker_id,blocked_id' }
                )
            }
            await supabase.from('whispers').delete().eq('id', whisper.id)
            setWhispers((prev) => prev.filter((w) => w.id !== whisper.id))
          },
        },
      ]
    )
  }

  async function handleReplyToWhisper(whisperId: string) {
    if (!whisperReplyText.trim() || sendingWhisperReply) return
    setSendingWhisperReply(true)
    const reply = whisperReplyText.trim()
    const repliedAt = new Date().toISOString()
    const { error } = await supabase
      .from('whispers')
      .update({ reply_content: reply, replied_at: repliedAt, is_read: true })
      .eq('id', whisperId)
    if (!error) {
      setWhispers((prev) =>
        prev.map((w) =>
          w.id === whisperId ? { ...w, reply_content: reply, replied_at: repliedAt, is_read: true } : w
        )
      )
      setReplyingWhisperId(null)
      setWhisperReplyText('')
    }
    setSendingWhisperReply(false)
  }

  async function handleShareWhisper(whisper: any) {
    try {
      await Share.share({
        title: 'Anonymous Whisper',
        message: `Anonymous Whisper:\n"${whisper.content}"\n\n— via Private Voices`,
      })
    } catch {
      Alert.alert('Share Failed', 'Unable to open share menu.')
    }
  }

  const [archivedIds, setArchivedIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (!currentUserId) return
    const storageKey = `pv_archived_convs_${currentUserId}`
    AsyncStorage.getItem(storageKey)
      .then((raw) => {
        if (raw) setArchivedIds(new Set(JSON.parse(raw)))
      })
      .catch(() => {})
    Promise.resolve(
      supabase
        .from('conversation_archives')
        .select('conversation_id')
        .eq('user_id', currentUserId)
    )
      .then(({ data, error }) => {
        if (!error && data) {
          const next = new Set(data.map((r: any) => r.conversation_id))
          setArchivedIds(next)
          AsyncStorage.setItem(storageKey, JSON.stringify(Array.from(next))).catch(() => {})
        }
      })
      .catch(() => {})
  }, [currentUserId])

  async function handleToggleArchiveConversation(convId: string) {
    if (!currentUserId) return
    const wasArchived = archivedIds.has(convId)
    const next = new Set(archivedIds)
    if (wasArchived) next.delete(convId)
    else next.add(convId)
    setArchivedIds(next)
    AsyncStorage.setItem(`pv_archived_convs_${currentUserId}`, JSON.stringify(Array.from(next))).catch(() => {})
    try {
      if (wasArchived) {
        await supabase.from('conversation_archives').delete().eq('user_id', currentUserId).eq('conversation_id', convId)
      } else {
        await supabase.from('conversation_archives').upsert({ user_id: currentUserId, conversation_id: convId })
      }
    } catch {}
  }

  const filteredConversations = useMemo(() => {
    const q = inboxSearchQuery.trim().toLowerCase().replace(/^@/, '')
    return conversations.filter((conv) => {
      const isArchived = archivedIds.has(conv.id)
      if (filter === 'archived') {
        if (!isArchived) return false
      } else if (isArchived) {
        return false
      }
      if (filter === 'unread' && (unreadCounts[conv.id] || 0) === 0) return false
      if (filter === 'groups' && !conv.is_group) return false
      if (!q) return true
      if (conv.is_group) {
        return (
          (conv.title || '').toLowerCase().includes(q) ||
          (conv.last_message || '').toLowerCase().includes(q)
        )
      }
      const partner = conv.user_a?.id === currentUserId ? conv.user_b : conv.user_a
      const name = (partner?.display_name || '').toLowerCase()
      const username = (partner?.username || '').toLowerCase()
      const msg = (conv.last_message || '').toLowerCase()
      return name.includes(q) || username.includes(q) || msg.includes(q)
    })
  }, [conversations, filter, unreadCounts, inboxSearchQuery, currentUserId, archivedIds])

  const filteredWhispers = useMemo(() => {
    const q = inboxSearchQuery.trim().toLowerCase()
    if (!q) return whispers
    return whispers.filter((w) => (w.content || '').toLowerCase().includes(q))
  }, [whispers, inboxSearchQuery])

  const chips: Array<{ id: FilterTab; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'calls', label: 'Calls' },
    { id: 'unread', label: 'Unread' },
    { id: 'whispers', label: 'Whispers' },
    { id: 'groups', label: 'Groups' },
    { id: 'archived', label: archivedIds.size > 0 ? `Archived (${archivedIds.size})` : 'Archived' },
  ]

  return (
    <View style={[styles.container, { paddingTop: insets.top + 8 }]}>
      {/* Ambient cosmos glows */}
      <View pointerEvents="none" style={[styles.glow, { top: -100, right: -140 }]} />
      <View pointerEvents="none" style={[styles.glow, { bottom: 60, left: -160 }]} />

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Messages</Text>
        <TouchableOpacity
          onPress={() => setShowNewChatModal(true)}
          style={styles.composeBtn}
          accessibilityLabel="New message"
        >
          <ComposeIcon size={23} color={TEXT} />
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      <View style={styles.searchWrap}>
        <Search size={18} color={MUTED} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search messages or people..."
          placeholderTextColor={MUTED}
          value={inboxSearchQuery}
          onChangeText={setInboxSearchQuery}
          returnKeyType="search"
        />
        {inboxSearchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setInboxSearchQuery('')} hitSlop={8}>
            <X size={16} color={MUTED} />
          </TouchableOpacity>
        )}
      </View>

      {/* Filter Pills */}
      <View style={styles.chipsWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {chips.map((c) => {
            const active = filter === c.id
            return (
              <TouchableOpacity
                key={c.id}
                onPress={() => setFilter(c.id)}
                style={[styles.chip, active && styles.chipActive]}
                activeOpacity={0.8}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{c.label}</Text>
              </TouchableOpacity>
            )
          })}
        </ScrollView>
      </View>

      {/* List */}
      {loading && !refreshing ? (
        <View style={styles.centered}>
          <ActivityIndicator color={VIOLET_LIGHT} size="large" />
        </View>
      ) : filter === 'calls' ? (
        callLogs.length === 0 ? (
          <View style={styles.emptyBox}>
            <Phone size={28} color={VIOLET_LIGHT} style={{ marginBottom: 8 }} />
            <Text style={styles.emptyTitle}>No recent calls</Text>
            <Text style={styles.emptySub}>
              Voice and video calls from your chats will appear here.
            </Text>
          </View>
        ) : (
          <FlatList
            data={callLogs.filter((log) => {
              const q = inboxSearchQuery.trim().toLowerCase()
              if (!q) return true
              const name = (log.partnerProfile?.display_name || log.partnerProfile?.username || '').toLowerCase()
              return name.includes(q)
            })}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 100 }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true)
                  fetchInboxData()
                }}
                tintColor={VIOLET_LIGHT}
              />
            }
            renderItem={({ item }) => {
              const isOutgoing = item.caller_id === currentUserId
              const isMissed = item.status === 'missed' || item.status === 'declined' || item.status === 'no_answer'
              const partnerProf = item.partnerProfile
              const title = partnerProf?.display_name || partnerProf?.username || 'User'
              const avatarUrl = partnerProf?.avatar_url
              const openCallChat = () => {
                if (!item.conversation_id) return
                setSelectedConversation({
                  id: item.conversation_id,
                  partner: {
                    id: partnerProf?.id || (isOutgoing ? item.receiver_id : item.caller_id),
                    username: partnerProf?.username || 'user',
                    displayName: title,
                    avatarUrl,
                  },
                })
                setChatModalVisible(true)
              }
              return (
                <TouchableOpacity style={styles.convRow} onPress={openCallChat} activeOpacity={0.75}>
                  <View style={styles.avatarWrap}>
                    {avatarUrl ? (
                      <Image source={{ uri: avatarUrl }} style={styles.avatarImg} />
                    ) : (
                      <View style={styles.avatarFallback}>
                        <Text style={styles.avatarLetter}>{title[0]?.toUpperCase()}</Text>
                      </View>
                    )}
                  </View>
                  <View style={styles.convBody}>
                    <View style={styles.convTop}>
                      <Text style={[styles.convTitle, isMissed && !isOutgoing && { color: '#fb7185' }]} numberOfLines={1}>
                        {title}
                      </Text>
                      <Text style={styles.timeText}>{formatCompactTime(item.created_at)}</Text>
                    </View>
                    <View style={styles.convBottom}>
                      <View style={styles.previewRow}>
                        {isMissed && !isOutgoing ? (
                          <PhoneMissed size={13} color="#fb7185" />
                        ) : isOutgoing ? (
                          <PhoneOutgoing size={13} color="#34d399" />
                        ) : (
                          <PhoneIncoming size={13} color={VIOLET_LIGHT} />
                        )}
                        <Text style={styles.convPreview} numberOfLines={1}>
                          {isMissed && !isOutgoing ? 'Missed' : isOutgoing ? 'Outgoing' : 'Incoming'}{' '}
                          {item.call_type === 'video' ? 'video' : 'voice'} call
                          {item.duration_seconds > 0 ? ` • ${formatCallDuration(item.duration_seconds)}` : ''}
                        </Text>
                      </View>
                      {item.call_type === 'video' ? (
                        <Video size={16} color={VIOLET_LIGHT} />
                      ) : (
                        <Phone size={16} color={VIOLET_LIGHT} />
                      )}
                    </View>
                  </View>
                </TouchableOpacity>
              )
            }}
          />
        )
      ) : filter === 'whispers' ? (
        filteredWhispers.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No whispers yet</Text>
            <Text style={styles.emptySub}>
              Share your profile link to receive anonymous whispers.
            </Text>
          </View>
        ) : (
          <FlatList
            data={filteredWhispers}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 100 }}
            ListHeaderComponent={
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: 'rgba(255,255,255,0.06)',
                  borderColor: 'rgba(255,255,255,0.1)',
                  borderWidth: 1,
                  borderRadius: 14,
                  padding: 12,
                  marginBottom: 12,
                }}
              >
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>
                    {whisperPaused ? 'Anonymous Inbox Paused' : 'Anonymous Inbox Active'}
                  </Text>
                  <Text style={{ color: '#9ca3af', fontSize: 11 }}>
                    {whisperPaused ? 'New Whispers are blocked.' : 'Tap to pause incoming Whispers.'}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={handleToggleWhisperPause}
                  disabled={togglingPause}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 999,
                    backgroundColor: whisperPaused ? 'rgba(16,185,129,0.22)' : 'rgba(245,158,11,0.22)',
                  }}
                >
                  <Text style={{ color: whisperPaused ? '#6ee7b7' : '#fcd34d', fontSize: 12, fontWeight: '700' }}>
                    {togglingPause ? '...' : whisperPaused ? 'Resume' : 'Pause'}
                  </Text>
                </TouchableOpacity>
              </View>
            }
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true)
                  fetchInboxData()
                }}
                tintColor={VIOLET_LIGHT}
              />
            }
            renderItem={({ item }) => (
              <View style={styles.whisperCard}>
                <View style={styles.whisperTop}>
                  <View style={styles.whisperBadgeRow}>
                    <Lock size={13} color={VIOLET_LIGHT} />
                    <Text style={styles.whisperBadge}>Anonymous Whisper</Text>
                  </View>
                  <Text style={styles.timeText}>{formatCompactTime(item.created_at)}</Text>
                </View>
                <Text style={styles.whisperBody}>&ldquo;{item.content}&rdquo;</Text>
                {!!item.reply_content && (
                  <View
                    style={{
                      backgroundColor: 'rgba(139, 92, 246, 0.14)',
                      borderColor: 'rgba(167, 139, 250, 0.28)',
                      borderWidth: 1,
                      borderRadius: 12,
                      padding: 10,
                      marginBottom: 8,
                      gap: 3,
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#c4b5fd' }}>
                      Your Anonymous Thread Reply
                    </Text>
                    <Text style={{ fontSize: 13, color: '#f3e8ff' }}>{item.reply_content}</Text>
                  </View>
                )}
                {replyingWhisperId === item.id && (
                  <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                    <TextInput
                      value={whisperReplyText}
                      onChangeText={setWhisperReplyText}
                      placeholder="Reply to this Whisper..."
                      placeholderTextColor="#9ca3af"
                      style={{
                        flex: 1,
                        backgroundColor: 'rgba(0,0,0,0.35)',
                        borderColor: 'rgba(255,255,255,0.16)',
                        borderWidth: 1,
                        borderRadius: 10,
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        color: '#fff',
                        fontSize: 12,
                      }}
                    />
                    <TouchableOpacity
                      onPress={() => handleReplyToWhisper(item.id)}
                      disabled={sendingWhisperReply || !whisperReplyText.trim()}
                      style={{
                        backgroundColor: '#7c3aed',
                        borderRadius: 10,
                        paddingHorizontal: 12,
                        justifyContent: 'center',
                        opacity: sendingWhisperReply || !whisperReplyText.trim() ? 0.5 : 1,
                      }}
                    >
                      <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>
                        {sendingWhisperReply ? '...' : 'Send'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
                <View style={styles.whisperFooter}>
                  <View style={styles.whisperBadgeRow}>
                    <ShieldCheck size={14} color="#34d399" />
                    <Text style={styles.hiddenLabel}>Sender hidden</Text>
                  </View>
                  <View style={styles.whisperActions}>
                    <TouchableOpacity
                      onPress={() => {
                        setReplyingWhisperId(replyingWhisperId === item.id ? null : item.id)
                        setWhisperReplyText(item.reply_content || '')
                      }}
                      style={[styles.whisperBtn, { backgroundColor: 'rgba(139,92,246,0.22)' }]}
                    >
                      <Text style={styles.whisperBtnText}>{item.reply_content ? 'Edit Reply' : 'Reply'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleReportWhisper(item)} style={styles.whisperBtn}>
                      <Text style={[styles.whisperBtnText, { color: '#fcd34d' }]}>Report</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleSilentBlockWhisper(item)} style={styles.whisperBtn}>
                      <Text style={[styles.whisperBtnText, { color: '#fca5a5' }]}>Block</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleShareWhisper(item)} style={styles.whisperBtn}>
                      <Share2 size={14} color={TEXT} />
                      <Text style={styles.whisperBtnText}>Share</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleDeleteWhisper(item.id)} hitSlop={8}>
                      <Trash2 size={15} color={MUTED} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}
          />
        )
      ) : filteredConversations.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>
            {filter === 'unread'
              ? 'All caught up'
              : filter === 'groups'
              ? 'No group chats yet'
              : 'No messages yet'}
          </Text>
          <Text style={styles.emptySub}>
            {inboxSearchQuery.trim()
              ? `No conversations match "${inboxSearchQuery}".`
              : 'Tap the compose icon above to start a private conversation.'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredConversations}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 100 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true)
                fetchInboxData()
              }}
              tintColor={VIOLET_LIGHT}
            />
          }
          renderItem={({ item }) => {
            const isGroup = !!item.is_group
            const partner = item.user_a?.id === currentUserId ? item.user_b : item.user_a
            const unread = unreadCounts[item.id] || 0
            const title = isGroup
              ? item.title || 'Group Chat'
              : partner?.display_name || partner?.username || 'Private User'
            const avatar = isGroup ? item.avatar_url : partner?.avatar_url
            const isOnline = !isGroup && partner?.id ? onlineUsers.has(partner.id) : false
            const lastMsg = item.last_message || 'Tap to start chatting'
            const isVoice = /voice note|audio clip|🎤/i.test(lastMsg)
            const isEncrypted = /encrypted/i.test(lastMsg)

            return (
              <TouchableOpacity
                style={styles.convRow}
                onPress={() => openChat(item)}
                onLongPress={() => {
                  const archived = archivedIds.has(item.id)
                  Alert.alert(
                    archived ? 'Unarchive Chat' : 'Archive Chat',
                    archived ? `Move "${title}" back to your Inbox?` : `Archive "${title}" from your Inbox?`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      { text: archived ? 'Unarchive' : 'Archive', onPress: () => handleToggleArchiveConversation(item.id) },
                    ]
                  )
                }}
                activeOpacity={0.7}
              >
                {/* Avatar */}
                <View style={styles.avatarWrap}>
                  {isGroup && !avatar ? (
                    <View style={styles.groupAvatar}>
                      <Users size={22} color={VIOLET_LIGHT} />
                    </View>
                  ) : avatar ? (
                    <Image source={{ uri: avatar }} style={styles.avatarImg} />
                  ) : (
                    <View style={styles.avatarFallback}>
                      <Text style={styles.avatarLetter}>{title.charAt(0).toUpperCase()}</Text>
                    </View>
                  )}
                  {isOnline && <View style={styles.onlineDot} />}
                </View>

                {/* Body */}
                <View style={styles.convBody}>
                  <View style={styles.convTop}>
                    <Text style={styles.convTitle} numberOfLines={1}>
                      {title}
                    </Text>
                    <Text style={styles.timeText}>
                      {formatCompactTime(item.last_message_at || item.created_at)}
                    </Text>
                  </View>

                  <View style={styles.convBottom}>
                    <View style={styles.previewRow}>
                      {isVoice && <MiniWaveIcon />}
                      {isEncrypted && !isVoice && <Lock size={13} color={MUTED} />}
                      <Text
                        style={[styles.convPreview, unread > 0 && styles.convPreviewUnread]}
                        numberOfLines={1}
                      >
                        {lastMsg}
                      </Text>
                    </View>

                    {unread > 0 && (
                      <View style={styles.unreadBadge}>
                        <Text style={styles.unreadText}>{unread > 99 ? '99+' : unread}</Text>
                      </View>
                    )}
                    <TouchableOpacity
                      onPress={() => handleToggleArchiveConversation(item.id)}
                      hitSlop={8}
                      style={{ padding: 4 }}
                      accessibilityLabel={archivedIds.has(item.id) ? 'Unarchive conversation' : 'Archive conversation'}
                    >
                      {archivedIds.has(item.id) ? (
                        <ArchiveRestore size={15} color={VIOLET_LIGHT} />
                      ) : (
                        <Archive size={15} color={MUTED} />
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              </TouchableOpacity>
            )
          }}
        />
      )}

      {/* 1-on-1 / Group Chat Modal */}
      {selectedConversation && (
        <ChatModal
          visible={chatModalVisible}
          conversationId={selectedConversation.id}
          partner={selectedConversation.partner}
          currentUserId={currentUserId || ''}
          onClose={handleCloseChat}
        />
      )}

      {/* New Chat / Group Modal */}
      <Modal
        visible={showNewChatModal}
        animationType="slide"
        transparent
        onRequestClose={closeComposeModal}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {composeMode === 'group' ? 'New Group' : 'New Message'}
              </Text>
              <TouchableOpacity onPress={closeComposeModal} hitSlop={10}>
                <X size={20} color={MUTED} />
              </TouchableOpacity>
            </View>

            {/* Mode Switcher */}
            <View style={styles.composeTabs}>
              <TouchableOpacity
                style={[styles.composeTab, composeMode === 'direct' && styles.composeTabActive]}
                onPress={() => setComposeMode('direct')}
              >
                <Text style={[styles.composeTabText, composeMode === 'direct' && { color: TEXT }]}>
                  New Message
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.composeTab, composeMode === 'group' && styles.composeTabActive]}
                onPress={() => setComposeMode('group')}
              >
                <Text style={[styles.composeTabText, composeMode === 'group' && { color: TEXT }]}>
                  New Group
                </Text>
              </TouchableOpacity>
            </View>

            {composeMode === 'group' && (
              <>
                <View style={[styles.searchWrap, { marginHorizontal: 0, marginBottom: 10 }]}>
                  <Users size={16} color={VIOLET_LIGHT} />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Group name..."
                    placeholderTextColor={MUTED}
                    value={newGroupTitle}
                    onChangeText={setNewGroupTitle}
                  />
                </View>

                {selectedGroupUsers.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ maxHeight: 38, marginBottom: 10 }}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {selectedGroupUsers.map((u) => (
                      <TouchableOpacity
                        key={u.id}
                        style={styles.memberChip}
                        onPress={() => toggleGroupUser(u)}
                      >
                        <Text style={styles.memberChipText}>{u.display_name || u.username}</Text>
                        <X size={12} color={VIOLET_LIGHT} />
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}
              </>
            )}

            <View style={[styles.searchWrap, { marginHorizontal: 0, marginBottom: 12 }]}>
              <Search size={17} color={MUTED} />
              <TextInput
                style={styles.searchInput}
                placeholder={
                  composeMode === 'group'
                    ? 'Add members by name or @username...'
                    : 'Search by name or @username...'
                }
                placeholderTextColor={MUTED}
                value={searchQuery}
                onChangeText={handleSearchUsers}
                autoFocus
              />
            </View>

            {searching ? (
              <ActivityIndicator color={VIOLET_LIGHT} style={{ marginVertical: 20 }} />
            ) : searchResults.length === 0 ? (
              <Text style={styles.emptySub}>
                {searchQuery.trim()
                  ? 'No users found matching query.'
                  : 'Type a username or display name to search.'}
              </Text>
            ) : (
              <FlatList
                data={searchResults}
                keyExtractor={(item) => item.id}
                style={{ maxHeight: 260 }}
                renderItem={({ item }) => {
                  const selected = selectedGroupUsers.some((u) => u.id === item.id)
                  return (
                    <TouchableOpacity
                      style={styles.searchUserRow}
                      onPress={() =>
                        composeMode === 'group' ? toggleGroupUser(item) : handleStartNewChat(item)
                      }
                      activeOpacity={0.7}
                    >
                      {item.avatar_url ? (
                        <Image source={{ uri: item.avatar_url }} style={styles.searchUserAvatar} />
                      ) : (
                        <View style={styles.searchUserFallback}>
                          <Text style={styles.avatarLetter}>
                            {(item.display_name || item.username).charAt(0).toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={styles.convTitle}>{item.display_name || item.username}</Text>
                        <Text style={styles.timeText}>@{item.username}</Text>
                      </View>
                      {composeMode === 'group' ? (
                        <View style={[styles.checkCircle, selected && styles.checkCircleActive]}>
                          {selected && <Check size={13} color="#fff" />}
                        </View>
                      ) : (
                        <Text style={{ color: VIOLET_LIGHT, fontWeight: '700', fontSize: 13 }}>Chat</Text>
                      )}
                    </TouchableOpacity>
                  )
                }}
              />
            )}

            {composeMode === 'group' && (
              <TouchableOpacity
                style={[
                  styles.createGroupBtn,
                  (!newGroupTitle.trim() || selectedGroupUsers.length === 0 || creatingGroup) && {
                    opacity: 0.45,
                  },
                ]}
                disabled={!newGroupTitle.trim() || selectedGroupUsers.length === 0 || creatingGroup}
                onPress={handleCreateGroup}
              >
                {creatingGroup ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.createGroupBtnText}>
                    Create Group ({selectedGroupUsers.length + 1})
                  </Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  glow: {
    position: 'absolute',
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: 'rgba(91, 33, 182, 0.22)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  headerTitle: {
    color: TEXT,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  composeBtn: { padding: 6 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 14,
    paddingHorizontal: 14,
    height: 44,
    borderRadius: 22,
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: BORDER,
  },
  searchInput: {
    flex: 1,
    color: TEXT,
    fontSize: 15,
  },
  chipsWrap: { marginBottom: 8 },
  chipsRow: { paddingHorizontal: 16, gap: 10 },
  chip: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: BORDER,
  },
  chipActive: {
    backgroundColor: VIOLET,
    borderColor: VIOLET,
    shadowColor: VIOLET,
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
  },
  chipText: { color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: '600' },
  chipTextActive: { color: TEXT, fontWeight: '700' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  convRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 14,
  },
  avatarWrap: { position: 'relative' },
  avatarImg: { width: 54, height: 54, borderRadius: 27 },
  avatarFallback: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(124, 58, 237, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupAvatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(124, 58, 237, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: { color: TEXT, fontSize: 20, fontWeight: '700' },
  onlineDot: {
    position: 'absolute',
    top: 1,
    right: 1,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: '#22c55e',
    borderWidth: 2,
    borderColor: BG,
  },
  convBody: { flex: 1, minWidth: 0 },
  convTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
    gap: 8,
  },
  convTitle: { color: TEXT, fontSize: 16, fontWeight: '700', flex: 1 },
  timeText: { color: MUTED, fontSize: 13 },
  convBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 },
  convPreview: { color: MUTED, fontSize: 14, flex: 1 },
  convPreviewUnread: { color: 'rgba(255,255,255,0.9)', fontWeight: '600' },
  unreadBadge: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 7,
    backgroundColor: VIOLET,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: VIOLET,
    shadowOpacity: 0.6,
    shadowRadius: 8,
    elevation: 4,
  },
  unreadText: { color: TEXT, fontSize: 12, fontWeight: '800' },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  emptyTitle: { color: TEXT, fontSize: 18, fontWeight: '700', marginBottom: 6 },
  emptySub: { color: MUTED, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  whisperCard: {
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 18,
    padding: 14,
    marginVertical: 6,
  },
  whisperTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  whisperBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  whisperBadge: { color: VIOLET_LIGHT, fontSize: 12, fontWeight: '700' },
  whisperBody: { color: TEXT, fontSize: 15, lineHeight: 21, marginBottom: 10 },
  whisperFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hiddenLabel: { color: '#34d399', fontSize: 12, fontWeight: '600' },
  whisperActions: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  whisperBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  whisperBtnText: { color: TEXT, fontSize: 12, fontWeight: '600' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: '#100c22',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: BORDER,
    maxHeight: '78%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: { color: TEXT, fontSize: 18, fontWeight: '700' },
  searchUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  searchUserAvatar: { width: 42, height: 42, borderRadius: 21 },
  searchUserFallback: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(124, 58, 237, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  composeTabs: {
    flexDirection: 'row',
    backgroundColor: SURFACE,
    borderRadius: 16,
    padding: 4,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: BORDER,
  },
  composeTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
  },
  composeTabActive: {
    backgroundColor: VIOLET,
  },
  composeTabText: { color: MUTED, fontSize: 13, fontWeight: '700' },
  memberChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(124, 58, 237, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.45)',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  memberChipText: { color: TEXT, fontSize: 12, fontWeight: '600' },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleActive: { backgroundColor: VIOLET, borderColor: VIOLET },
  createGroupBtn: {
    marginTop: 12,
    backgroundColor: VIOLET,
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: 'center',
  },
  createGroupBtnText: { color: TEXT, fontSize: 14, fontWeight: '700' },
})
