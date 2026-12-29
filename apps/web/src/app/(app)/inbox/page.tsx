'use client'
import { toast } from '@/components/common/ToastProvider'

import React, { useState, useEffect, useCallback, Suspense } from 'react'
import Image from 'next/image'
import { useSearchParams } from 'next/navigation'
import { Trash2, Share2, Shield, Check, Copy, Loader2, UserPlus, Search, X, Users, SquarePen, Lock, Phone, Video, PhoneIncoming, PhoneOutgoing, PhoneMissed, Archive, ArchiveRestore } from 'lucide-react'
import { formatCallDuration } from '@private-voices/shared'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import ChatDrawer from '@/components/messages/ChatDrawer'

type FilterTab = 'all' | 'calls' | 'unread' | 'whispers' | 'groups' | 'archived'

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

function InboxContent(): React.JSX.Element {
  const supabase = createSupabaseBrowserClient()
  const searchParams = useSearchParams()
  const queryConversationId = searchParams.get('c')

  const [filter, setFilter] = useState<FilterTab>('all')
  const [showComposeMenu, setShowComposeMenu] = useState(false)
  const [whispers, setWhispers] = useState<any[]>([])
  const [callLogs, setCallLogs] = useState<any[]>([])
  const [replyingWhisperId, setReplyingWhisperId] = useState<string | null>(null)
  const [whisperReplyText, setWhisperReplyText] = useState('')
  const [sendingWhisperReply, setSendingWhisperReply] = useState(false)
  const [whisperPaused, setWhisperPaused] = useState(false)
  const [togglingPause, setTogglingPause] = useState(false)
  const [conversations, setConversations] = useState<any[]>([])
  const [archivedIds, setArchivedIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [activeConversation, setActiveConversation] = useState<any | null>(null)

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('inbox:chat-active', { detail: { active: !!activeConversation } })
    )
    return () => {
      window.dispatchEvent(new CustomEvent('inbox:chat-active', { detail: { active: false } }))
    }
  }, [activeConversation])
  const [shareStatus, setShareStatus] = useState<{ [id: string]: 'copied' | 'shared' | 'error' | null }>({})
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({})

  // Inbox Conversations Search state
  const [inboxSearchQuery, setInboxSearchQuery] = useState('')
  const [isSearchActive, setIsSearchActive] = useState(false)
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const searchInputRef = React.useRef<HTMLInputElement | null>(null)

  // New Chat Modal state
  const [showNewChatModal, setShowNewChatModal] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [searching, setSearching] = useState(false)

  // New Group Chat Modal state
  const [showNewGroupModal, setShowNewGroupModal] = useState(false)
  const [newGroupTitle, setNewGroupTitle] = useState('')
  const [selectedGroupUsers, setSelectedGroupUsers] = useState<any[]>([])
  const [creatingGroup, setCreatingGroup] = useState(false)

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setCurrentUserId(data.user.id)
      }
    })
  }, [supabase])

  // Focus search input when search mode is opened
  useEffect(() => {
    if (isSearchActive) {
      setTimeout(() => {
        searchInputRef.current?.focus()
      }, 50)
    }
  }, [isSearchActive])

  // Handle typing in inbox search with debounce simulation for searching indicator
  const handleInboxSearchChange = (query: string) => {
    setInboxSearchQuery(query)
    setSearchError(null)
    if (query.trim()) {
      setSearchLoading(true)
      const timer = setTimeout(() => {
        setSearchLoading(false)
      }, 150)
      return () => clearTimeout(timer)
    } else {
      setSearchLoading(false)
    }
  }

  const handleClearInboxSearch = () => {
    setInboxSearchQuery('')
    setSearchLoading(false)
    setSearchError(null)
    searchInputRef.current?.focus()
  }

  const handleCloseInboxSearch = () => {
    setIsSearchActive(false)
    setInboxSearchQuery('')
    setSearchLoading(false)
    setSearchError(null)
  }

  const handleSearchUsers = async (query: string) => {
    setSearchQuery(query)
    if (!query.trim()) {
      setSearchResults([])
      return
    }
    setSearching(true)
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url')
        .neq('id', currentUserId || '')
        .or(`username.ilike.%${query.trim()}%,display_name.ilike.%${query.trim()}%`)
        .limit(10)

      if (!error && data) {
        setSearchResults(data)
      }
    } catch (err) {
      console.error('Error searching users for chat:', err)
    } finally {
      setSearching(false)
    }
  }

  const handleToggleSelectGroupUser = (user: any) => {
    setSelectedGroupUsers((prev) => {
      const exists = prev.some((u) => u.id === user.id)
      if (exists) {
        return prev.filter((u) => u.id !== user.id)
      } else {
        return [...prev, user]
      }
    })
  }

  const handleCreateGroup = async () => {
    if (!currentUserId || !newGroupTitle.trim() || selectedGroupUsers.length === 0) return
    setCreatingGroup(true)
    try {
      const memberIds = [currentUserId, ...selectedGroupUsers.map((u) => u.id)]
      
      // Try RPC first
      const { data: convId, error: rpcErr } = await supabase.rpc('create_group_conversation', {
        p_title: newGroupTitle.trim(),
        p_member_ids: memberIds,
      })

      let finalConvId = convId

      if (rpcErr || !finalConvId) {
        // Fallback: direct insert
        const { data: newConv, error: convErr } = await supabase
          .from('conversations')
          .insert({
            is_group: true,
            title: newGroupTitle.trim(),
            created_by: currentUserId,
            last_message: 'Group created',
            last_message_at: new Date().toISOString(),
          })
          .select()
          .single()

        if (convErr || !newConv) {
          throw convErr || new Error('Failed to create group conversation')
        }

        finalConvId = newConv.id

        // Add creator as admin
        await supabase.from('conversation_members').insert({
          conversation_id: finalConvId,
          user_id: currentUserId,
          role: 'admin',
        })

        // Add members
        const memberRows = selectedGroupUsers.map((u) => ({
          conversation_id: finalConvId,
          user_id: u.id,
          role: 'member',
        }))
        await supabase.from('conversation_members').insert(memberRows)
      }

      // Close modal and reset state
      setShowNewGroupModal(false)
      const groupName = newGroupTitle.trim()
      setNewGroupTitle('')
      setSelectedGroupUsers([])
      setSearchQuery('')
      setSearchResults([])

      // Open new group chat drawer
      setActiveConversation({
        id: finalConvId,
        isGroup: true,
        title: groupName,
        partner: {
          id: 'group',
          username: 'group',
          displayName: groupName,
          avatarUrl: null,
        },
      })

      fetchInboxData()
    } catch (err: any) {
      console.error('Error creating group chat:', err)
      toast(err.message || 'Could not create group')
    } finally {
      setCreatingGroup(false)
    }
  }

  const handleStartNewChat = async (targetUser: any) => {
    let resolvedUserId = currentUserId
    if (!resolvedUserId) {
      const { data: authData } = await supabase.auth.getUser()
      resolvedUserId = authData.user?.id || null
    }

    if (!resolvedUserId) {
      toast('Please log in to start a chat.')
      return
    }

    setShowNewChatModal(false)
    setSearchQuery('')
    setSearchResults([])

    // Check if conversation already exists between resolvedUserId and targetUser.id
    const userA = resolvedUserId < targetUser.id ? resolvedUserId : targetUser.id
    const userB = resolvedUserId < targetUser.id ? targetUser.id : resolvedUserId

    try {
      // 1. Look for existing conversation (either order)
      const { data: existingConv } = await supabase
        .from('conversations')
        .select('*')
        .or(`and(user_a_id.eq.${userA},user_b_id.eq.${userB}),and(user_a_id.eq.${userB},user_b_id.eq.${userA})`)
        .maybeSingle()

      if (existingConv) {
        setActiveConversation({
          id: existingConv.id,
          partner: {
            id: targetUser.id,
            username: targetUser.username,
            displayName: targetUser.display_name,
            avatarUrl: targetUser.avatar_url,
          },
        })
        return
      }

      // 2. Insert new conversation
      const { data: newConv, error } = await supabase
        .from('conversations')
        .insert({
          user_a_id: userA,
          user_b_id: userB,
          last_message: 'Started a new conversation',
          last_message_at: new Date().toISOString(),
        })
        .select()
        .maybeSingle()

      if (newConv) {
        setActiveConversation({
          id: newConv.id,
          partner: {
            id: targetUser.id,
            username: targetUser.username,
            displayName: targetUser.display_name,
            avatarUrl: targetUser.avatar_url,
          },
        })
        fetchInboxData()
      } else if (error) {
        console.error('Error creating conversation:', error)
        // If it was a duplicate key error, fetch it directly
        const { data: retryConv } = await supabase
          .from('conversations')
          .select('*')
          .or(`and(user_a_id.eq.${userA},user_b_id.eq.${userB}),and(user_a_id.eq.${userB},user_b_id.eq.${userA})`)
          .maybeSingle()

        if (retryConv) {
          setActiveConversation({
            id: retryConv.id,
            partner: {
              id: targetUser.id,
              username: targetUser.username,
              displayName: targetUser.display_name,
              avatarUrl: targetUser.avatar_url,
            },
          })
        } else {
          toast(`Could not start chat: ${error.message}`)
        }
      }
    } catch (err: any) {
      console.error('Failed to start chat:', err)
      toast(err.message || 'Could not start chat')
    }
  }

  const fetchInboxData = useCallback(async () => {
    let resolvedUserId = currentUserId
    if (!resolvedUserId) {
      const { data: authData } = await supabase.auth.getUser()
      resolvedUserId = authData.user?.id || null
      if (resolvedUserId && !currentUserId) {
        setCurrentUserId(resolvedUserId)
      }
    }

    if (!resolvedUserId) {
      setLoading(false)
      return
    }

    setLoading(true)

    try {
      // Fetch whispers and conversations (1-on-1 + group) together so all filter tabs are instant
      const { data: whisperData } = await supabase
        .from('whispers')
        .select('*')
        .eq('recipient_id', resolvedUserId)
        .order('created_at', { ascending: false })

      setWhispers(whisperData ?? [])

      const { data: privRow } = await supabase
        .from('privacy_settings')
        .select('whisper_visibility')
        .eq('user_id', resolvedUserId)
        .maybeSingle()
      setWhisperPaused(privRow?.whisper_visibility === 'nobody')

      {
        // 1. Fetch conversations where user is user_a or user_b (1-on-1)
        // Try joined query first
        let directList: any[] = []
        const { data: directData, error: directErr } = await supabase
          .from('conversations')
          .select(`
            *,
            user_a:profiles!conversations_user_a_id_fkey(id, username, display_name, avatar_url),
            user_b:profiles!conversations_user_b_id_fkey(id, username, display_name, avatar_url)
          `)
          .or(`user_a_id.eq.${resolvedUserId},user_b_id.eq.${resolvedUserId}`)
          .order('last_message_at', { ascending: false })

        if (!directErr && directData) {
          directList = directData.filter((c: any) => !c.is_group)
        } else {
          console.warn('Direct conversations joined query fallback:', directErr?.message)
          // Fallback: fetch raw conversations without strict FK join, then manually resolve profiles
          const { data: rawConvs, error: rawErr } = await supabase
            .from('conversations')
            .select('*')
            .or(`user_a_id.eq.${resolvedUserId},user_b_id.eq.${resolvedUserId}`)
            .order('last_message_at', { ascending: false })

          if (rawErr) {
            console.error('Error fetching raw conversations:', rawErr)
          }

          if (rawConvs && rawConvs.length > 0) {
            const raw1on1 = rawConvs.filter((c: any) => !c.is_group)
            const partnerIds = Array.from(
              new Set(
                raw1on1.map((c: any) => (c.user_a_id === resolvedUserId ? c.user_b_id : c.user_a_id)).filter(Boolean)
              )
            )

            let partnerProfilesMap: Record<string, any> = {}
            if (partnerIds.length > 0) {
              const { data: profileRows } = await supabase
                .from('profiles')
                .select('id, username, display_name, avatar_url')
                .in('id', partnerIds)

              for (const p of profileRows || []) {
                partnerProfilesMap[p.id] = p
              }
            }

            directList = raw1on1.map((c: any) => {
              const isUserA = c.user_a_id === resolvedUserId
              const partnerProfile = partnerProfilesMap[isUserA ? c.user_b_id : c.user_a_id] || null
              return {
                ...c,
                user_a: isUserA ? null : partnerProfile,
                user_b: isUserA ? partnerProfile : null,
              }
            })
          }
        }

        // 2. Fetch group conversations user is a member of
        let groupConvs: any[] = []
        try {
          const { data: memberRows } = await supabase
            .from('conversation_members')
            .select('conversation_id')
            .eq('user_id', resolvedUserId)

          if (memberRows && memberRows.length > 0) {
            const groupIds = memberRows.map((r: any) => r.conversation_id)
            const { data: groupData } = await supabase
              .from('conversations')
              .select('*')
              .in('id', groupIds)
              .eq('is_group', true)
              .order('last_message_at', { ascending: false })

            groupConvs = groupData || []
          }
        } catch (groupErr) {
          console.warn('Group conversations query notice:', groupErr)
        }

        // Merge and sort all conversations
        const convs = [...groupConvs, ...directList].sort(
          (a, b) => new Date(b.last_message_at || 0).getTime() - new Date(a.last_message_at || 0).getTime()
        )
        setConversations(convs)

        // Count unread messages per conversation
        if (convs.length > 0) {
          const convIds = convs.map((c: any) => c.id)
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
        }

        // Fetch recent DM call logs (WhatsApp-style Calls inside DM)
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

        // If URL has ?c=conversation_id, open it immediately
        if (queryConversationId && !activeConversation) {
          const matched = convs.find((c: any) => c.id === queryConversationId)
          if (matched && matched.is_group) {
            setActiveConversation({
              id: matched.id,
              isGroup: true,
              title: matched.title || 'Group Chat',
              partner: { id: 'group', username: 'group', displayName: matched.title || 'Group Chat', avatarUrl: matched.avatar_url || null },
            })
          } else if (matched) {
            const partner = matched.user_a?.id === currentUserId ? matched.user_b : matched.user_a
            if (partner) {
              setActiveConversation({
                id: matched.id,
                partner: {
                  id: partner.id,
                  username: partner.username,
                  displayName: partner.display_name,
                  avatarUrl: partner.avatar_url,
                },
              })
            }
          }
        }
      }
    } catch (err) {
      console.error('Error fetching inbox:', err)
    } finally {
      setLoading(false)
    }
  }, [supabase, currentUserId, queryConversationId, activeConversation])

  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set())

  useEffect(() => {
    fetchInboxData()

    if (!currentUserId) return

    // Presence channel for online badges across conversation list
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

    // Realtime listener for incoming messages to update conversation previews & unread badges
    const channel = supabase
      .channel('public:inbox_messages')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        () => {
          // If a new message arrived in any of our conversations, update conversation list
          fetchInboxData()
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'whispers' },
        (payload) => {
          if (payload.new?.recipient_id === currentUserId) {
            fetchInboxData()
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'dm_call_logs' },
        (payload) => {
          if (
            payload.new?.caller_id === currentUserId ||
            payload.new?.receiver_id === currentUserId
          ) {
            fetchInboxData()
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(presenceChannel)
      supabase.removeChannel(channel)
    }
  }, [fetchInboxData, supabase, currentUserId])

  async function handleDeleteWhisper(whisperId: string) {
    if (!confirm('Delete this anonymous whisper?')) return
    const { error } = await supabase.from('whispers').delete().eq('id', whisperId)
    if (!error) {
      setWhispers((prev) => prev.filter((w) => w.id !== whisperId))
    }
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

  async function handleApproveWhisper(whisperId: string) {
    const { error } = await supabase
      .from('whispers')
      .update({ is_approved: true, is_read: true })
      .eq('id', whisperId)
    if (!error) {
      setWhispers((prev) => prev.map((w) => (w.id === whisperId ? { ...w, is_approved: true } : w)))
    }
  }

  async function handleReportWhisper(whisper: any) {
    if (!currentUserId) return
    if (!confirm('Report this anonymous Whisper for harassment, threats, or abuse?')) return
    await supabase.from('content_reports').insert({
      reporter_id: currentUserId,
      target_type: 'whisper',
      target_id: whisper.id,
      reason: 'Anonymous Whisper Harassment / Abuse',
      details: whisper.content?.slice(0, 300) || null,
      status: 'pending',
    })
    toast('Thank you. Our moderation team will review this Whisper.')
  }

  async function handleSilentBlockWhisper(whisper: any) {
    if (!confirm('Silently block this sender and remove the whisper? Their identity stays hidden.')) return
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
    const textToShare = `Anonymous Whisper:\n"${whisper.content}"\n\nâ€” via Private Voices`

    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Anonymous Whisper',
          text: textToShare,
        })
        setShareStatus((prev) => ({ ...prev, [whisper.id]: 'shared' }))
      } else {
        await navigator.clipboard.writeText(textToShare)
        setShareStatus((prev) => ({ ...prev, [whisper.id]: 'copied' }))
      }
    } catch {
      try {
        await navigator.clipboard.writeText(textToShare)
        setShareStatus((prev) => ({ ...prev, [whisper.id]: 'copied' }))
      } catch {
        setShareStatus((prev) => ({ ...prev, [whisper.id]: 'error' }))
      }
    }

    setTimeout(() => {
      setShareStatus((prev) => ({ ...prev, [whisper.id]: null }))
    }, 3000)
  }

  useEffect(() => {
    if (!currentUserId) return
    const storageKey = `pv_archived_convs_${currentUserId}`
    try {
      const cached = localStorage.getItem(storageKey)
      if (cached) setArchivedIds(new Set(JSON.parse(cached)))
    } catch {}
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
          try { localStorage.setItem(storageKey, JSON.stringify(Array.from(next))) } catch {}
        }
      })
      .catch(() => {})
  }, [currentUserId, supabase])

  async function handleToggleArchiveConversation(e: React.MouseEvent, convId: string) {
    e.stopPropagation()
    if (!currentUserId) return
    const wasArchived = archivedIds.has(convId)
    const next = new Set(archivedIds)
    if (wasArchived) next.delete(convId)
    else next.add(convId)
    setArchivedIds(next)
    try { localStorage.setItem(`pv_archived_convs_${currentUserId}`, JSON.stringify(Array.from(next))) } catch {}
    toast(wasArchived ? 'Conversation unarchived.' : 'Conversation archived.')
    try {
      if (wasArchived) {
        await supabase.from('conversation_archives').delete().eq('user_id', currentUserId).eq('conversation_id', convId)
      } else {
        await supabase.from('conversation_archives').upsert({ user_id: currentUserId, conversation_id: convId })
      }
    } catch {}
  }

  const q = inboxSearchQuery.trim().toLowerCase().replace(/^@/, '')
  const filteredConversations = conversations.filter((conv) => {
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

  const filteredWhispers = q
    ? whispers.filter((w) => (w.content || '').toLowerCase().includes(q))
    : whispers

  const filterChips: Array<{ id: FilterTab; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'calls', label: 'Calls' },
    { id: 'unread', label: 'Unread' },
    { id: 'whispers', label: 'Whispers' },
    { id: 'groups', label: 'Groups' },
    { id: 'archived', label: archivedIds.size > 0 ? `Archived (${archivedIds.size})` : 'Archived' },
  ]

  return (
    <div className="min-h-screen bg-[#05030f] text-white relative overflow-hidden pb-24 md:pb-10">
      {/* Ambient cosmos glows */}
      <div className="pointer-events-none absolute -top-28 -right-36 w-[380px] h-[380px] rounded-full bg-violet-700/20 blur-3xl" />
      <div className="pointer-events-none absolute bottom-12 -left-40 w-[380px] h-[380px] rounded-full bg-indigo-700/20 blur-3xl" />

      <div className="relative z-10 max-w-2xl mx-auto px-4 pt-5 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-extrabold tracking-tight">Messages</h1>
          <div className="relative">
            <button
              onClick={() => setShowComposeMenu((v) => !v)}
              className="p-2 rounded-full hover:bg-white/10 transition-colors"
              aria-label="New message"
              title="New message"
            >
              <SquarePen size={22} />
            </button>
            {showComposeMenu && (
              <div className="absolute right-0 top-full mt-2 w-48 rounded-2xl bg-[#100c22] border border-white/10 shadow-2xl p-1.5 z-40">
                <button
                  onClick={() => {
                    setShowComposeMenu(false)
                    setShowNewChatModal(true)
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-white/5 flex items-center gap-2.5 text-sm"
                >
                  <UserPlus size={15} className="text-violet-400" /> New Message
                </button>
                <button
                  onClick={() => {
                    setShowComposeMenu(false)
                    setShowNewGroupModal(true)
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-white/5 flex items-center gap-2.5 text-sm"
                >
                  <Users size={15} className="text-violet-400" /> New Group
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Search bar */}
        <div className="flex items-center gap-2.5 px-4 h-11 rounded-full bg-white/[0.06] border border-white/10 focus-within:border-violet-500/60 transition-colors">
          <Search size={17} className="text-white/50 shrink-0" />
          <input
            ref={searchInputRef}
            type="text"
            value={inboxSearchQuery}
            onChange={(e) => handleInboxSearchChange(e.target.value)}
            placeholder="Search messages or people..."
            className="flex-1 bg-transparent text-[15px] text-white placeholder-white/50 focus:outline-none"
          />
          {inboxSearchQuery && (
            <button onClick={handleClearInboxSearch} className="text-white/50 hover:text-white">
              <X size={15} />
            </button>
          )}
        </div>

        {/* Filter pills */}
        <div className="flex items-center gap-2.5 overflow-x-auto pb-1 no-scrollbar">
          {filterChips.map((c) => {
            const active = filter === c.id
            return (
              <button
                key={c.id}
                onClick={() => setFilter(c.id)}
                className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-all shrink-0 ${
                  active
                    ? 'bg-violet-600 text-white shadow-[0_0_16px_rgba(124,58,237,0.45)]'
                    : 'bg-white/[0.06] border border-white/10 text-white/80 hover:bg-white/10'
                }`}
              >
                {c.label}
              </button>
            )
          })}
        </div>

        {/* List */}
        {loading ? (
          <div className="py-16 text-center text-white/50">
            <Loader2 size={24} className="animate-spin text-violet-400 mx-auto mb-2" />
            <p className="text-sm">Loading messages...</p>
          </div>
        ) : filter === 'calls' ? (
          callLogs.length === 0 ? (
            <div className="rounded-3xl bg-white/[0.04] border border-white/10 p-10 text-center">
              <Phone size={28} className="text-violet-400 mx-auto mb-2 opacity-80" />
              <p className="font-bold text-white">No recent calls</p>
              <p className="text-xs text-white/55 mt-1">
                Voice and video calls from your chats will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {callLogs
                .filter((log) => {
                  if (!q) return true
                  const name = (log.partnerProfile?.display_name || log.partnerProfile?.username || '').toLowerCase()
                  return name.includes(q)
                })
                .map((log) => {
                  const isOutgoing = log.caller_id === currentUserId
                  const isMissed = log.status === 'missed' || log.status === 'declined' || log.status === 'no_answer'
                  const partnerProf = log.partnerProfile
                  const title = partnerProf?.display_name || partnerProf?.username || 'User'
                  const avatarUrl = partnerProf?.avatar_url
                  const openCallChat = () => {
                    if (!log.conversation_id) return
                    setActiveConversation({
                      id: log.conversation_id,
                      isGroup: false,
                      partner: {
                        id: partnerProf?.id || (isOutgoing ? log.receiver_id : log.caller_id),
                        username: partnerProf?.username || 'user',
                        displayName: title,
                        avatarUrl,
                      },
                    })
                  }
                  return (
                    <div
                      key={log.id}
                      onClick={openCallChat}
                      className="flex items-center gap-3.5 py-3 px-2 rounded-2xl hover:bg-white/[0.04] transition-colors cursor-pointer"
                    >
                      <div className="w-12 h-12 rounded-full overflow-hidden bg-gradient-to-tr from-violet-600 to-indigo-500 flex items-center justify-center text-white font-bold shrink-0">
                        {avatarUrl ? (
                          <Image src={avatarUrl} alt={title} width={48} height={48} className="w-full h-full object-cover" />
                        ) : (
                          title[0]?.toUpperCase()
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`font-bold text-[15px] truncate ${isMissed && !isOutgoing ? 'text-rose-400' : 'text-white'}`}>
                            {title}
                          </span>
                          <span className="text-xs text-white/50 shrink-0">
                            {formatCompactTime(log.created_at)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-white/60 mt-0.5">
                          {isMissed && !isOutgoing ? (
                            <PhoneMissed size={13} className="text-rose-400 shrink-0" />
                          ) : isOutgoing ? (
                            <PhoneOutgoing size={13} className="text-emerald-400 shrink-0" />
                          ) : (
                            <PhoneIncoming size={13} className="text-violet-400 shrink-0" />
                          )}
                          <span className="truncate">
                            {isMissed && !isOutgoing ? 'Missed' : isOutgoing ? 'Outgoing' : 'Incoming'}{' '}
                            {log.call_type === 'video' ? 'video' : 'voice'} call
                            {log.duration_seconds > 0 ? ` • ${formatCallDuration(log.duration_seconds)}` : ''}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          openCallChat()
                        }}
                        className="p-2.5 rounded-full bg-white/[0.06] hover:bg-violet-600/30 text-violet-300 transition-colors shrink-0"
                        title="Open chat & call"
                      >
                        {log.call_type === 'video' ? <Video size={17} /> : <Phone size={17} />}
                      </button>
                    </div>
                  )
                })}
            </div>
          )
        ) : filter === 'whispers' ? (
          <div className="space-y-3 pt-1">
            {/* Anonymous Inbox Pause Control */}
            <div className="flex items-center justify-between rounded-2xl bg-white/[0.05] border border-white/10 px-4 py-3">
              <div className="text-xs">
                <div className="font-bold text-white">
                  {whisperPaused ? 'Anonymous Inbox Paused' : 'Anonymous Inbox Active'}
                </div>
                <div className="text-white/55">
                  {whisperPaused
                    ? 'New Whispers are temporarily blocked.'
                    : 'Anyone can send you Whispers via your link.'}
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleWhisperPause}
                disabled={togglingPause}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                  whisperPaused
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 hover:bg-emerald-500/30'
                    : 'bg-amber-500/20 text-amber-200 border border-amber-400/30 hover:bg-amber-500/30'
                }`}
              >
                {togglingPause ? 'Saving...' : whisperPaused ? 'Resume Whispers' : 'Pause Whispers'}
              </button>
            </div>

            {filteredWhispers.length === 0 ? (
              <div className="py-16 text-center">
                <p className="text-lg font-bold">No whispers yet</p>
                <p className="text-sm text-white/55 mt-1">
                  Share your profile link to receive anonymous whispers.
                </p>
              </div>
            ) : (
              filteredWhispers.map((w) => (
                <div
                  key={w.id}
                  className="rounded-2xl bg-white/[0.06] border border-white/10 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-violet-300 font-semibold">
                      <Lock size={13} /> Anonymous Whisper
                      {w.is_approved === false && (
                        <span className="ml-1.5 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 text-[10px]">
                          Needs Approval
                        </span>
                      )}
                    </span>
                    <span className="text-white/50">{formatCompactTime(w.created_at)}</span>
                  </div>
                  <p className="text-[15px] text-white/95 leading-relaxed">&ldquo;{w.content}&rdquo;</p>
                  {w.reply_content && (
                    <div className="rounded-xl bg-violet-500/15 border border-violet-400/25 p-3 text-xs text-violet-100 space-y-1">
                      <div className="font-semibold text-violet-300">Your Anonymous Thread Reply</div>
                      <p className="leading-relaxed">{w.reply_content}</p>
                    </div>
                  )}
                  {replyingWhisperId === w.id && (
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={whisperReplyText}
                        onChange={(e) => setWhisperReplyText(e.target.value)}
                        placeholder="Reply to this anonymous Whisper..."
                        className="flex-1 bg-black/40 border border-white/15 rounded-xl px-3 py-1.5 text-xs text-white placeholder-white/40 outline-none focus:border-violet-400"
                      />
                      <button
                        type="button"
                        onClick={() => handleReplyToWhisper(w.id)}
                        disabled={sendingWhisperReply || !whisperReplyText.trim()}
                        className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-xs font-semibold text-white"
                      >
                        {sendingWhisperReply ? 'Sending...' : 'Send'}
                      </button>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-1">
                    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-medium">
                      <Shield size={13} /> Sender hidden
                    </span>
                    <div className="flex items-center gap-2">
                      {w.is_approved === false && (
                        <button
                          type="button"
                          onClick={() => handleApproveWhisper(w.id)}
                          className="text-xs px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30 font-semibold"
                        >
                          Approve
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingWhisperId(replyingWhisperId === w.id ? null : w.id)
                          setWhisperReplyText(w.reply_content || '')
                        }}
                        className="text-xs px-3 py-1 rounded-full bg-violet-500/20 text-violet-200 hover:bg-violet-500/30"
                      >
                        {w.reply_content ? 'Edit Reply' : 'Reply'}
                      </button>
                      <button
                        onClick={() => handleShareWhisper(w)}
                        className="inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full bg-white/10 hover:bg-white/15"
                      >
                        {shareStatus[w.id] === 'copied' ? <Check size={13} /> : <Share2 size={13} />}
                        {shareStatus[w.id] === 'copied' ? 'Copied' : 'Share'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReportWhisper(w)}
                        className="text-xs px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                        title="Report abusive Whisper"
                      >
                        Report
                      </button>
                      <button
                        onClick={() => handleSilentBlockWhisper(w)}
                        className="text-xs px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
                        title="Silently block sender & delete"
                      >
                        Silent Block
                      </button>
                      <button
                        onClick={() => handleDeleteWhisper(w.id)}
                        className="text-white/45 hover:text-rose-400"
                        title="Delete whisper"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : filteredConversations.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-lg font-bold">
              {filter === 'unread'
                ? 'All caught up'
                : filter === 'groups'
                ? 'No group chats yet'
                : 'No messages yet'}
            </p>
            <p className="text-sm text-white/55 mt-1">
              {inboxSearchQuery.trim()
                ? `No conversations match "${inboxSearchQuery}".`
                : 'Tap the compose button above to start a private conversation.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.04]">
            {filteredConversations.map((conv) => {
              const isGroup = !!conv.is_group
              const partner = conv.user_a?.id === currentUserId ? conv.user_b : conv.user_a
              const unread = unreadCounts[conv.id] || 0
              const title = isGroup
                ? conv.title || 'Group Chat'
                : partner?.display_name || partner?.username || 'Private User'
              const avatar = isGroup ? conv.avatar_url : partner?.avatar_url
              const isOnline = !isGroup && partner?.id ? onlineUsers.has(partner.id) : false
              const lastMsg = conv.last_message || 'Tap to start chatting'
              const isVoice = /voice note|audio clip|ðŸŽ¤/i.test(lastMsg)
              const isEncrypted = /encrypted/i.test(lastMsg)

              return (
                <div
                  key={conv.id}
                  onClick={() =>
                    isGroup
                      ? setActiveConversation({
                          id: conv.id,
                          isGroup: true,
                          title,
                          partner: { id: 'group', username: 'group', displayName: title, avatarUrl: avatar || null },
                        })
                      : setActiveConversation({
                          id: conv.id,
                          partner: {
                            id: partner?.id || '',
                            username: partner?.username || 'user',
                            displayName: partner?.display_name || partner?.username || 'Private User',
                            avatarUrl: partner?.avatar_url || null,
                          },
                        })
                  }
                  className="flex items-center gap-3.5 py-3.5 px-1 cursor-pointer hover:bg-white/[0.03] rounded-2xl transition-colors"
                >
                  {/* Avatar */}
                  <div className="relative shrink-0">
                    {isGroup && !avatar ? (
                      <div className="w-13 h-13 w-[52px] h-[52px] rounded-full bg-violet-600/20 border border-violet-400/30 flex items-center justify-center">
                        <Users size={22} className="text-violet-300" />
                      </div>
                    ) : avatar ? (
                      <Image
                        src={avatar}
                        alt={title}
                        width={52}
                        height={52}
                        className="w-[52px] h-[52px] rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-[52px] h-[52px] rounded-full bg-violet-600/25 border border-violet-400/30 flex items-center justify-center font-bold text-lg text-white">
                        {title.charAt(0).toUpperCase()}
                      </div>
                    )}
                    {isOnline && (
                      <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-[#05030f]" />
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[15px] text-white truncate">{title}</span>
                      <span className="text-xs text-white/50 shrink-0">
                        {formatCompactTime(conv.last_message_at || conv.created_at)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        {isVoice && (
                          <svg width="16" height="14" viewBox="0 0 20 16" className="text-violet-400 shrink-0" fill="currentColor">
                            <rect x="1" y="5" width="2" height="6" rx="1" />
                            <rect x="5" y="2.5" width="2" height="11" rx="1" />
                            <rect x="9" y="0.5" width="2" height="15" rx="1" />
                            <rect x="13" y="3" width="2" height="10" rx="1" />
                            <rect x="17" y="5.5" width="2" height="5" rx="1" />
                          </svg>
                        )}
                        {isEncrypted && !isVoice && <Lock size={12} className="text-white/50 shrink-0" />}
                        <p
                          className={`text-sm truncate ${
                            unread > 0 ? 'text-white/90 font-semibold' : 'text-white/55'
                          }`}
                        >
                          {lastMsg}
                        </p>
                      </div>
                      {unread > 0 && (
                        <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-violet-600 text-white text-xs font-extrabold flex items-center justify-center shadow-[0_0_12px_rgba(124,58,237,0.6)] shrink-0">
                          {unread > 99 ? '99+' : unread}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => handleToggleArchiveConversation(e, conv.id)}
                        title={archivedIds.has(conv.id) ? 'Unarchive conversation' : 'Archive conversation'}
                        className="p-1.5 rounded-full text-white/40 hover:text-violet-300 hover:bg-white/10 transition-colors shrink-0"
                      >
                        {archivedIds.has(conv.id) ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
      {/* Active Chat Drawer */}
      {activeConversation && currentUserId && (
        <ChatDrawer
          conversationId={activeConversation.id}
          partner={activeConversation.partner}
          isGroup={activeConversation.isGroup}
          groupTitle={activeConversation.title}
          currentUserId={currentUserId}
          onClose={() => setActiveConversation(null)}
        />
      )}

      {/* New Chat User Search Modal */}
      {showNewChatModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                <UserPlus size={18} className="text-brand-600" />
                <span>Start a New Chat</span>
              </h3>
              <button
                onClick={() => setShowNewChatModal(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="relative">
              <Search size={16} className="absolute left-3 top-3 text-gray-400" />
              <input
                type="text"
                placeholder="Search by username or name..."
                value={searchQuery}
                onChange={(e) => handleSearchUsers(e.target.value)}
                autoFocus
                className="w-full pl-9 pr-4 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white transition-all"
              />
            </div>

            <div className="max-h-64 overflow-y-auto space-y-1 divide-y divide-gray-50">
              {searching ? (
                <div className="py-8 text-center text-gray-400">
                  <Loader2 size={20} className="animate-spin text-brand-600 mx-auto mb-1" />
                  <span className="text-xs">Searching users...</span>
                </div>
              ) : searchResults.length === 0 ? (
                <div className="py-8 text-center text-gray-400 text-xs">
                  {searchQuery.trim()
                    ? 'No users found matching query.'
                    : 'Type a username or display name to search.'}
                </div>
              ) : (
                searchResults.map((user) => (
                  <div
                    key={user.id}
                    onClick={() => handleStartNewChat(user)}
                    className="p-3 flex items-center justify-between hover:bg-brand-50/50 rounded-xl transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-brand-100 flex items-center justify-center font-bold text-brand-600 overflow-hidden">
                        {user.avatar_url ? (
                          <Image
                            src={user.avatar_url}
                            alt={user.display_name || user.username}
                            width={40}
                            height={40}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          (user.display_name || user.username).charAt(0).toUpperCase()
                        )}
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-gray-900 group-hover:text-brand-600 transition-colors">
                          {user.display_name || user.username}
                        </h4>
                        <p className="text-xs text-gray-400">@{user.username}</p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-brand-600 bg-brand-50 group-hover:bg-brand-600 group-hover:text-white px-3 py-1 rounded-full transition-colors">
                      Chat
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* New Group Modal */}
      {showNewGroupModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                <Users size={18} className="text-brand-600" />
                <span>Create Group Chat</span>
              </h3>
              <button
                onClick={() => {
                  setShowNewGroupModal(false)
                  setNewGroupTitle('')
                  setSelectedGroupUsers([])
                  setSearchQuery('')
                  setSearchResults([])
                }}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Group Name Input */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Group Name
              </label>
              <input
                type="text"
                placeholder="e.g. Campus Study Group, Weekend Trip..."
                value={newGroupTitle}
                onChange={(e) => setNewGroupTitle(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white transition-all text-gray-900 placeholder-gray-400"
              />
            </div>

            {/* Selected Members Chips */}
            {selectedGroupUsers.length > 0 && (
              <div>
                <label className="block text-[11px] font-semibold text-gray-500 mb-1.5">
                  Selected Members ({selectedGroupUsers.length})
                </label>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1.5 bg-gray-50 rounded-xl border border-gray-100">
                  {selectedGroupUsers.map((user) => (
                    <span
                      key={user.id}
                      className="inline-flex items-center gap-1.5 bg-brand-50 border border-brand-200 text-brand-700 text-xs px-2.5 py-1 rounded-full font-medium"
                    >
                      <span>{user.display_name || user.username}</span>
                      <button
                        type="button"
                        onClick={() => handleToggleSelectGroupUser(user)}
                        className="text-brand-500 hover:text-brand-800"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* User Search Input */}
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-gray-700">
                Add Participants
              </label>
              <div className="relative">
                <Search size={16} className="absolute left-3 top-3 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search members by username or name..."
                  value={searchQuery}
                  onChange={(e) => handleSearchUsers(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white transition-all"
                />
              </div>
            </div>

            {/* Search Results */}
            <div className="max-h-48 overflow-y-auto space-y-1 divide-y divide-gray-50 border border-gray-100 rounded-xl p-1 bg-white">
              {searching ? (
                <div className="py-6 text-center text-gray-400">
                  <Loader2 size={18} className="animate-spin text-brand-600 mx-auto mb-1" />
                  <span className="text-xs">Searching users...</span>
                </div>
              ) : searchResults.length === 0 ? (
                <div className="py-6 text-center text-gray-400 text-xs">
                  {searchQuery.trim()
                    ? 'No users found matching query.'
                    : 'Search users to add them to your group.'}
                </div>
              ) : (
                searchResults.map((user) => {
                  const isSelected = selectedGroupUsers.some((u) => u.id === user.id)
                  return (
                    <div
                      key={user.id}
                      onClick={() => handleToggleSelectGroupUser(user)}
                      className={`p-2.5 flex items-center justify-between rounded-lg transition-colors cursor-pointer ${
                        isSelected ? 'bg-brand-50/70 border border-brand-200' : 'hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-brand-100 flex items-center justify-center font-bold text-brand-600 overflow-hidden text-xs">
                          {user.avatar_url ? (
                            <Image
                              src={user.avatar_url}
                              alt={user.display_name || user.username}
                              width={32}
                              height={32}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            (user.display_name || user.username).charAt(0).toUpperCase()
                          )}
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-gray-900">
                            {user.display_name || user.username}
                          </h4>
                          <p className="text-[10px] text-gray-400">@{user.username}</p>
                        </div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center transition-colors ${
                          isSelected
                            ? 'bg-brand-600 text-white'
                            : 'border border-gray-300 bg-white'
                        }`}
                      >
                        {isSelected && <Check size={12} />}
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            {/* Modal Actions */}
            <div className="pt-2 flex items-center justify-end gap-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => {
                  setShowNewGroupModal(false)
                  setNewGroupTitle('')
                  setSelectedGroupUsers([])
                }}
                className="btn-secondary text-xs py-2 px-3.5"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateGroup}
                disabled={creatingGroup || !newGroupTitle.trim() || selectedGroupUsers.length === 0}
                className="btn-primary text-xs py-2 px-4 flex items-center gap-1.5 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {creatingGroup ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Creating Group...</span>
                  </>
                ) : (
                  <>
                    <Users size={14} />
                    <span>Create Group ({selectedGroupUsers.length + 1})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function InboxPage(): React.JSX.Element {
  return (
    <Suspense
      fallback={
        <div className="card p-12 text-center text-gray-400 max-w-2xl mx-auto">
          <Loader2 size={24} className="animate-spin text-brand-600 mx-auto mb-2" />
          <p className="text-sm">Loading inbox...</p>
        </div>
      }
    >
      <InboxContent />
    </Suspense>
  )
}
