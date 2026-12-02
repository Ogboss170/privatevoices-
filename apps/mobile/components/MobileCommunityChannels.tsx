import React, { useState, useEffect, useRef } from 'react'
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native'
import { Hash, Bell, Send, Plus, Users, Sparkles } from 'lucide-react-native'
import { supabase } from '../lib/supabase'
import { colors } from '../constants/colors'
import { useTheme } from '../context/ThemeContext'
import { MobileGuestAuthBottomSheet } from './MobileGuestAuthBottomSheet'

interface Channel {
  id: string
  community_id: string
  name: string
  slug: string
  description?: string
  type: 'text' | 'announcement' | 'voice'
  is_default: boolean
}

interface ChannelMessage {
  id: string
  channel_id: string
  content: string
  sender_id: string
  created_at: string
  sender?: {
    id: string
    username: string
    display_name?: string
    avatar_url?: string
  }
}

interface MobileCommunityChannelsProps {
  communityId: string
  currentUserId?: string | null
  userRole?: 'owner' | 'moderator' | 'vip' | 'contributor' | 'member' | null
  isMember?: boolean
}

export function MobileCommunityChannels({
  communityId,
  currentUserId,
  userRole,
  isMember = false,
}: MobileCommunityChannelsProps) {
  const { colors: themeColors, isDark } = useTheme()
  const [channels, setChannels] = useState<Channel[]>([])
  const [activeChannel, setActiveChannel] = useState<Channel | null>(null)
  const [messages, setMessages] = useState<ChannelMessage[]>([])
  const [inputText, setInputText] = useState('')
  const [loadingChannels, setLoadingChannels] = useState(true)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [sending, setSending] = useState(false)
  const [guestAuthOpen, setGuestAuthOpen] = useState(false)

  const flatListRef = useRef<FlatList>(null)
  const isOwnerOrMod = userRole === 'owner' || userRole === 'moderator'

  // 1. Fetch channels
  useEffect(() => {
    async function loadChannels() {
      setLoadingChannels(true)
      const { data } = await supabase
        .from('community_channels')
        .select('*')
        .eq('community_id', communityId)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: true })

      if (data && data.length > 0) {
        setChannels(data)
        setActiveChannel(data[0])
      } else {
        const fallbacks: Channel[] = [
          {
            id: 'mob-general',
            community_id: communityId,
            name: 'general',
            slug: 'general',
            description: 'General welcome and chat',
            type: 'text',
            is_default: true,
          },
          {
            id: 'mob-announcements',
            community_id: communityId,
            name: 'announcements',
            slug: 'announcements',
            description: 'Official community announcements',
            type: 'announcement',
            is_default: false,
          },
          {
            id: 'mob-venting',
            community_id: communityId,
            name: 'venting',
            slug: 'venting',
            description: 'A judgment-free space to share raw thoughts',
            type: 'text',
            is_default: false,
          },
        ]
        setChannels(fallbacks)
        setActiveChannel(fallbacks[0])
      }
      setLoadingChannels(false)
    }

    loadChannels()
  }, [communityId])

  // 2. Fetch messages & Realtime
  useEffect(() => {
    if (!activeChannel) return
    const channelId = activeChannel.id
    setLoadingMessages(true)

    async function loadMessages() {
      const { data } = await supabase
        .from('community_channel_messages')
        .select('*, sender:profiles!community_channel_messages_sender_id_fkey(id, username, display_name, avatar_url)')
        .eq('channel_id', channelId)
        .order('created_at', { ascending: true })
        .limit(100)

      setMessages(data || [])
      setLoadingMessages(false)
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100)
    }

    loadMessages()

    const channelSub = supabase
      .channel(`mob-comm-channel:${channelId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'community_channel_messages',
          filter: `channel_id=eq.${channelId}`,
        },
        async (payload) => {
          const { data: sender } = await supabase
            .from('profiles')
            .select('id, username, display_name, avatar_url')
            .eq('id', payload.new.sender_id)
            .maybeSingle()

          const newMsg: ChannelMessage = {
            ...payload.new,
            sender: sender || undefined,
          } as ChannelMessage

          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev
            return [...prev, newMsg]
          })
          setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 50)
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channelSub)
    }
  }, [activeChannel])

  async function handleSendMessage() {
    if (!inputText.trim() || !activeChannel) return

    if (!currentUserId) {
      setGuestAuthOpen(true)
      return
    }

    if (!isMember && userRole !== 'owner') {
      alert('Join this community to chat in this channel.')
      return
    }

    if (activeChannel.type === 'announcement' && !isOwnerOrMod) {
      alert('Only owners and moderators can post in #announcements.')
      return
    }

    setSending(true)
    const text = inputText.trim()
    setInputText('')

    try {
      const { error } = await supabase.from('community_channel_messages').insert({
        channel_id: activeChannel.id,
        community_id: communityId,
        sender_id: currentUserId,
        content: text,
      })

      if (error) {
        // Fallback local echo
        const fakeMsg: ChannelMessage = {
          id: `local-${Date.now()}`,
          channel_id: activeChannel.id,
          content: text,
          sender_id: currentUserId,
          created_at: new Date().toISOString(),
          sender: { id: currentUserId, username: 'You', display_name: 'You' },
        }
        setMessages((prev) => [...prev, fakeMsg])
        setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 50)
      }
    } finally {
      setSending(false)
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      {/* Horizontal Sub-Channels Selector Tabs */}
      <View style={styles.channelsBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.channelsScroll}>
          {channels.map((ch) => {
            const isActive = activeChannel?.id === ch.id
            return (
              <TouchableOpacity
                key={ch.id}
                onPress={() => setActiveChannel(ch)}
                style={[
                  styles.channelPill,
                  isActive && styles.channelPillActive,
                  { backgroundColor: isActive ? colors.brand : isDark ? '#1f2937' : '#f3f4f6' },
                ]}
              >
                {ch.type === 'announcement' ? (
                  <Bell size={13} color={isActive ? '#ffffff' : '#d97706'} />
                ) : (
                  <Hash size={13} color={isActive ? '#ffffff' : '#9ca3af'} />
                )}
                <Text
                  style={[
                    styles.channelPillText,
                    { color: isActive ? '#ffffff' : isDark ? '#d1d5db' : '#4b5563' },
                  ]}
                >
                  {ch.name}
                </Text>
              </TouchableOpacity>
            )
          })}
        </ScrollView>
      </View>

      {/* Messages List */}
      <View style={styles.messagesContainer}>
        {loadingMessages ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={colors.brand} />
          </View>
        ) : messages.length === 0 ? (
          <View style={styles.centerBox}>
            <Hash size={32} color="#9ca3af" />
            <Text style={styles.emptyTitle}>Welcome to #{activeChannel?.name || 'general'}!</Text>
            <Text style={styles.emptySub}>Be the first person to start the chat in this room.</Text>
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.messagesList}
            renderItem={({ item }) => {
              const isMe = item.sender_id === currentUserId
              return (
                <View style={[styles.messageRow, isMe && styles.messageRowMe]}>
                  <View style={[styles.bubble, isMe ? styles.bubbleMe : styles.bubbleThem]}>
                    {!isMe && (
                      <Text style={styles.senderName}>
                        {item.sender?.display_name || item.sender?.username || 'Member'}
                      </Text>
                    )}
                    <Text style={[styles.messageText, isMe && styles.messageTextMe]}>
                      {item.content}
                    </Text>
                  </View>
                </View>
              )
            }}
          />
        )}
      </View>

      {/* Message Input Box */}
      <View style={[styles.inputRow, { backgroundColor: isDark ? '#111827' : '#ffffff' }]}>
        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: isDark ? '#1f2937' : '#f9fafb',
              color: isDark ? '#ffffff' : '#111827',
              borderColor: isDark ? '#374151' : '#e5e7eb',
            },
          ]}
          value={inputText}
          onChangeText={setInputText}
          placeholder={`Message #${activeChannel?.name || 'room'}...`}
          placeholderTextColor="#9ca3af"
          multiline
          textAlignVertical="top"
        />
        <TouchableOpacity
          onPress={handleSendMessage}
          disabled={sending || !inputText.trim()}
          style={[styles.sendBtn, (!inputText.trim() || sending) && styles.sendBtnDisabled]}
        >
          <Send size={15} color="#ffffff" />
        </TouchableOpacity>
      </View>

      <MobileGuestAuthBottomSheet
        visible={guestAuthOpen}
        onClose={() => setGuestAuthOpen(false)}
        actionTitle="Join Community Chat"
        actionDescription="Sign in or create an account to send messages in community rooms."
      />
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  container: {
    height: 480,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginVertical: 12,
  },
  channelsBar: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
    backgroundColor: '#fafafa',
  },
  channelsScroll: {
    paddingHorizontal: 12,
    gap: 8,
  },
  channelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  channelPillActive: {
    shadowColor: colors.brand,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  channelPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  messagesContainer: {
    flex: 1,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#374151',
    marginTop: 6,
  },
  emptySub: {
    fontSize: 11,
    color: '#9ca3af',
    textAlign: 'center',
  },
  messagesList: {
    padding: 14,
    gap: 10,
  },
  messageRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },
  messageRowMe: {
    justifyContent: 'flex-end',
  },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },
  bubbleThem: {
    backgroundColor: '#f3f4f6',
    borderTopLeftRadius: 4,
  },
  bubbleMe: {
    backgroundColor: colors.brand,
    borderTopRightRadius: 4,
  },
  senderName: {
    fontSize: 10,
    fontWeight: '700',
    color: '#6b7280',
    marginBottom: 2,
  },
  messageText: {
    fontSize: 13,
    color: '#1f2937',
    lineHeight: 18,
  },
  messageTextMe: {
    color: '#ffffff',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 10,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 38,
    maxHeight: 110,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    fontSize: 13,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.4,
  },
})
