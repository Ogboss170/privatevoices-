import React, { useState, useEffect, useCallback, useRef } from 'react'
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  FlatList,
  Modal,
  SafeAreaView,
  Share,
} from 'react-native'
import { useRouter } from 'expo-router'
import {
  Heart,
  Repeat,
  Bookmark,
  MessageCircle,
  Share2,
  ChevronRight,
  X,
  Send,
  Sparkles,
  CornerDownRight,
} from 'lucide-react-native'
import { supabase } from '../lib/supabase'
import { useTheme } from '../context/ThemeContext'
import type { DailyThoughtPrompt, PromptComment } from '@private-voices/shared'

const ACCENT = '#7c3aed'

const FALLBACK_PROMPTS = [
  { tag: 'Daily Reflection', prompt: 'What is an opinion or perspective you hold that you rarely share out loud?', icon: '💭' },
  { tag: 'Curiosity', prompt: 'What was a hard lesson you had to learn on your own without anyone warning you?', icon: '🌱' },
  { tag: 'Unfiltered Thought', prompt: 'If you had zero fear of judgment from friends or colleagues, what would you create or say today?', icon: '🎭' },
  { tag: 'Deep Question', prompt: 'What is something simple that genuinely brought you peace of mind this week?', icon: '✨' },
  { tag: 'Life Reflection', prompt: 'What is a piece of common advice that you think is completely wrong or misleading?', icon: '🔍' },
  { tag: 'Vulnerability', prompt: 'What is something you pretend to understand just to avoid feeling foolish?', icon: '🌊' },
  { tag: 'Inner Peace', prompt: 'When was the last time you felt truly present and disconnected from technology?', icon: '🍃' },
  { tag: 'Growth', prompt: 'What version of yourself did you have to let go of to become who you are now?', icon: '🪴' },
  { tag: 'Honesty', prompt: 'If you could send a one-sentence message to your younger self, what would it say?', icon: '✉️' },
  { tag: 'Connection', prompt: 'What is a compliment someone gave you years ago that you still remember today?', icon: '🫂' },
  { tag: 'Courage', prompt: 'What is a boundary you set that was terrifying at the time, but saved your sanity?', icon: '🛡️' },
  { tag: 'Authenticity', prompt: 'What part of your personality only comes out when you are completely alone?', icon: '🔮' },
  { tag: 'Gratitude', prompt: 'Who is an unsung person in your life whose presence makes hard days lighter?', icon: '☀️' },
  { tag: 'Curiosity', prompt: 'What is a question you wish someone would ask you right now?', icon: '❓' },
  { tag: 'Wisdom', prompt: 'What is a mistake you made that ended up opening the most important door in your life?', icon: '🗝️' },
  { tag: 'Self-Discovery', prompt: 'What are you tolerating right now that you know you shouldn\'t be?', icon: '⏳' },
  { tag: 'Mind Space', prompt: 'What thought keeps knocking on the door of your mind when you try to sleep?', icon: '🌙' },
  { tag: 'Perspective', prompt: 'What would change about your life if you stopped worrying about other people\'s timelines?', icon: '🧭' },
  { tag: 'Emotional Truth', prompt: 'What is a grief or disappointment you never allowed yourself to fully process?', icon: '🌧️' },
  { tag: 'Simplicity', prompt: 'What is a small ritual in your day that makes you feel human again?', icon: '☕' },
  { tag: 'Unspoken', prompt: 'What is a secret dream you don\'t speak aloud because you fear sounding unrealistic?', icon: '🚀' },
  { tag: 'Clarity', prompt: 'If you had to describe your current season of life in three honest words, what would they be?', icon: '🍂' },
  { tag: 'Compassion', prompt: 'What is something you need to forgive yourself for this week?', icon: '🕊️' },
  { tag: 'Creativity', prompt: 'What were you obsessed with doing as a child that you haven\'t touched in years?', icon: '🎨' },
  { tag: 'Quiet Truth', prompt: 'What is the biggest difference between how people perceive you and how you feel inside?', icon: '🪞' },
  { tag: 'Ambition', prompt: 'Are you currently chasing what you genuinely desire, or what you were told to achieve?', icon: '🏔️' },
  { tag: 'Resilience', prompt: 'What gave you strength during the hardest month you ever endured?', icon: '⚡' },
  { tag: 'Serenity', prompt: 'What noise in your life do you need to turn down right now?', icon: '🤫' },
  { tag: 'Reflection', prompt: 'What is something you used to judge people for, until life taught you better?', icon: '⚖️' },
  { tag: 'Hope', prompt: 'What is one thing you are quietly looking forward to in the coming weeks?', icon: '🌅' }
]

