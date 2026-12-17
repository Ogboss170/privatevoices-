'use client'

import React, { useState, useEffect, useRef } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Heart, MessageCircle, Repeat, Bookmark, Share2, Trash2, MoreVertical, Flag, ShieldOff, ChevronLeft, ChevronRight, X, TrendingUp, BarChart2, Pin, Mic, Film, Sparkles, Radio, EyeOff, MapPin, Languages, Loader2 } from 'lucide-react'
import { useWebTheme } from '@/context/WebThemeContext'
import type { Post } from '@private-voices/shared'
import { needsTranslation, getScopedMaskPersona } from '@private-voices/shared'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import FormattedText from '../common/FormattedText'
import MentionAutocomplete from '../common/MentionAutocomplete'
import InteractivePoll from './InteractivePoll'
import PostInsightsModal from './PostInsightsModal'
import { UserBadgesRow, CommunityRoleBadge } from '../common/PlatformBadge'
import VoiceWaveformPlayer from '../common/VoiceWaveformPlayer'
import GuestAuthModal from '../auth/GuestAuthModal'
import InlineFeedVideo from './InlineFeedVideo'

interface PostCardProps {
  post: Post
  currentUserId?: string
  communityRole?: 'owner' | 'moderator' | 'vip' | 'contributor' | 'member' | null
  onDelete?: (postId: string) => void
  onToggleSave?: (postId: string, isSaved: boolean) => void
  onTogglePin?: (postId: string, isPinned: boolean) => void
}

const authorBadgeCache = new Map<string, { badges: string[]; ts: number }>()