export function MobileThoughtStarter() {
  const router = useRouter()
  const { colors: themeColors, isDark } = useTheme()

  const [currentPrompt, setCurrentPrompt] = useState<DailyThoughtPrompt | null>(null)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [dismissed, setDismissed] = useState(false)

  // Interaction counts
  const [isReacted, setIsReacted] = useState(false)
  const [reactionCount, setReactionCount] = useState(0)
  const [isSaved, setIsSaved] = useState(false)
  const [saveCount, setSaveCount] = useState(0)
  const [isReshared, setIsReshared] = useState(false)
  const [reshareCount, setReshareCount] = useState(0)

  // Discussion Modal
  const [modalVisible, setModalVisible] = useState(false)
  const [comments, setComments] = useState<PromptComment[]>([])
  const [commentsLoading, setCommentsLoading] = useState(false)
  const [newComment, setNewComment] = useState('')
  const [submittingComment, setSubmittingComment] = useState(false)
  const [commentIsMasked, setCommentIsMasked] = useState(false)
  const [replyingTo, setReplyingTo] = useState<PromptComment | null>(null)
  const inputRef = useRef<TextInput | null>(null)

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) setCurrentUserId(data.user.id)
    })
  }, [])

  // Load Prompt
  useEffect(() => {
    async function loadPrompt() {
      try {
        // 1. Try automatic database refresh RPC
        const { data: rpcData, error: rpcError } = await supabase
          .rpc('get_or_create_daily_thought')

        const rpcPrompt = Array.isArray(rpcData) ? rpcData[0] : (rpcData as any)

        if (!rpcError && rpcPrompt && rpcPrompt.id) {
          setCurrentPrompt({
            id: rpcPrompt.id,
            tag: rpcPrompt.tag,
            prompt: rpcPrompt.prompt,
            icon: rpcPrompt.icon,
            activeDate: rpcPrompt.active_date,
            isActive: rpcPrompt.is_active,
          })
          return
        }

        const todayStr = new Date().toISOString().split('T')[0]
        const { data } = await supabase
          .from('daily_thought_prompts')
          .select('id, tag, prompt, icon, active_date, is_active')
          .eq('is_active', true)
          .eq('active_date', todayStr)
          .limit(1)
          .maybeSingle()

        if (data) {
          setCurrentPrompt({
            id: data.id,
            tag: data.tag,
            prompt: data.prompt,
            icon: data.icon,
            activeDate: data.active_date,
            isActive: data.is_active,
          })
          return
        }
      } catch {}

      const now = new Date()
      const dayOfYear = Math.floor(
        (now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / (1000 * 60 * 60 * 24)
      )
      const fallback = FALLBACK_PROMPTS[dayOfYear % FALLBACK_PROMPTS.length]
      setCurrentPrompt({
        id: `fallback-${dayOfYear % FALLBACK_PROMPTS.length}`,
        tag: fallback.tag,
        prompt: fallback.prompt,
        icon: fallback.icon,
        isActive: true,
      })
    }

    loadPrompt()
  }, [])

  // Fetch Reactions & Counts
  const fetchInteractions = useCallback(async () => {
    if (!currentPrompt || currentPrompt.id.startsWith('fallback-')) return

    try {
      const { count: rCount } = await supabase
        .from('prompt_reactions')
        .select('*', { count: 'exact', head: true })
        .eq('prompt_id', currentPrompt.id)
      setReactionCount(rCount || 0)

      const { count: sCount } = await supabase
        .from('prompt_saves')
        .select('*', { count: 'exact', head: true })
        .eq('prompt_id', currentPrompt.id)
      setSaveCount(sCount || 0)

      const { count: resCount } = await supabase
        .from('prompt_reshares')
        .select('*', { count: 'exact', head: true })
        .eq('prompt_id', currentPrompt.id)
      setReshareCount(resCount || 0)

      if (currentUserId) {
        const { data: myR } = await supabase
          .from('prompt_reactions')
          .select('user_id')
          .eq('prompt_id', currentPrompt.id)
          .eq('user_id', currentUserId)
          .maybeSingle()
        setIsReacted(Boolean(myR))

        const { data: myS } = await supabase
          .from('prompt_saves')
          .select('user_id')
          .eq('prompt_id', currentPrompt.id)
          .eq('user_id', currentUserId)
          .maybeSingle()
        setIsSaved(Boolean(myS))

        const { data: myRes } = await supabase
          .from('prompt_reshares')
          .select('user_id')
          .eq('prompt_id', currentPrompt.id)
          .eq('user_id', currentUserId)
          .maybeSingle()
        setIsReshared(Boolean(myRes))
      }
    } catch {}
  }, [currentPrompt, currentUserId])

  useEffect(() => {
    fetchInteractions()
  }, [fetchInteractions])

  // Fetch comments
  const loadComments = useCallback(async () => {
    if (!currentPrompt || currentPrompt.id.startsWith('fallback-')) return
    setCommentsLoading(true)
    try {
      let { data, error } = await supabase
        .from('prompt_comments')
        .select(`
          id,
          prompt_id,
          author_id,
          parent_id,
          content,
          is_masked,
          masked_persona,
          created_at,
          updated_at,
          author:profiles!prompt_comments_author_id_fkey(id, username, display_name, avatar_url)
        `)
        .eq('prompt_id', currentPrompt.id)
        .order('created_at', { ascending: true })

      if (error && /parent_id/i.test(error.message)) {
        const fallbackRes = await supabase
          .from('prompt_comments')
          .select(`
            id,
            prompt_id,
            author_id,
            content,
            is_masked,
            masked_persona,
            created_at,
            updated_at,
            author:profiles!prompt_comments_author_id_fkey(id, username, display_name, avatar_url)
          `)
          .eq('prompt_id', currentPrompt.id)
          .order('created_at', { ascending: true })
        data = fallbackRes.data as any
        error = fallbackRes.error
      }

      if (!error && data) {
        const mapped: PromptComment[] = data.map((c: any) => {
          const authorObj = Array.isArray(c.author) ? c.author[0] : c.author
          return {
            id: c.id,
            promptId: c.prompt_id,
            authorId: c.author_id,
            parentId: c.parent_id ?? null,
            content: c.content,
            isMasked: c.is_masked,
            maskedPersona: c.masked_persona,
            createdAt: c.created_at,
            updatedAt: c.updated_at,
            author: authorObj
              ? {
                  id: authorObj.id,
                  username: authorObj.username,
                  displayName: authorObj.display_name,
                  avatarUrl: authorObj.avatar_url,
                }
              : undefined,
          }
        })
        setComments(mapped)
      }
    } catch {} finally {
      setCommentsLoading(false)
    }
  }, [currentPrompt])

  const openDiscussion = () => {
    setModalVisible(true)
    loadComments()
  }

  // Handle Like
  const handleToggleLike = async () => {
    if (!currentPrompt || currentPrompt.id.startsWith('fallback-') || !currentUserId) return
    const prev = isReacted
    const prevC = reactionCount
    setIsReacted(!prev)
    setReactionCount(prev ? Math.max(0, prevC - 1) : prevC + 1)

    try {
      if (prev) {
        await supabase
          .from('prompt_reactions')
          .delete()
          .eq('prompt_id', currentPrompt.id)
          .eq('user_id', currentUserId)
      } else {
        await supabase
          .from('prompt_reactions')
          .insert({ prompt_id: currentPrompt.id, user_id: currentUserId })
      }
    } catch {
      setIsReacted(prev)
      setReactionCount(prevC)
    }
  }

  // Handle Save
  const handleToggleSave = async () => {
    if (!currentPrompt || currentPrompt.id.startsWith('fallback-') || !currentUserId) return
    const prev = isSaved
    const prevC = saveCount
    setIsSaved(!prev)
    setSaveCount(prev ? Math.max(0, prevC - 1) : prevC + 1)

    try {
      if (prev) {
        await supabase
          .from('prompt_saves')
          .delete()
          .eq('prompt_id', currentPrompt.id)
          .eq('user_id', currentUserId)
      } else {
        await supabase
          .from('prompt_saves')
          .insert({ prompt_id: currentPrompt.id, user_id: currentUserId })
      }
    } catch {
      setIsSaved(prev)
      setSaveCount(prevC)
    }
  }

  // Handle Reshare
  const handleToggleReshare = async () => {
    if (!currentPrompt || currentPrompt.id.startsWith('fallback-') || !currentUserId) return
    const prev = isReshared
    const prevC = reshareCount
    setIsReshared(!prev)
    setReshareCount(prev ? Math.max(0, prevC - 1) : prevC + 1)

    try {
      if (prev) {
        await supabase
          .from('prompt_reshares')
          .delete()
          .eq('prompt_id', currentPrompt.id)
          .eq('user_id', currentUserId)
      } else {
        await supabase
          .from('prompt_reshares')
          .insert({ prompt_id: currentPrompt.id, user_id: currentUserId })
      }
    } catch {
      setIsReshared(prev)
      setReshareCount(prevC)
    }
  }

  // Handle Share Native
  const handleShareNative = async () => {
    if (!currentPrompt) return
    try {
      await Share.share({
        message: `Today's Thought on Private Voices: "${currentPrompt.prompt}"`,
      })
    } catch {}
  }

  // Submit comment
  const handleSubmitComment = async () => {
    if (!newComment.trim() || !currentUserId || !currentPrompt) return
    if (currentPrompt.id.startsWith('fallback-')) return

    setSubmittingComment(true)
    const replyTargetName = replyingTo
      ? replyingTo.isMasked
        ? replyingTo.maskedPersona || 'Masked Voice'
        : replyingTo.author?.displayName || 'Member'
      : null
    try {
      let { data, error } = await supabase
        .from('prompt_comments')
        .insert({
          prompt_id: currentPrompt.id,
          author_id: currentUserId,
          parent_id: replyingTo?.id ?? null,
          content: newComment.trim(),
          is_masked: commentIsMasked,
          masked_persona: commentIsMasked ? 'Thoughtful Owl' : null,
        })
        .select(`
          id,
          prompt_id,
          author_id,
          parent_id,
          content,
          is_masked,
          masked_persona,
          created_at,
          updated_at,
          author:profiles!prompt_comments_author_id_fkey(id, username, display_name, avatar_url)
        `)
        .single()

      if (error && /parent_id/i.test(error.message)) {
        const fallbackContent = replyTargetName
          ? `@${replyTargetName} ${newComment.trim()}`
          : newComment.trim()
        const retry = await supabase
          .from('prompt_comments')
          .insert({
            prompt_id: currentPrompt.id,
            author_id: currentUserId,
            content: fallbackContent,
            is_masked: commentIsMasked,
            masked_persona: commentIsMasked ? 'Thoughtful Owl' : null,
          })
          .select(`
            id,
            prompt_id,
            author_id,
            content,
            is_masked,
            masked_persona,
            created_at,
            updated_at,
            author:profiles!prompt_comments_author_id_fkey(id, username, display_name, avatar_url)
          `)
          .single()
        data = retry.data as any
        error = retry.error
      }

      if (!error && data) {
        const authorObj = Array.isArray(data.author) ? data.author[0] : data.author
        const addedComment: PromptComment = {
          id: data.id,
          promptId: data.prompt_id,
          authorId: data.author_id,
          parentId: data.parent_id ?? replyingTo?.id ?? null,
          content: data.content,
          isMasked: data.is_masked,
          maskedPersona: data.masked_persona,
          createdAt: data.created_at,
          updatedAt: data.updated_at,
          author: authorObj
            ? {
                id: authorObj.id,
                username: authorObj.username,
                displayName: authorObj.display_name,
                avatarUrl: authorObj.avatar_url,
              }
            : undefined,
        }
        setComments((prev) => [...prev, addedComment])
        setNewComment('')
        setReplyingTo(null)
      }
    } catch {} finally {
      setSubmittingComment(false)
    }
  }

  if (dismissed || !currentPrompt) return null

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#1a1829' : '#fffbeb', borderColor: isDark ? '#3b3154' : '#fde68a' }]}>
      {/* Top Header */}
      <View style={styles.headerRow}>
        <View style={styles.tagGroup}>
          <Text style={styles.icon}>{currentPrompt.icon}</Text>
          <Text style={[styles.tagText, { color: isDark ? '#c084fc' : '#b45309' }]}>
            {currentPrompt.tag.toUpperCase()}
          </Text>
          <Text style={styles.subTagText}>• Today's Thought</Text>
        </View>

        <TouchableOpacity onPress={() => setDismissed(true)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <X size={15} color={isDark ? '#94a3b8' : '#9ca3af'} />
        </TouchableOpacity>
      </View>

      {/* Thought Prompt */}
      <Text style={[styles.promptText, { color: isDark ? '#f8fafc' : '#1f2937' }]}>
        "{currentPrompt.prompt}"
      </Text>

      {/* Bottom Actions Tray: Like, Reshare, Save, Discussion */}
      <View style={[styles.footerRow, { borderTopColor: isDark ? '#2e2640' : '#fef3c7' }]}>
        <View style={styles.actionIconsRow}>
          {/* Like */}
          <TouchableOpacity
            style={[styles.iconBtn, isReacted && styles.iconBtnActiveHeart]}
            onPress={handleToggleLike}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <Heart size={16} color={isReacted ? '#ef4444' : isDark ? '#94a3b8' : '#6b7280'} fill={isReacted ? '#ef4444' : 'none'} />
            {reactionCount > 0 && (
              <Text style={[styles.iconBtnText, isReacted && { color: '#ef4444', fontWeight: '700' }]}>
                {reactionCount}
              </Text>
            )}
          </TouchableOpacity>

          {/* Reshare */}
          <TouchableOpacity
            style={[styles.iconBtn, isReshared && styles.iconBtnActiveReshare]}
            onPress={handleToggleReshare}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <Repeat size={16} color={isReshared ? '#10b981' : isDark ? '#94a3b8' : '#6b7280'} />
            {reshareCount > 0 && (
              <Text style={[styles.iconBtnText, isReshared && { color: '#10b981', fontWeight: '700' }]}>
                {reshareCount}
              </Text>
            )}
          </TouchableOpacity>

          {/* Save */}
          <TouchableOpacity
            style={[styles.iconBtn, isSaved && styles.iconBtnActiveSave]}
            onPress={handleToggleSave}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <Bookmark size={16} color={isSaved ? '#f59e0b' : isDark ? '#94a3b8' : '#6b7280'} fill={isSaved ? '#f59e0b' : 'none'} />
            {saveCount > 0 && (
              <Text style={[styles.iconBtnText, isSaved && { color: '#f59e0b', fontWeight: '700' }]}>
                {saveCount}
              </Text>
            )}
          </TouchableOpacity>

          {/* Discussion */}
          <TouchableOpacity
            style={styles.discussionPill}
            onPress={openDiscussion}
            activeOpacity={0.8}
          >
            <MessageCircle size={14} color="#7c3aed" />
            <Text style={styles.discussionPillText}>Discussion</Text>
          </TouchableOpacity>

          {/* Share Link */}
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={handleShareNative}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <Share2 size={15} color={isDark ? '#94a3b8' : '#6b7280'} />
          </TouchableOpacity>
        </View>

        {/* Compose from thought */}
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => router.push('/(tabs)/create' as any)}
        >
          <Text style={styles.actionBtnText}>Share</Text>
          <ChevronRight size={13} color="#ffffff" />
        </TouchableOpacity>
      </View>

      {/* Discussion Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setModalVisible(false)}
      >
        <SafeAreaView style={[styles.modalContainer, { backgroundColor: isDark ? '#0f172a' : '#ffffff' }]}>
          {/* Header */}
          <View style={[styles.modalHeader, { borderBottomColor: isDark ? '#1e293b' : '#f1f5f9' }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.modalHeaderTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Thought Discussion
              </Text>
              <Text style={styles.modalHeaderSubtitle} numberOfLines={1}>
                "{currentPrompt.prompt}"
              </Text>
            </View>
            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.closeBtn}>
              <X size={20} color={isDark ? '#94a3b8' : '#64748b'} />
            </TouchableOpacity>
          </View>

          {/* Comments List */}
          {commentsLoading ? (
            <View style={styles.centered}>
              <ActivityIndicator color={ACCENT} />
            </View>
          ) : comments.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={{ fontSize: 32, marginBottom: 8 }}>💬</Text>
              <Text style={[styles.emptyTitle, { color: isDark ? '#f8fafc' : '#1e293b' }]}>
                No reflections yet
              </Text>
              <Text style={styles.emptySubtitle}>
                Be the first to share your perspective on today's thought.
              </Text>
            </View>
          ) : (
            <FlatList
              data={(() => {
                const byId = new Set(comments.map((c) => c.id))
                return comments.filter((c) => !c.parentId || !byId.has(c.parentId))
              })()}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.commentsList}
              renderItem={({ item }) => {
                const childReplies = comments.filter((c) => c.parentId === item.id)
                const renderCard = (c: PromptComment, isReply = false) => (
                  <View
                    key={c.id}
                    style={[
                      styles.commentCard,
                      {
                        backgroundColor: isDark ? (isReply ? '#162033' : '#1e293b') : isReply ? '#f5f3ff' : '#f8fafc',
                        borderColor: isDark ? '#334155' : isReply ? '#ddd6fe' : '#e2e8f0',
                      },
                    ]}
                  >
                    <View style={styles.commentHeader}>
                      <View style={styles.authorRow}>
                        <View style={styles.commentAvatar}>
                          <Text style={styles.commentAvatarText}>
                            {c.isMasked ? '🎭' : c.author?.displayName?.charAt(0).toUpperCase() || 'U'}
                          </Text>
                        </View>
                        <Text style={[styles.commentAuthorName, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                          {c.isMasked ? c.maskedPersona || 'Masked Voice' : c.author?.displayName || 'Member'}
                        </Text>
                        {c.isMasked && (
                          <View style={styles.maskedBadge}>
                            <Text style={styles.maskedBadgeText}>Masked</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.commentTime}>
                        {new Date(c.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                      </Text>
                    </View>
                    <Text style={[styles.commentBody, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                      {c.content}
                    </Text>
                    <TouchableOpacity
                      style={styles.replyBtn}
                      onPress={() => {
                        setReplyingTo(c)
                        setTimeout(() => inputRef.current?.focus(), 60)
                      }}
                    >
                      <CornerDownRight size={12} color={ACCENT} />
                      <Text style={styles.replyBtnText}>Reply</Text>
                    </TouchableOpacity>
                  </View>
                )
                return (
                  <View>
                    {renderCard(item, false)}
                    {childReplies.length > 0 && (
                      <View style={[styles.repliesWrap, { borderLeftColor: isDark ? '#4c1d95' : '#ddd6fe' }]}>
                        {childReplies.map((r) => renderCard(r, true))}
                      </View>
                    )}
                  </View>
                )
              }}
            />
          )}

          {/* Input Bar */}
          <View style={[styles.modalInputBar, { borderTopColor: isDark ? '#1e293b' : '#f1f5f9', backgroundColor: isDark ? '#0f172a' : '#ffffff' }]}>
            {replyingTo && (
              <View style={[styles.replyBanner, { backgroundColor: isDark ? 'rgba(124,58,237,0.16)' : '#f5f3ff' }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                  <CornerDownRight size={13} color={ACCENT} />
                  <Text style={[styles.replyBannerText, { color: isDark ? '#e9d5ff' : '#4c1d95' }]} numberOfLines={1}>
                    Replying to {replyingTo.isMasked ? replyingTo.maskedPersona || 'Masked Voice' : replyingTo.author?.displayName || 'Member'}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setReplyingTo(null)} hitSlop={8}>
                  <X size={14} color={ACCENT} />
                </TouchableOpacity>
              </View>
            )}
            <View style={styles.inputOptionsRow}>
              <TouchableOpacity
                style={[styles.maskToggleBtn, commentIsMasked && styles.maskToggleBtnActive]}
                onPress={() => setCommentIsMasked(!commentIsMasked)}
              >
                <Text style={[styles.maskToggleText, commentIsMasked && { color: '#ffffff' }]}>
                  {commentIsMasked ? '🎭 Speaking as Masked Voice' : '🎭 Mask Identity'}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.inputRow}>
              <TextInput
                ref={inputRef}
                style={[styles.textInput, { backgroundColor: isDark ? '#1e293b' : '#f1f5f9', color: isDark ? '#ffffff' : '#0f172a' }]}
                placeholder={commentIsMasked ? 'Reply pseudonymously...' : 'Add your reflection...'}
                placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                value={newComment}
                onChangeText={setNewComment}
                multiline
                textAlignVertical="top"
                maxLength={1000}
              />
              <TouchableOpacity
                style={[styles.sendBtn, (!newComment.trim() || submittingComment) && styles.sendBtnDisabled]}
                onPress={handleSubmitComment}
                disabled={!newComment.trim() || submittingComment}
              >
                {submittingComment ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Send size={15} color="#ffffff" />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 12,
    marginBottom: 12,
    padding: 14,
    borderRadius: 22,
    borderWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tagGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  icon: {
    fontSize: 16,
  },
  tagText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  subTagText: {
    fontSize: 10,
    color: '#94a3b8',
  },
  promptText: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
    marginTop: 8,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  actionIconsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    padding: 4,
  },
  iconBtnActiveHeart: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 12,
    paddingHorizontal: 6,
  },
  iconBtnActiveReshare: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderRadius: 12,
    paddingHorizontal: 6,
  },
  iconBtnActiveSave: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderRadius: 12,
    paddingHorizontal: 6,
  },
  iconBtnText: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  discussionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(124, 58, 237, 0.12)',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  discussionPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#7c3aed',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#111827',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 14,
  },
  actionBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#ffffff',
  },
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
  },
  modalHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  modalHeaderSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
  },
  commentsList: {
    padding: 16,
    gap: 12,
  },
  commentCard: {
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  commentAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#8b5cf6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentAvatarText: {
    fontSize: 10,
    color: '#ffffff',
    fontWeight: '700',
  },
  commentAuthorName: {
    fontSize: 12,
    fontWeight: '700',
  },
  maskedBadge: {
    backgroundColor: 'rgba(124, 58, 237, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 8,
  },
  maskedBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#7c3aed',
  },
  commentTime: {
    fontSize: 10,
    color: '#94a3b8',
  },
  commentBody: {
    fontSize: 13,
    lineHeight: 18,
  },
  replyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
    alignSelf: 'flex-start',
  },
  replyBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: ACCENT,
  },
  repliesWrap: {
    marginLeft: 18,
    paddingLeft: 10,
    borderLeftWidth: 2,
    marginBottom: 8,
  },
  replyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    marginBottom: 8,
  },
  replyBannerText: {
    fontSize: 11,
    fontWeight: '600',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptySubtitle: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 16,
  },
  modalInputBar: {
    padding: 12,
    borderTopWidth: 1,
  },
  inputOptionsRow: {
    marginBottom: 8,
  },
  maskToggleBtn: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(124, 58, 237, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  maskToggleBtnActive: {
    backgroundColor: '#7c3aed',
  },
  maskToggleText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#7c3aed',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  textInput: {
    flex: 1,
    minHeight: 38,
    maxHeight: 110,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 13,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.4,
  },
})