export default function PostCard({ post, currentUserId, communityRole, onDelete, onToggleSave, onTogglePin }: PostCardProps): React.JSX.Element {
  const supabase = createSupabaseBrowserClient()
  const cardRef = useRef<HTMLDivElement>(null)
  const [authorBadges, setAuthorBadges] = useState<string[]>([])
  const [authorCommunityRole, setAuthorCommunityRole] = useState<string | null>(null)
  const [isLiked, setIsLiked] = useState(post.isLikedByMe)
  const [isPinned, setIsPinned] = useState(post.isPinned || false)
  const [pinBusy, setPinBusy] = useState(false)
  const [canModerateCommunity, setCanModerateCommunity] = useState(
    communityRole === 'owner' || communityRole === 'moderator'
  )
  const [guestAuthOpen, setGuestAuthOpen] = useState(false)
  const [guestModalContext, setGuestModalContext] = useState({ title: '', desc: '' })
  const { language } = useWebTheme()
  const [translatedText, setTranslatedText] = useState<string | null>(null)
  const [showTranslated, setShowTranslated] = useState(false)
  const [translating, setTranslating] = useState(false)

  const handleTranslatePost = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!post.content) return
    if (translatedText) {
      setShowTranslated((prev) => !prev)
      return
    }
    setTranslating(true)
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: post.content, targetLanguage: language }),
      })
      const data = await res.json()
      if (data.translatedText) {
        setTranslatedText(data.translatedText)
        setShowTranslated(true)
      }
    } finally {
      setTranslating(false)
    }
  }

  const requireAuth = (actionName: string, desc?: string): boolean => {
    if (!currentUserId) {
      setGuestModalContext({
        title: `Sign in to ${actionName}`,
        desc: desc || `Join Private Voices to ${actionName.toLowerCase()} and interact with members.`,
      })
      setGuestAuthOpen(true)
      return false
    }
    return true
  }

  useEffect(() => {
    async function loadAuthorBadges() {
      if (!post.authorId) return
      try {
        const cached = authorBadgeCache.get(post.authorId)
        if (cached && Date.now() - cached.ts < 60000) {
          setAuthorBadges(cached.badges)
        } else {
          const { data } = await supabase
            .from('user_badges')
            .select('badge_id')
            .eq('user_id', post.authorId)
            .is('revoked_at', null)

          if (data) {
            const ids = data.map((b) => b.badge_id)
            authorBadgeCache.set(post.authorId, { badges: ids, ts: Date.now() })
            setAuthorBadges(ids)
          }
        }

        if (post.communityId) {
          const { data: memberData } = await supabase
            .from('community_members')
            .select('role')
            .match({ community_id: post.communityId, user_id: post.authorId })
            .maybeSingle()
          if (memberData?.role) {
            setAuthorCommunityRole(memberData.role)
          }
        }
      } catch {
        // Safe fallback
      }
    }
    loadAuthorBadges()
  }, [supabase, post.authorId, post.communityId])

  useEffect(() => {
    async function checkCommunityModStatus() {
      if (communityRole !== undefined) {
        setCanModerateCommunity(communityRole === 'owner' || communityRole === 'moderator')
        return
      }
      if (!currentUserId || !post.communityId) {
        setCanModerateCommunity(false)
        return
      }
      try {
        const { data } = await supabase
          .from('community_members')
          .select('role')
          .match({ community_id: post.communityId, user_id: currentUserId })
          .maybeSingle()

        if (data && (data.role === 'owner' || data.role === 'moderator')) {
          setCanModerateCommunity(true)
        } else {
          setCanModerateCommunity(false)
        }
      } catch {
        setCanModerateCommunity(false)
      }
    }
    checkCommunityModStatus()
  }, [supabase, currentUserId, post.communityId, communityRole])
  const [likeCount, setLikeCount] = useState(post.likeCount)
  const [likeBusy, setLikeBusy] = useState(false)
  const [isReposted, setIsReposted] = useState(post.isRepostedByMe || false)
  const [repostCount, setRepostCount] = useState(post.repostCount || 0)
  const [repostBusy, setRepostBusy] = useState(false)
  const [viewCount, setViewCount] = useState(post.viewCount || 0)
  const [commentCount, setCommentCount] = useState(post.commentCount || 0)
  const [isSaved, setIsSaved] = useState(post.isSavedByMe)

  // Keep engagement counts synced when fresh network data replaces cached hydration
  useEffect(() => {
    setLikeCount(post.likeCount)
    setCommentCount(post.commentCount || 0)
    setRepostCount(post.repostCount || 0)
    setViewCount(post.viewCount || 0)
    setIsLiked(post.isLikedByMe)
    setIsSaved(post.isSavedByMe)
    setIsReposted(post.isRepostedByMe || false)
  }, [post.likeCount, post.commentCount, post.repostCount, post.viewCount, post.isLikedByMe, post.isSavedByMe, post.isRepostedByMe])
  const [showComments, setShowComments] = useState(false)
  const [comments, setComments] = useState<any[]>([])
  const [commentSort, setCommentSort] = useState<'newest' | 'top'>('newest')
  const [commentText, setCommentText] = useState('')
  const [loadingComments, setLoadingComments] = useState(false)
  const [submittingComment, setSubmittingComment] = useState(false)
  const [isMaskedComment, setIsMaskedComment] = useState(false)
  const [fytroThreadReplies, setFytroThreadReplies] = useState<Array<{ id: string; prompt: string; reply: string }>>([])
  const [loadingFytroReply, setLoadingFytroReply] = useState(false)

  // Lock identity per thread to prevent double-dipping (Social + Mask on the same thread)
  const existingOwnComment = currentUserId
    ? comments.find((c) => c.author_id === currentUserId)
    : null
  const lockedThreadMode: 'masked' | 'social' | null = existingOwnComment
    ? existingOwnComment.is_masked
      ? 'masked'
      : 'social'
    : currentUserId && post.authorId === currentUserId
    ? post.isMasked
      ? 'masked'
      : 'social'
    : null

  useEffect(() => {
    if (lockedThreadMode === 'masked') setIsMaskedComment(true)
    else if (lockedThreadMode === 'social') setIsMaskedComment(false)
  }, [lockedThreadMode])
  const [showMenu, setShowMenu] = useState(false)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const [showInsightsModal, setShowInsightsModal] = useState(false)
  const [showHeartAnim, setShowHeartAnim] = useState(false)
  const [isContentExpanded, setIsContentExpanded] = useState(false)
  const isOwner = currentUserId === post.authorId

  // Meaningful View Recording (1-second visibility threshold, excludes author, 24h dedup)
  useEffect(() => {
    if (!currentUserId || isOwner || !cardRef.current) return

    let timer: NodeJS.Timeout | null = null
    let hasRecorded = false

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasRecorded) {
          timer = setTimeout(async () => {
            hasRecorded = true
            try {
              const { data: recorded } = await supabase.rpc('record_post_view', {
                p_post_id: post.id,
                p_viewer_id: currentUserId,
              })
              if (recorded) {
                setViewCount((prev) => prev + 1)
              }
            } catch {
              // ignore
            }
          }, 1000) // 1 second meaningful visibility threshold
        } else {
          if (timer) {
            clearTimeout(timer)
            timer = null
          }
        }
      },
      { threshold: 0.6 } // At least 60% of post must be visible
    )

    observer.observe(cardRef.current)

    return () => {
      if (timer) clearTimeout(timer)
      observer.disconnect()
    }
  }, [post.id, currentUserId, isOwner, supabase])

  // Real-Time Comments & Reaction Updates
  useEffect(() => {
    const channel = supabase
      .channel(`post-realtime:${post.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'comments',
          filter: `post_id=eq.${post.id}`,
        },
        async (payload) => {
          // Fetch author profile if comment is from another user
          const newComm = payload.new as any
          let authorData = null
          if (newComm.author_id) {
            const { data } = await supabase
              .from('profiles')
              .select('id, username, display_name, avatar_url')
              .eq('id', newComm.author_id)
              .maybeSingle()
            authorData = data
          }

          setComments((prev) => {
            if (prev.some((c) => c.id === newComm.id)) return prev
            return [
              ...prev,
              {
                ...newComm,
                author: authorData || { id: newComm.author_id, username: 'anonymous', display_name: 'Anonymous' },
                likeCount: 0,
                isLikedByMe: false,
              },
            ]
          })
          setCommentCount((c) => (c || 0) + 1)
          post.commentCount = (post.commentCount || 0) + 1
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'comments',
          filter: `post_id=eq.${post.id}`,
        },
        (payload) => {
          setComments((prev) => prev.filter((c) => c.id !== payload.old.id && c.parent_id !== payload.old.id))
          setCommentCount((c) => Math.max(0, (c || 0) - 1))
          post.commentCount = Math.max(0, (post.commentCount || 0) - 1)
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'likes',
          filter: `post_id=eq.${post.id}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            if ((payload.new as any)?.user_id !== currentUserId) {
              setLikeCount((prev) => prev + 1)
            }
          } else if (payload.eventType === 'DELETE') {
            if ((payload.old as any)?.user_id !== currentUserId) {
              setLikeCount((prev) => Math.max(0, prev - 1))
            }
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'comment_likes',
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const row = payload.new as any
            if (row.user_id !== currentUserId) {
              setComments((prev) =>
                prev.map((c) => (c.id === row.comment_id ? { ...c, likeCount: (c.likeCount || 0) + 1 } : c))
              )
            }
          } else if (payload.eventType === 'DELETE') {
            const row = payload.old as any
            if (row.user_id !== currentUserId) {
              setComments((prev) =>
                prev.map((c) => (c.id === row.comment_id ? { ...c, likeCount: Math.max(0, (c.likeCount || 0) - 1) } : c))
              )
            }
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [post.id, currentUserId, supabase])

  const mentionMatch = commentText.match(/(?:^|\s)@([a-zA-Z0-9_]*)$/)
  const mentionQuery = mentionMatch ? mentionMatch[1] : null
  const isMentioning = mentionQuery !== null

  function handleSelectMention(username: string) {
    setCommentText((prev) => {
      return prev.replace(/(?:^|\s)@([a-zA-Z0-9_]*)$/, (match) => {
        const prefix = match.startsWith(' ') ? ' ' : ''
        return `${prefix}@${username} `
      })
    })
  }

  async function handleReportPost() {
    if (!currentUserId) {
      alert('Please log in to report posts.')
      return
    }
    const reason = prompt('Please enter the reason for reporting this post (e.g. Spam, Harassment, Inappropriate):')
    if (!reason?.trim()) return

    const { error } = await supabase.from('content_reports').insert({
      reporter_id: currentUserId,
      target_type: 'post',
      target_id: post.id,
      reason: reason.trim(),
    })

    if (error) {
      alert(`Report failed: ${error.message}`)
    } else {
      alert('Thank you. The report has been submitted to moderators.')
    }
    setShowMenu(false)
  }

  async function handleBlockUser() {
    if (!currentUserId) {
      alert('Please log in to block users.')
      return
    }
    if (!confirm(`Are you sure you want to block @${post.author.username}?`)) return

    const { error } = await supabase.from('user_blocks').insert({
      blocker_id: currentUserId,
      blocked_id: post.authorId,
    })

    if (error) {
      alert(`Block failed: ${error.message}`)
    } else {
      alert(`@${post.author.username} has been blocked.`)
    }
    setShowMenu(false)
  }

  async function handleToggleLike() {
    if (likeBusy) return
    if (!requireAuth('like this Voice', 'Sign in or create an account to like posts and show your appreciation.')) {
      return
    }

    setLikeBusy(true)
    const prevLiked = isLiked
    const prevCount = likeCount
    setIsLiked(!prevLiked)
    setLikeCount(prevLiked ? Math.max(0, prevCount - 1) : prevCount + 1)

    try {
      if (prevLiked) {
        const { error } = await supabase
          .from('likes')
          .delete()
          .match({ user_id: currentUserId, post_id: post.id })
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('likes')
          .insert({ user_id: currentUserId, post_id: post.id })
        // 23505 = already liked (primary key user_id+post_id): keep liked state, fix count
        if (error && error.code !== '23505') throw error
        if (error && error.code === '23505') {
          setIsLiked(true)
          setLikeCount(prevCount)
        }
      }
    } catch {
      setIsLiked(prevLiked)
      setLikeCount(prevCount)
    } finally {
      setLikeBusy(false)
    }
  }

  async function handleToggleRepost() {
    if (repostBusy) return
    if (!requireAuth('repost this Voice', 'Sign in or create an account to repost and amplify stories you resonate with.')) {
      return
    }

    setRepostBusy(true)
    const prevReposted = isReposted
    const prevCount = repostCount
    setIsReposted(!prevReposted)
    setRepostCount(prevReposted ? Math.max(0, prevCount - 1) : prevCount + 1)

    try {
      if (prevReposted) {
        const { error } = await supabase
          .from('reposts')
          .delete()
          .match({ user_id: currentUserId, post_id: post.id })
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('reposts')
          .insert({ user_id: currentUserId, post_id: post.id })
        if (error && error.code !== '23505') throw error
        if (error && error.code === '23505') {
          setIsReposted(true)
          setRepostCount(prevCount)
        } else if (!error && post.authorId !== currentUserId) {
          // Send notification to post author when someone reposts their voice
          await supabase.from('notifications').insert({
            recipient_id: post.authorId,
            actor_id: currentUserId,
            type: 'post_repost',
            title: 'Voice Reposted 🔄',
            message: 'reposted your Voice.',
            entity_type: 'post',
            entity_id: post.id,
            is_read: false,
          })
        }
      }
    } catch {
      setIsReposted(prevReposted)
      setRepostCount(prevCount)
    } finally {
      setRepostBusy(false)
    }
  }

  async function handleToggleSave() {
    if (!requireAuth('save this Voice', 'Sign in or create an account to bookmark voices and read them later.')) {
      return
    }
    const prevSaved = isSaved
    const nextSaved = !prevSaved
    setIsSaved(nextSaved)
    onToggleSave?.(post.id, nextSaved)

    try {
      if (prevSaved) {
        await supabase.from('saved_posts').delete().match({ post_id: post.id })
      } else {
        const { data: user } = await supabase.auth.getUser()
        if (user.user) {
          await supabase.from('saved_posts').insert({ user_id: user.user.id, post_id: post.id })
        }
      }
    } catch {
      setIsSaved(prevSaved)
      onToggleSave?.(post.id, prevSaved)
    }
  }

  async function handleLoadComments() {
    if (!showComments && comments.length === 0) {
      setLoadingComments(true)
      let { data, error } = await supabase
        .from('comments')
        .select('*, author:profiles!comments_author_id_fkey(id, username, display_name, avatar_url)')
        .eq('post_id', post.id)
        .order('created_at', { ascending: true })

      if (error || !data) {
        const fallback = await supabase
          .from('comments')
          .select('*')
          .eq('post_id', post.id)
          .order('created_at', { ascending: true })
        data = fallback.data
      }

      const commentList = data ?? []
      if (commentList.length > 0) {
        const commentIds = commentList.map((c: any) => c.id)
        const { data: userRes } = await supabase.auth.getUser()
        const currentUid = userRes?.user?.id

        // Fetch like counts and user's likes for each comment
        const [likesRes, myLikesRes] = await Promise.all([
          supabase.from('comment_likes').select('comment_id').in('comment_id', commentIds),
          currentUid
            ? supabase.from('comment_likes').select('comment_id').eq('user_id', currentUid).in('comment_id', commentIds)
            : Promise.resolve({ data: [] }),
        ])

        const likeCountsMap = new Map<string, number>()
        ;(likesRes.data || []).forEach((row: any) => {
          likeCountsMap.set(row.comment_id, (likeCountsMap.get(row.comment_id) || 0) + 1)
        })

        const myLikedSet = new Set((myLikesRes.data || []).map((row: any) => row.comment_id))

        setComments(
          commentList.map((c: any) => ({
            ...c,
            likeCount: likeCountsMap.get(c.id) || 0,
            isLikedByMe: myLikedSet.has(c.id),
          }))
        )
      } else {
        setComments([])
      }
      setLoadingComments(false)
    }
    setShowComments(!showComments)
  }

  async function handleToggleLikeComment(commentId: string) {
    if (!requireAuth('like this comment', 'Sign in to like comments and participate in community discussions.')) {
      return
    }
    const { data: userRes } = await supabase.auth.getUser()
    if (!userRes?.user) return

    const currentComment = comments.find((c) => c.id === commentId)
    if (!currentComment) return

    const wasLiked = !!currentComment.isLikedByMe
    const newLiked = !wasLiked
    const newCount = Math.max(0, (currentComment.likeCount || 0) + (newLiked ? 1 : -1))

    // Optimistic UI update
    setComments((prev) =>
      prev.map((c) =>
        c.id === commentId
          ? { ...c, isLikedByMe: newLiked, likeCount: newCount }
          : c
      )
    )

    try {
      if (newLiked) {
        await supabase.from('comment_likes').insert({
          user_id: userRes.user.id,
          comment_id: commentId,
        })
      } else {
        await supabase
          .from('comment_likes')
          .delete()
          .match({ user_id: userRes.user.id, comment_id: commentId })
      }
    } catch (err) {
      // Revert optimistic update
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? { ...c, isLikedByMe: wasLiked, likeCount: currentComment.likeCount || 0 }
            : c
        )
      )
    }
  }

  async function handleDeleteComment(commentId: string) {
    if (!confirm('Are you sure you want to delete this comment?')) return

    // Optimistic removal
    const previousComments = [...comments]
    setComments((prev) => prev.filter((c) => c.id !== commentId && c.parent_id !== commentId))
    post.commentCount = Math.max(0, (post.commentCount || 0) - 1)

    try {
      const { error } = await supabase.from('comments').delete().eq('id', commentId)
      if (error) {
        setComments(previousComments)
        post.commentCount = (post.commentCount || 0) + 1
        alert(`Failed to delete comment: ${error.message}`)
      }
    } catch (err: any) {
      setComments(previousComments)
      post.commentCount = (post.commentCount || 0) + 1
      alert(`Error deleting comment: ${err.message}`)
    }
  }

  const [replyToComment, setReplyToComment] = useState<{ id: string; username: string } | null>(null)
  const commentTextareaRef = useRef<HTMLTextAreaElement>(null)

  async function handleAddComment(e?: React.FormEvent) {
    e?.preventDefault()
    if (!requireAuth('leave a comment', 'Sign in or create an account to join the conversation and share your thoughts.')) {
      return
    }
    if (!commentText.trim()) return
    setSubmittingComment(true)

    const { data: userRes } = await supabase.auth.getUser()
    if (!userRes.user) {
      setSubmittingComment(false)
      return
    }

    let commentPayload: any = {
      post_id: post.id,
      author_id: userRes.user.id,
      content: commentText.trim(),
      parent_id: replyToComment?.id || null,
    }

    const scopedPersona = isMaskedComment
      ? getScopedMaskPersona(
          userRes.user.id,
          (post as any).communityId ? `community:${(post as any).communityId}` : `thread:${post.id}`
        )
      : null

    if (isMaskedComment && scopedPersona) {
      commentPayload.is_masked = true
      commentPayload.masked_persona = scopedPersona
    }

    let { data: newComment, error } = await supabase
      .from('comments')
      .insert(commentPayload)
      .select('*, author:profiles!comments_author_id_fkey(id, username, display_name, avatar_url)')
      .maybeSingle()

    // Resilient fallback if schema cache is pending
    if (error && /is_masked|masked_persona/i.test(error.message)) {
      const fallbackComment = {
        post_id: post.id,
        author_id: userRes.user.id,
        content: isMaskedComment ? `🎭 [${scopedPersona || 'Masked Voice'}]: ${commentText.trim()}` : commentText.trim(),
        parent_id: replyToComment?.id || null,
      }
      const retry = await supabase
        .from('comments')
        .insert(fallbackComment)
        .select('*, author:profiles!comments_author_id_fkey(id, username, display_name, avatar_url)')
        .maybeSingle()
      newComment = retry.data
      error = retry.error
    }

    if (error) {
      alert(`Could not post comment: ${error.message}`)
    } else if (newComment) {
      const submittedText = commentText.trim()
      setComments((prev) => [...prev, { ...newComment, likeCount: 0, isLikedByMe: false }])
      setCommentText('')
      if (commentTextareaRef.current) {
        commentTextareaRef.current.style.height = 'auto'
      }

      if (/@fytro\b/i.test(submittedText)) {
        setLoadingFytroReply(true)
        fetch('/api/fytro/thread-reply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            postContent: post.content,
            recentComments: comments.slice(-6).map((c) => c.content),
            userComment: submittedText,
          }),
        })
          .then((r) => r.json())
          .then((data) => {
            if (data?.reply) {
              setFytroThreadReplies((prev) => [
                ...prev,
                { id: `fytro-${Date.now()}`, prompt: submittedText, reply: data.reply },
              ])
            }
          })
          .catch(() => {})
          .finally(() => setLoadingFytroReply(false))
      }

      // Send notification to parent comment author or post author
      if (replyToComment) {
        // Fetch parent comment author to notify
        const { data: parentComm } = await supabase
          .from('comments')
          .select('author_id')
          .eq('id', replyToComment.id)
          .maybeSingle()

        if (parentComm && parentComm.author_id !== userRes.user.id) {
          await supabase.from('notifications').insert({
            recipient_id: parentComm.author_id,
            actor_id: userRes.user.id,
            type: 'comment_reply',
            title: 'New Reply 💬',
            message: 'replied to your comment.',
            entity_type: 'post',
            entity_id: post.id,
            is_read: false,
          })
        }
      } else if (post.authorId !== userRes.user.id) {
        await supabase.from('notifications').insert({
          recipient_id: post.authorId,
          actor_id: userRes.user.id,
          type: 'post_comment',
          title: 'New Comment 💬',
          message: 'commented on your Voice.',
          entity_type: 'post',
          entity_id: post.id,
          is_read: false,
        })
      }

      setReplyToComment(null)
      setCommentCount((c) => (c || 0) + 1)
      post.commentCount = (post.commentCount || 0) + 1
    }
    setSubmittingComment(false)
  }

  async function handleDelete() {
    if (!confirm('Are you sure you want to delete this post?')) return
    const { error } = await supabase.from('posts').delete().eq('id', post.id)
    if (!error && onDelete) {
      onDelete(post.id)
    }
  }

  async function handleTogglePin() {
    if (pinBusy) return
    setPinBusy(true)
    const nextPinned = !isPinned
    setIsPinned(nextPinned)

    try {
      const { error } = await supabase
        .from('posts')
        .update({
          is_pinned: nextPinned,
          pinned_at: nextPinned ? new Date().toISOString() : null,
          pinned_by: nextPinned ? currentUserId : null,
        })
        .eq('id', post.id)

      if (error) {
        setIsPinned(!nextPinned)
        alert(`Failed to ${nextPinned ? 'pin' : 'unpin'} post: ${error.message}`)
      } else {
        onTogglePin?.(post.id, nextPinned)
      }
    } catch (err: any) {
      setIsPinned(!nextPinned)
      alert(`Error updating post pin: ${err.message}`)
    } finally {
      setPinBusy(false)
      setShowMenu(false)
    }
  }

  const lastTapRef = useRef<number>(0)
  const [showCopiedToast, setShowCopiedToast] = useState(false)

  function triggerDoubleTapLike(e?: React.SyntheticEvent) {
    if (e) e.stopPropagation()
    if (!isLiked) {
      handleToggleLike()
    }
    // Mobile tactile feedback
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([15, 30, 25])
      } catch {}
    }
    setShowHeartAnim(true)
    setTimeout(() => setShowHeartAnim(false), 900)
  }

  function handleTouchTap(e: React.TouchEvent) {
    const now = Date.now()
    const DOUBLE_TAP_DELAY = 320
    if (lastTapRef.current && now - lastTapRef.current < DOUBLE_TAP_DELAY) {
      e.preventDefault()
      triggerDoubleTapLike(e)
      lastTapRef.current = 0
    } else {
      lastTapRef.current = now
    }
  }

  async function handleSharePost(e?: React.MouseEvent) {
    if (e) e.stopPropagation()
    const postUrl = `${window.location.origin}/post/${post.id}`
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `Voice by @${post.author.username}`,
          text: post.content ? post.content.slice(0, 100) : 'Listen to this voice on Private Voices',
          url: postUrl,
        })
        return
      } catch (err: any) {
        if (err.name === 'AbortError') return
      }
    }

    try {
      await navigator.clipboard.writeText(postUrl)
      setShowCopiedToast(true)
      setTimeout(() => setShowCopiedToast(false), 2400)
    } catch {
      alert('Post link: ' + postUrl)
    }
  }

  return (
    <article
      ref={cardRef}
      className="card rounded-2xl sm:rounded-[22px] hover:border-gray-300/80 dark:hover:border-white/[0.13] overflow-hidden"
    >
      {/* ── 1. Post Author Header ── */}
      <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
        {post.isMasked ? (
          <div className="flex items-center gap-3 min-w-0 select-none">
            {/* Mask Avatar */}
            <div className="relative p-[1.5px] rounded-full bg-gradient-to-tr from-purple-500 via-indigo-600 to-slate-700 shrink-0 shadow-xs">
              <div className="w-9 h-9 rounded-full bg-slate-900 text-purple-300 flex items-center justify-center">
                <EyeOff size={18} />
              </div>
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="font-bold text-xs text-purple-900 dark:text-purple-200 truncate">
                  {post.maskedPersona || 'Masked Voice'}
                </h3>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300">
                  🎭 Masked
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
                <span>Pseudonymous Voice</span>
                <span>•</span>
                <span>
                  {new Date(post.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <Link href={`/@${post.author.username}`} className="flex items-center gap-3 group min-w-0">
            {/* Private Voices Avatar Ring */}
            <div className="relative p-[1.5px] rounded-full bg-gradient-to-tr from-brand-400/80 via-purple-500/80 to-amber-300/80 shrink-0 group-hover:scale-105 transition-transform shadow-xs">
              <div className="w-9 h-9 rounded-full bg-white dark:bg-slate-900 p-0.5">
                <div className="w-full h-full rounded-full bg-brand-100 dark:bg-slate-800 flex items-center justify-center font-bold text-xs text-brand-600 overflow-hidden">
                  {post.author.avatarUrl ? (
                    <Image
                      src={post.author.avatarUrl}
                      alt={post.author.displayName}
                      width={36}
                      height={36}
                      className="rounded-full object-cover"
                    />
                  ) : (
                    post.author.displayName.charAt(0).toUpperCase()
                  )}
                </div>
              </div>
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="font-bold text-xs text-gray-900 dark:text-gray-100 group-hover:text-brand-600 transition-colors truncate">
                  {post.author.displayName}
                </h3>
                <UserBadgesRow badges={authorBadges} size={13} />
                {authorCommunityRole && <CommunityRoleBadge role={authorCommunityRole} size={12} />}
                {post.flairName && (
                  <span
                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border shadow-2xs"
                    style={{
                      borderColor: post.flairColor || '#6366f1',
                      color: post.flairColor || '#6366f1',
                      backgroundColor: `${post.flairColor || '#6366f1'}15`,
                    }}
                  >
                    <span>🏷️</span>
                    <span>{post.flairName}</span>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
                <span className="font-mono">@{post.author.username}</span>
                <span>•</span>
                <span>
                  {new Date(post.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                </span>
                {post.locationName && (
                  <>
                    <span>•</span>
                    <Link
                      href={`/location/${encodeURIComponent(post.locationPlaceId || post.locationName)}?name=${encodeURIComponent(post.locationName)}${post.locationCity ? `&city=${encodeURIComponent(post.locationCity)}` : ''}${post.locationCountry ? `&country=${encodeURIComponent(post.locationCountry)}` : ''}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-0.5 text-brand-600 dark:text-brand-400 hover:underline font-medium truncate max-w-[150px]"
                    >
                      <MapPin size={11} className="shrink-0" />
                      <span className="truncate">{post.locationName}</span>
                    </Link>
                  </>
                )}
              </div>
              {post.community && (
                <Link
                  href={`/community/${post.community.slug}`}
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-brand-600 hover:underline mt-0.5"
                >
                  <span>📌</span>
                  <span>{post.community.name}</span>
                </Link>
              )}
            </div>
          </Link>
        )}

        <div className="flex items-center gap-1 relative">
          {isOwner && (
            <button
              onClick={handleDelete}
              className="text-gray-400 hover:text-red-500 p-1.5 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
              title="Delete post"
            >
              <Trash2 size={15} />
            </button>
          )}
          <button
            onClick={() => setShowMenu(!showMenu)}
            className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 p-1.5 rounded-xl hover:bg-gray-100 dark:hover:bg-white/[0.07] transition-colors"
            title="More options"
          >
            <MoreVertical size={16} />
          </button>

          {showMenu && (
            <div className="absolute right-0 top-9 bg-white/95 dark:bg-[#161622]/95 backdrop-blur-xl border border-gray-200/80 dark:border-white/10 rounded-2xl shadow-2xl p-1.5 z-20 w-52 space-y-0.5">
              {canModerateCommunity && (
                <button
                  onClick={handleTogglePin}
                  disabled={pinBusy}
                  className={`w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                    isPinned
                      ? 'text-purple-700 bg-purple-50 hover:bg-purple-100'
                      : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <Pin size={14} className={isPinned ? 'text-purple-600 fill-purple-600' : 'text-gray-500'} />
                  <span>{isPinned ? 'Unpin from Community' : 'Pin to Community'}</span>
                </button>
              )}
              {isOwner && (
                <button
                  onClick={() => {
                    setShowInsightsModal(true)
                    setShowMenu(false)
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                >
                  <TrendingUp size={14} />
                  <span>Post Analytics & Insights</span>
                </button>
              )}
              <button
                onClick={handleReportPost}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <Flag size={14} className="text-amber-500" />
                <span>Report Post</span>
              </button>
              {!isOwner && (
                <button
                  onClick={handleBlockUser}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                >
                  <ShieldOff size={14} />
                  <span>Block User</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Pinned Badge Banner */}
      {isPinned && (
        <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-700 bg-purple-50 border border-purple-200/60 px-3 py-1.5 rounded-lg w-fit">
          <Pin size={13} className="fill-purple-600 text-purple-600" />
          <span>Pinned Post</span>
        </div>
      )}

      {/* Post Content / Thought (Thought Card typography) */}
      {post.content && (
        <div
          className="relative px-4 py-1 text-gray-900 dark:text-gray-100 text-[16px] sm:text-[17px] leading-[1.6] tracking-[-0.01em] break-words select-none cursor-pointer"
          onDoubleClick={triggerDoubleTapLike}
          onTouchEnd={handleTouchTap}
        >
          {/* Floating Pop Sparkles/Resonance Animation on Double Tap */}
          {showHeartAnim && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
              <div className="animate-in zoom-in-50 fade-in duration-200">
                <div className="p-4 rounded-full bg-amber-500/10 backdrop-blur-xs flex items-center justify-center">
                  <Sparkles
                    size={72}
                    className="text-amber-500 fill-amber-400 drop-shadow-[0_8px_24px_rgba(245,158,11,0.5)] animate-bounce"
                  />
                </div>
              </div>
            </div>
          )}
          {post.content.length > 280 && !isContentExpanded ? (
            <div className="space-y-1">
              <span className="whitespace-pre-line">
                <FormattedText text={(showTranslated && translatedText ? translatedText : post.content).slice(0, 260).trim() + '...'} />
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setIsContentExpanded(true)
                }}
                className="text-brand-600 dark:text-brand-400 font-bold hover:underline block text-sm cursor-pointer"
              >
                See more
              </button>
            </div>
          ) : (
            <div className="space-y-1">
              <span className="whitespace-pre-line">
                <FormattedText text={showTranslated && translatedText ? translatedText : post.content} />
              </span>
              {post.content.length > 280 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    setIsContentExpanded(false)
                  }}
                  className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 font-semibold text-xs block cursor-pointer pt-0.5"
                >
                  Show less
                </button>
              )}
            </div>
          )}
          {(showTranslated || needsTranslation(post.content, language)) && (
            <button
              type="button"
              onClick={handleTranslatePost}
              disabled={translating}
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline cursor-pointer"
            >
              {translating ? <Loader2 size={11} className="animate-spin" /> : <Languages size={11} />}
              <span>{translating ? 'Translating...' : showTranslated ? 'Show original' : 'Translate'}</span>
            </button>
          )}
        </div>
      )}

      {/* Interactive Poll */}
      <InteractivePoll
        postId={post.id}
        currentUserId={currentUserId}
        initialPoll={post.poll}
      />

      {/* Voice Whisper Audio Hero */}
      {post.audioUrl && (
        <div className="px-3.5 my-2.5">
          <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-50/70 via-purple-50/40 to-brand-50/50 dark:from-slate-800/80 dark:via-purple-950/20 dark:to-slate-800/60 border border-amber-200/50 dark:border-slate-700/60 shadow-xs">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400 mb-2">
              <Mic size={13} className="text-amber-600 dark:text-amber-400 animate-pulse" />
              <span>Voice Thought</span>
            </div>
            <VoiceWaveformPlayer
              audioUrl={post.audioUrl}
              duration={post.audioDuration}
              theme="brand"
              barCount={24}
            />
          </div>
        </div>
      )}

      {/* Inline Feed Video (auto-plays muted, tap for full-screen Reels viewer) */}
      {post.videoUrl && (
        <InlineFeedVideo
          post={post}
          currentUserId={currentUserId}
          onPostUpdate={(_, patch) => {
            if (typeof patch.isLikedByMe === 'boolean') setIsLiked(patch.isLikedByMe)
            if (typeof patch.likeCount === 'number') setLikeCount(patch.likeCount)
            if (typeof patch.isRepostedByMe === 'boolean') setIsReposted(patch.isRepostedByMe)
            if (typeof patch.repostCount === 'number') setRepostCount(patch.repostCount)
            if (typeof patch.isSavedByMe === 'boolean') setIsSaved(patch.isSavedByMe)
            if (typeof patch.commentCount === 'number') setCommentCount(patch.commentCount)
          }}
        />
      )}

      {/* Supporting Images Grid & Lightbox */}
      {post.imageUrls && post.imageUrls.length > 0 && (
        <div className="px-3.5 my-2">
          {post.imageUrls.length === 1 && (
            <div
              className="relative w-full aspect-[16/10] sm:aspect-[16/9] max-h-[380px] rounded-2xl overflow-hidden bg-black/5 dark:bg-slate-800/60 border border-gray-200/70 dark:border-slate-800 cursor-pointer group select-none"
              onClick={() => setLightboxIndex(0)}
              onDoubleClick={triggerDoubleTapLike}
              onTouchEnd={handleTouchTap}
            >
              <Image
                src={post.imageUrls[0]}
                alt="Supporting visual"
                fill
                className="object-cover group-hover:scale-[1.01] transition-transform duration-200"
              />

              {/* Floating Pop Sparkles on Double Tap for Images */}
              {showHeartAnim && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                  <div className="animate-in zoom-in-50 fade-in duration-200">
                    <div className="p-4 rounded-full bg-amber-500/20 backdrop-blur-xs flex items-center justify-center">
                      <Sparkles
                        size={80}
                        className="text-amber-400 fill-amber-300 drop-shadow-[0_8px_24px_rgba(0,0,0,0.6)] animate-bounce"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {post.imageUrls.length === 2 && (
            <div className="grid grid-cols-2 gap-1.5 aspect-[16/9] max-h-[440px] rounded-2xl overflow-hidden border border-gray-200/70 dark:border-white/10">
              {post.imageUrls.map((url, i) => (
                <div
                  key={i}
                  className="relative w-full h-full bg-gray-100 dark:bg-white/[0.04] cursor-pointer group overflow-hidden"
                  onClick={() => setLightboxIndex(i)}
                >
                  <Image
                    src={url}
                    alt={`Voice attachment ${i + 1}`}
                    fill
                    className="object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                </div>
              ))}
            </div>
          )}

          {post.imageUrls.length === 3 && (
            <div className="grid grid-cols-2 grid-rows-2 gap-1.5 aspect-[16/9] max-h-[440px] rounded-2xl overflow-hidden border border-gray-200/70 dark:border-white/10">
              <div
                className="relative row-span-2 col-span-1 bg-gray-100 cursor-pointer group overflow-hidden"
                onClick={() => setLightboxIndex(0)}
              >
                <Image
                  src={post.imageUrls[0]}
                  alt="Voice attachment 1"
                  fill
                  className="object-cover group-hover:scale-[1.02] transition-transform duration-200"
                />
              </div>
              <div
                className="relative row-span-1 col-span-1 bg-gray-100 cursor-pointer group overflow-hidden"
                onClick={() => setLightboxIndex(1)}
              >
                <Image
                  src={post.imageUrls[1]}
                  alt="Voice attachment 2"
                  fill
                  className="object-cover group-hover:scale-[1.02] transition-transform duration-200"
                />
              </div>
              <div
                className="relative row-span-1 col-span-1 bg-gray-100 cursor-pointer group overflow-hidden"
                onClick={() => setLightboxIndex(2)}
              >
                <Image
                  src={post.imageUrls[2]}
                  alt="Voice attachment 3"
                  fill
                  className="object-cover group-hover:scale-[1.02] transition-transform duration-200"
                />
              </div>
            </div>
          )}

          {post.imageUrls.length >= 4 && (
            <div className="grid grid-cols-2 grid-rows-2 gap-1.5 aspect-[16/9] max-h-[440px] rounded-2xl overflow-hidden border border-gray-200/70 dark:border-white/10">
              {post.imageUrls.slice(0, 4).map((url, i) => (
                <div
                  key={i}
                  className="relative w-full h-full bg-gray-100 cursor-pointer group overflow-hidden"
                  onClick={() => setLightboxIndex(i)}
                >
                  <Image
                    src={url}
                    alt={`Voice attachment ${i + 1}`}
                    fill
                    className="object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                  {i === 3 && post.imageUrls.length > 4 && (
                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center text-white font-bold text-lg">
                      +{post.imageUrls.length - 4}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Lightbox Modal */}
      {lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 backdrop-blur-sm"
          onClick={() => setLightboxIndex(null)}
        >
          <button
            onClick={() => setLightboxIndex(null)}
            className="absolute top-4 right-4 p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors z-50"
            title="Close"
          >
            <X size={24} />
          </button>

          {post.imageUrls.length > 1 && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                setLightboxIndex((prev) => (prev! > 0 ? prev! - 1 : post.imageUrls.length - 1))
              }}
              className="absolute left-4 p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors z-50"
              title="Previous"
            >
              <ChevronLeft size={28} />
            </button>
          )}

          <div
            className="relative max-w-4xl max-h-[85vh] w-full h-full flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={post.imageUrls[lightboxIndex]}
              alt={`Full size attachment ${lightboxIndex + 1}`}
              className="max-h-[85vh] max-w-full object-contain rounded-lg"
            />
          </div>

          {post.imageUrls.length > 1 && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                setLightboxIndex((prev) => (prev! < post.imageUrls.length - 1 ? prev! + 1 : 0))
              }}
              className="absolute right-4 p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors z-50"
              title="Next"
            >
              <ChevronRight size={28} />
            </button>
          )}

          {post.imageUrls.length > 1 && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-black/60 px-3 py-1 rounded-full text-white text-xs font-medium">
              {lightboxIndex + 1} / {post.imageUrls.length}
            </div>
          )}
        </div>
      )}

      {/* Location Badge below media/attachments */}
      {post.locationName && (
        <div className="px-4 pt-1 pb-1">
          <Link
            href={`/location/${encodeURIComponent(post.locationPlaceId || post.locationName)}?name=${encodeURIComponent(post.locationName)}${post.locationCity ? `&city=${encodeURIComponent(post.locationCity)}` : ''}${post.locationCountry ? `&country=${encodeURIComponent(post.locationCountry)}` : ''}`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-100/80 hover:bg-brand-50 dark:bg-slate-800/80 dark:hover:bg-slate-800 text-gray-700 dark:text-gray-300 hover:text-brand-600 dark:hover:text-brand-400 text-xs font-medium transition-colors border border-gray-200/60 dark:border-slate-700/60"
          >
            <MapPin size={12} className="text-brand-600 dark:text-brand-400" />
            <span>{post.locationName}</span>
            {(post.locationCity || post.locationCountry) && (
              <span className="text-[11px] text-gray-400">
                • {[post.locationCity, post.locationCountry].filter(Boolean).join(', ')}
              </span>
            )}
          </Link>
        </div>
      )}

      {/* ── 2. Action Row: Resonate, Comment, Share (left) + Views, Bookmark (right) ── */}
      <div className="flex items-center justify-between px-4 pt-3 pb-2 text-gray-800 dark:text-gray-200 select-none">
        <div className="flex items-center gap-4">
          {/* 1. Resonate (Replaces Instagram Like) */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              handleToggleLike()
            }}
            aria-label={isLiked ? 'Resonated' : 'Resonate with this thought'}
            aria-pressed={isLiked}
            className={`flex items-center gap-1.5 py-1 px-2.5 -ml-1 rounded-full text-xs font-medium transition-all active:scale-95 cursor-pointer ${
              isLiked
                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 font-semibold'
                : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-800'
            }`}
          >
            <Sparkles
              size={18}
              strokeWidth={1.9}
              className={`transition-transform ${isLiked ? 'fill-amber-400 text-amber-500 scale-110' : ''}`}
            />
            <span>{isLiked ? 'Resonated' : 'Resonate'}</span>
          </button>

          {/* 2. Dialogue / Comments */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              handleLoadComments()
            }}
            aria-label={`Conversation. ${commentCount} thoughts shared`}
            className="flex items-center gap-1.5 py-1 px-2 rounded-full text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors active:scale-95 cursor-pointer"
          >
            <MessageCircle size={18} strokeWidth={1.8} className="-scale-x-100" />
            {commentCount > 0 && <span className="font-semibold">{commentCount}</span>}
          </button>

          {/* 3. Share Thought */}
          <div className="relative">
            <button
              type="button"
              onClick={handleSharePost}
              aria-label="Share thought"
              className="p-1.5 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-full transition-colors active:scale-90 cursor-pointer"
            >
              <Share2 size={17} strokeWidth={1.8} />
            </button>
            {showCopiedToast && (
              <span className="absolute -top-7 left-1/2 -translate-x-1/2 px-2.5 py-0.5 bg-gray-900 text-white text-[10px] rounded-full whitespace-nowrap shadow-md pointer-events-none animate-in fade-in zoom-in-95 duration-150">
                Thought link copied!
              </span>
            )}
          </div>

          {/* 4. Echo / Repost */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              handleToggleRepost()
            }}
            aria-label={`Echo thought. ${repostCount} echoes`}
            aria-pressed={isReposted}
            className={`p-1.5 rounded-full transition-colors active:rotate-45 cursor-pointer ${
              isReposted
                ? 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/30'
                : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-800'
            }`}
            title="Echo thought"
          >
            <Repeat size={17} strokeWidth={1.8} />
          </button>
        </div>

        {/* Right side: Views Analytics & Bookmark */}
        <div className="flex items-center gap-2">
          {/* Private Analytics for Owner */}
          {isOwner && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setShowInsightsModal(true)
              }}
              title="Private Post Analytics"
              className="flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/30 transition-colors cursor-pointer"
            >
              <BarChart2 size={15} strokeWidth={2} />
              <span>{viewCount}</span>
            </button>
          )}

          {/* Bookmark / Save */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              handleToggleSave()
            }}
            aria-label="Save thought"
            aria-pressed={isSaved}
            className={`p-1.5 rounded-full transition-colors active:scale-110 cursor-pointer ${
              isSaved ? 'text-gray-900 dark:text-gray-100' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-800'
            }`}
          >
            <Bookmark
              size={18}
              strokeWidth={1.8}
              fill={isSaved ? 'currentColor' : 'none'}
            />
          </button>
        </div>
      </div>

      {/* ── 3. Resonance Indicator & Dialogue Summary ── */}
      <div className="px-4 pb-3 space-y-1 text-xs">
        {/* Subtle Resonance state (Zero vanity pressure: never displays public like counts like '1,420 likes') */}
        {isLiked && (
          <div className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400 font-medium">
            <Sparkles size={12} className="fill-amber-400 text-amber-500" />
            <span>This thought resonated with you</span>
          </div>
        )}

        {/* View all comments / dialogue link */}
        {commentCount > 0 && !showComments && (
          <button
            type="button"
            onClick={handleLoadComments}
            className="text-gray-500 dark:text-gray-400 text-xs hover:text-brand-600 dark:hover:text-brand-400 pt-0.5 block cursor-pointer transition-colors"
          >
            View conversation ({commentCount} {commentCount === 1 ? 'thought' : 'thoughts'})
          </button>
        )}
      </div>

      {/* Comments section */}
      {showComments && (
        <div className="pt-3 border-t border-gray-100 space-y-3">
          {replyToComment && (
            <div className="flex items-center justify-between bg-purple-50 text-purple-700 text-xs px-3 py-1.5 rounded-lg border border-purple-100">
              <span>Replying to <strong>@{replyToComment.username}</strong></span>
              <button
                type="button"
                onClick={() => setReplyToComment(null)}
                className="text-purple-500 hover:text-purple-800 font-bold ml-2"
              >
                ✕
              </button>
            </div>
          )}

          <div className="relative">
            <MentionAutocomplete
              query={mentionQuery ?? ''}
              visible={isMentioning}
              onSelect={handleSelectMention}
            />
            <form onSubmit={handleAddComment} className="space-y-1.5">
              <div className="flex items-end gap-2">
                <textarea
                  ref={commentTextareaRef}
                  rows={1}
                  placeholder={
                    replyToComment
                      ? `Replying to @${replyToComment.username}…`
                      : isMaskedComment
                      ? "Write a thought anonymously as Masked Voice…"
                      : "Write a thought… (use @ to mention)"
                  }
                  value={commentText}
                  onChange={(e) => {
                    setCommentText(e.target.value)
                    e.target.style.height = 'auto'
                    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      handleAddComment()
                    }
                  }}
                  className="input-field text-xs py-2 flex-1 resize-none max-h-28 overflow-y-auto leading-relaxed"
                  autoFocus={!!replyToComment}
                />
                <button
                  type="button"
                  disabled={lockedThreadMode !== null}
                  onClick={() => {
                    if (lockedThreadMode === null) setIsMaskedComment(!isMaskedComment)
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all disabled:opacity-60 disabled:cursor-not-allowed ${
                    isMaskedComment
                      ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 ring-1 ring-purple-400/50'
                      : 'text-gray-500 hover:text-purple-600 hover:bg-purple-50 dark:hover:bg-slate-800'
                  }`}
                  title={
                    lockedThreadMode
                      ? `Identity locked to ${lockedThreadMode === 'masked' ? 'Mask' : 'Social'} on this thread`
                      : 'Comment as Masked Voice'
                  }
                >
                  <EyeOff size={14} />
                  <span className="hidden sm:inline">{isMaskedComment ? 'Masked' : 'Mask'}</span>
                </button>
                <button
                  type="submit"
                  disabled={submittingComment || !commentText.trim()}
                  className="btn-primary text-xs py-2 px-3"
                >
                  {replyToComment ? 'Reply' : 'Post'}
                </button>
              </div>
              {lockedThreadMode && (
                <p className="text-[10px] text-gray-400 flex items-center gap-1">
                  <EyeOff size={10} />
                  <span>
                    Locked to {lockedThreadMode === 'masked' ? 'Masked' : 'Social'} identity on this thread to prevent identity leaks.
                  </span>
                </p>
              )}
            </form>
          </div>

          {loadingFytroReply && (
            <div className="p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/40 text-xs text-indigo-700 dark:text-indigo-300 flex items-center gap-2">
              <Sparkles size={13} className="animate-pulse" />
              <span>Fytro is analyzing the thread...</span>
            </div>
          )}

          {fytroThreadReplies.map((fr) => (
            <div
              key={fr.id}
              className="p-3 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/50 space-y-1 text-xs"
            >
              <div className="flex items-center gap-1.5 font-bold text-indigo-700 dark:text-indigo-300">
                <Sparkles size={12} />
                <span>Fytro AI Thread Co-Pilot</span>
              </div>
              <p className="text-gray-800 dark:text-slate-200 leading-relaxed">{fr.reply}</p>
            </div>
          ))}

          {loadingComments ? (
            <p className="text-xs text-gray-400 text-center py-2">Loading comments…</p>
          ) : comments.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-2">No comments yet. Be the first!</p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {/* Comment Sorting Selector */}
              <div className="flex items-center justify-between pb-1 border-b border-gray-100 dark:border-slate-800 text-[11px]">
                <span className="font-semibold text-gray-400 uppercase tracking-wider">Comments</span>
                <div className="flex items-center gap-1 bg-gray-100 dark:bg-slate-800 p-0.5 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setCommentSort('newest')}
                    className={`px-2 py-0.5 rounded-md font-medium transition-colors ${
                      commentSort === 'newest'
                        ? 'bg-white dark:bg-slate-700 text-gray-900 dark:text-white shadow-xs font-semibold'
                        : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
                    }`}
                  >
                    Newest
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommentSort('top')}
                    className={`px-2 py-0.5 rounded-md font-medium transition-colors ${
                      commentSort === 'top'
                        ? 'bg-white dark:bg-slate-700 text-gray-900 dark:text-white shadow-xs font-semibold'
                        : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
                    }`}
                  >
                    Top
                  </button>
                </div>
              </div>

              {/* Separate top-level comments and nested replies */}
              {comments
                .filter((c) => !c.parent_id)
                .sort((a, b) => {
                  if (commentSort === 'top') {
                    const diff = (b.likeCount || 0) - (a.likeCount || 0)
                    if (diff !== 0) return diff
                  }
                  return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                })
                .map((comment) => {
                  const replies = comments.filter((r) => r.parent_id === comment.id)
                  const canDelete = currentUserId && (currentUserId === comment.author_id || currentUserId === post.authorId)
                  return (
                    <div key={comment.id} className="space-y-1.5">
                      {/* Top level comment */}
                      <div className="bg-gray-50 dark:bg-slate-800/60 p-2.5 rounded-lg space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex gap-2 text-xs flex-1">
                            {comment.is_masked ? (
                              <span className="font-semibold text-purple-700 dark:text-purple-300 flex items-center gap-1 flex-shrink-0">
                                <span>🎭</span>
                                <span>{comment.masked_persona || 'Masked Voice'}</span>
                              </span>
                            ) : (
                              <Link
                                href={`/@${comment.author?.username || 'user'}`}
                                className="font-semibold text-gray-900 dark:text-gray-100 hover:text-brand-600 transition-colors flex-shrink-0"
                                onClick={(e) => e.stopPropagation()}
                              >
                                @{comment.author?.username || 'user'}
                              </Link>
                            )}
                            <div className="text-gray-700 dark:text-gray-200 flex-1 whitespace-pre-line">
                              <FormattedText text={comment.content} />
                            </div>
                          </div>
                          {/* Comment Like Button */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleToggleLikeComment(comment.id)
                            }}
                            className={`flex items-center gap-1 text-[11px] font-medium transition-colors p-1 rounded-md hover:bg-gray-200/50 dark:hover:bg-slate-700/50 ${
                              comment.isLikedByMe ? 'text-red-500 font-bold' : 'text-gray-400 hover:text-red-500'
                            }`}
                            title={comment.isLikedByMe ? 'Unlike comment' : 'Like comment'}
                          >
                            <Heart size={14} className={comment.isLikedByMe ? 'fill-current text-red-500' : ''} />
                            {(comment.likeCount || 0) > 0 && <span>{comment.likeCount}</span>}
                          </button>
                        </div>
                        <div className="flex items-center justify-between pt-0.5 text-[11px] text-gray-400 dark:text-gray-500">
                          <div className="flex items-center gap-3">
                            <span>{new Date(comment.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setReplyToComment({ id: comment.id, username: comment.author?.username || 'user' })
                                setCommentText(`@${comment.author?.username || 'user'} `)
                              }}
                              className="font-semibold text-brand-600 hover:underline"
                            >
                              Reply
                            </button>
                          </div>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteComment(comment.id)}
                              className="text-gray-400 hover:text-red-500 transition-colors p-0.5"
                              title="Delete comment"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Nested Replies */}
                      {replies.length > 0 && (
                        <div className="pl-5 border-l-2 border-purple-200 dark:border-purple-900 space-y-1.5 ml-2">
                          {replies.map((reply) => {
                            const canDeleteReply = currentUserId && (currentUserId === reply.author_id || currentUserId === post.authorId)
                            return (
                              <div key={reply.id} className="bg-purple-50/50 dark:bg-purple-950/20 p-2 rounded-lg space-y-1">
                                <div className="flex items-start justify-between gap-2 text-xs">
                                  <div className="flex gap-2 flex-1">
                                    {reply.is_masked ? (
                                      <span className="font-semibold text-purple-700 dark:text-purple-300 flex items-center gap-1 flex-shrink-0">
                                        <span>🎭</span>
                                        <span>{reply.masked_persona || 'Masked Voice'}</span>
                                      </span>
                                    ) : (
                                      <Link
                                        href={`/@${reply.author?.username || 'user'}`}
                                        className="font-semibold text-purple-900 dark:text-purple-300 hover:text-brand-600 transition-colors flex-shrink-0"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        @{reply.author?.username || 'user'}
                                      </Link>
                                    )}
                                    <div className="text-gray-700 dark:text-gray-200 flex-1 whitespace-pre-line">
                                      <FormattedText text={reply.content} />
                                    </div>
                                  </div>
                                  {/* Reply Like Button */}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleToggleLikeComment(reply.id)
                                    }}
                                    className={`flex items-center gap-1 text-[11px] font-medium transition-colors p-1 rounded-md hover:bg-purple-100/50 dark:hover:bg-purple-900/50 ${
                                      reply.isLikedByMe ? 'text-red-500 font-bold' : 'text-gray-400 hover:text-red-500'
                                    }`}
                                    title={reply.isLikedByMe ? 'Unlike reply' : 'Like reply'}
                                  >
                                    <Heart size={13} className={reply.isLikedByMe ? 'fill-current text-red-500' : ''} />
                                    {(reply.likeCount || 0) > 0 && <span>{reply.likeCount}</span>}
                                  </button>
                                </div>
                                <div className="flex items-center justify-between text-[10px] text-gray-400 dark:text-gray-500">
                                  <span>{new Date(reply.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}</span>
                                  {canDeleteReply && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteComment(reply.id)}
                                      className="text-gray-400 hover:text-red-500 transition-colors p-0.5"
                                      title="Delete reply"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
            </div>
          )}
        </div>
      )}

      {/* Post Progression & Insights Modal */}
      {showInsightsModal && (
        <PostInsightsModal post={post} currentUserId={currentUserId} onClose={() => setShowInsightsModal(false)} />
      )}

      {/* Guest Auth Modal for unauthenticated actions */}
      <GuestAuthModal
        isOpen={guestAuthOpen}
        onClose={() => setGuestAuthOpen(false)}
        actionTitle={guestModalContext.title}
        actionDescription={guestModalContext.desc}
      />
    </article>
  )
}
