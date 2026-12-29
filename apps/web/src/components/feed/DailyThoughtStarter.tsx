'use client'
import { toast } from '@/components/common/ToastProvider'

import React, { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
  ChevronRight,
  X,
  MessageCircle,
  Repeat,
  Bookmark,
  Share2,
  Heart,
  Send,
  Loader2,
  Check,
  ChevronDown,
  ChevronUp,
  CornerDownRight,
} from 'lucide-react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import type { DailyThoughtPrompt, PromptComment } from '@private-voices/shared'
import { getScopedMaskPersona } from '@private-voices/shared'

const FALLBACK_PROMPTS: Array<Omit<DailyThoughtPrompt, 'id' | 'isActive'>> = [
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

export default function DailyThoughtStarter(): React.JSX.Element | null {
  const supabase = createSupabaseBrowserClient()

  const [currentPrompt, setCurrentPrompt] = useState<DailyThoughtPrompt | null>(null)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [dismissed, setDismissed] = useState(false)

  // Interaction States
  const [isReacted, setIsReacted] = useState(false)
  const [reactionCount, setReactionCount] = useState(0)
  const [isSaved, setIsSaved] = useState(false)
  const [saveCount, setSaveCount] = useState(0)
  const [isReshared, setIsReshared] = useState(false)
  const [reshareCount, setReshareCount] = useState(0)

  // Conversation / Comment Tray States
  const [showConversation, setShowConversation] = useState(false)
  const [comments, setComments] = useState<PromptComment[]>([])
  const [commentsLoading, setCommentsLoading] = useState(false)
  const [newComment, setNewComment] = useState('')
  const [submittingComment, setSubmittingComment] = useState(false)
  const [commentIsMasked, setCommentIsMasked] = useState(false)
  const [commentMaskedPersona, setCommentMaskedPersona] = useState('Thoughtful Owl')
  const [replyingTo, setReplyingTo] = useState<PromptComment | null>(null)
  const commentInputRef = React.useRef<HTMLTextAreaElement | null>(null)

  // Copy Link Alert State
  const [copiedLink, setCopiedLink] = useState(false)

  // Check auth user
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setCurrentUserId(data.user.id)
      }
    })
  }, [supabase])

  // Load Prompt of the Day
  useEffect(() => {
    const isDismissed = sessionStorage.getItem('pv_thought_starter_dismissed') === 'true'
    if (isDismissed) {
      setDismissed(true)
      return
    }

    async function fetchTodayPrompt() {
      try {
        // 1. First, call the automatic daily refresher RPC if available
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

        // 2. Check for prompt scheduled for today
        const { data: dbPrompt } = await supabase
          .from('daily_thought_prompts')
          .select('id, tag, prompt, icon, active_date, is_active')
          .eq('is_active', true)
          .eq('active_date', todayStr)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()

        if (dbPrompt) {
          setCurrentPrompt({
            id: dbPrompt.id,
            tag: dbPrompt.tag,
            prompt: dbPrompt.prompt,
            icon: dbPrompt.icon,
            activeDate: dbPrompt.active_date,
            isActive: dbPrompt.is_active,
          })
          return
        }
      } catch {
        // Fall back to local rotation if database query fails or table not yet migrated
      }

      // 3. Fallback based on day of year (rotates cleanly across all 30 days)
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

    fetchTodayPrompt()
  }, [supabase])

  // Fetch reactions, saves, reshares & comment counts for this prompt
  const fetchPromptInteractions = useCallback(async () => {
    if (!currentPrompt || currentPrompt.id.startsWith('fallback-')) return

    try {
      // 1. Reactions (Likes)
      const { count: reactCount } = await supabase
        .from('prompt_reactions')
        .select('*', { count: 'exact', head: true })
        .eq('prompt_id', currentPrompt.id)

      setReactionCount(reactCount || 0)

      if (currentUserId) {
        const { data: myReact } = await supabase
          .from('prompt_reactions')
          .select('user_id')
          .eq('prompt_id', currentPrompt.id)
          .eq('user_id', currentUserId)
          .maybeSingle()
        setIsReacted(Boolean(myReact))
      }

      // 2. Saves (Bookmarks)
      const { count: sCount } = await supabase
        .from('prompt_saves')
        .select('*', { count: 'exact', head: true })
        .eq('prompt_id', currentPrompt.id)

      setSaveCount(sCount || 0)

      if (currentUserId) {
        const { data: mySave } = await supabase
          .from('prompt_saves')
          .select('user_id')
          .eq('prompt_id', currentPrompt.id)
          .eq('user_id', currentUserId)
          .maybeSingle()
        setIsSaved(Boolean(mySave))
      }

      // 3. Reshares
      const { count: rCount } = await supabase
        .from('prompt_reshares')
        .select('*', { count: 'exact', head: true })
        .eq('prompt_id', currentPrompt.id)

      setReshareCount(rCount || 0)

      if (currentUserId) {
        const { data: myReshare } = await supabase
          .from('prompt_reshares')
          .select('user_id')
          .eq('prompt_id', currentPrompt.id)
          .eq('user_id', currentUserId)
          .maybeSingle()
        setIsReshared(Boolean(myReshare))
      }
    } catch (err) {
      console.error('Error loading prompt interactions:', err)
    }
  }, [currentPrompt, currentUserId, supabase])

  useEffect(() => {
    fetchPromptInteractions()
  }, [fetchPromptInteractions])

  // Load comments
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
        const mapped: PromptComment[] = data.map((c: any) => ({
          id: c.id,
          promptId: c.prompt_id,
          authorId: c.author_id,
          parentId: c.parent_id ?? null,
          content: c.content,
          isMasked: c.is_masked,
          maskedPersona: c.masked_persona,
          createdAt: c.created_at,
          updatedAt: c.updated_at,
          author: c.author
            ? {
                id: c.author.id,
                username: c.author.username,
                displayName: c.author.display_name,
                avatarUrl: c.author.avatar_url,
              }
            : undefined,
        }))
        setComments(mapped)
      }
    } catch (err) {
      console.error('Error loading prompt comments:', err)
    } finally {
      setCommentsLoading(false)
    }
  }, [currentPrompt, supabase])

  const toggleConversation = () => {
    const next = !showConversation
    setShowConversation(next)
    if (next && comments.length === 0) {
      loadComments()
    }
  }

  // Handle Like / Resonate toggle
  const handleToggleReaction = async () => {
    if (!currentUserId) {
      toast('Please log in to like this Thought of the Day.')
      return
    }
    if (!currentPrompt || currentPrompt.id.startsWith('fallback-')) return

    const prevReacted = isReacted
    const prevCount = reactionCount
    setIsReacted(!prevReacted)
    setReactionCount(prevReacted ? Math.max(0, prevCount - 1) : prevCount + 1)

    try {
      if (prevReacted) {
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
      setIsReacted(prevReacted)
      setReactionCount(prevCount)
    }
  }

  // Handle Save / Bookmark toggle
  const handleToggleSave = async () => {
    if (!currentUserId) {
      toast('Please log in to save this Thought of the Day.')
      return
    }
    if (!currentPrompt || currentPrompt.id.startsWith('fallback-')) return

    const prevSaved = isSaved
    const prevCount = saveCount
    setIsSaved(!prevSaved)
    setSaveCount(prevSaved ? Math.max(0, prevCount - 1) : prevCount + 1)

    try {
      if (prevSaved) {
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
      setIsSaved(prevSaved)
      setSaveCount(prevCount)
    }
  }

  // Handle Reshare toggle
  const handleToggleReshare = async () => {
    if (!currentUserId) {
      toast('Please log in to reshare.')
      return
    }
    if (!currentPrompt || currentPrompt.id.startsWith('fallback-')) return

    const prevReshared = isReshared
    const prevCount = reshareCount
    setIsReshared(!prevReshared)
    setReshareCount(prevReshared ? Math.max(0, prevCount - 1) : prevCount + 1)

    try {
      if (prevReshared) {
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
      setIsReshared(prevReshared)
      setReshareCount(prevCount)
    }
  }

  // Handle Share Link
  const handleCopyShareLink = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : ''
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(url)
        setCopiedLink(true)
        setTimeout(() => setCopiedLink(false), 2000)
      }
    } catch {}
  }

  // Handle post comment to prompt conversation
  const handleSubmitComment = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!newComment.trim() || !currentUserId || !currentPrompt) return
    if (currentPrompt.id.startsWith('fallback-')) {
      toast('This prompt is in offline preview mode. Start a thought above to share!')
      return
    }

    setSubmittingComment(true)
    const replyTargetName = replyingTo
      ? replyingTo.isMasked
        ? replyingTo.maskedPersona || 'Masked Voice'
        : replyingTo.author?.displayName || 'Member'
      : null
    try {
      const selectCols = `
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
      `
      const maskedPersonaVal = commentIsMasked
        ? getScopedMaskPersona(currentUserId, `prompt:${currentPrompt.id}`)
        : null

      let { data, error } = await supabase
        .from('prompt_comments')
        .insert({
          prompt_id: currentPrompt.id,
          author_id: currentUserId,
          parent_id: replyingTo?.id ?? null,
          content: newComment.trim(),
          is_masked: commentIsMasked,
          masked_persona: maskedPersonaVal,
        })
        .select(selectCols)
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
            masked_persona: maskedPersonaVal,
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
      }
    } catch (err: any) {
      toast(err.message || 'Could not post conversation comment')
    } finally {
      setSubmittingComment(false)
    }
  }

  if (dismissed || !currentPrompt) return null

  function handleDismiss() {
    setDismissed(true)
    sessionStorage.setItem('pv_thought_starter_dismissed', 'true')
  }

  const encodedPrompt = encodeURIComponent(`💭 [${currentPrompt.tag}]\n"${currentPrompt.prompt}"\n\n`)

  return (
    <div className="relative p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-amber-500/[0.08] via-brand-500/[0.04] to-purple-500/[0.08] dark:from-amber-500/[0.1] dark:via-brand-950/25 dark:to-[#13111f] border border-amber-200/60 dark:border-amber-400/15 shadow-sm overflow-hidden transition-colors">
      {/* Decorative Aura background */}
      <div className="absolute top-0 right-0 -mt-6 -mr-6 w-32 h-32 bg-gradient-to-br from-amber-400/20 to-purple-500/20 rounded-full blur-xl pointer-events-none" />

      {/* Top Bar: Tag & Dismiss */}
      <div className="relative flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xl">{currentPrompt.icon}</span>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] uppercase font-bold tracking-wider text-amber-700 dark:text-amber-400">
              {currentPrompt.tag}
            </span>
            <span className="text-[10px] text-gray-400 dark:text-gray-500">• Today's Thought</span>
          </div>
        </div>

        <button
          onClick={handleDismiss}
          className="p-1 -mr-1 -mt-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-full transition-colors cursor-pointer"
          title="Dismiss for today"
        >
          <X size={15} />
        </button>
      </div>

      {/* Thought Prompt Text */}
      <p className="relative mt-2.5 text-base sm:text-lg font-semibold text-gray-900 dark:text-gray-100 leading-snug">
        "{currentPrompt.prompt}"
      </p>

      {/* Primary Action & Conversation Bar */}
      <div className="relative mt-4 flex items-center justify-between pt-3 border-t border-amber-200/40 dark:border-slate-800/80">
        {/* Interaction Action Icons: Like, Reshare, Save, Conversation */}
        <div className="flex items-center gap-1 sm:gap-2">
          {/* 1. Like / Resonate */}
          <button
            type="button"
            onClick={handleToggleReaction}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              isReacted
                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 font-bold'
                : 'text-gray-500 dark:text-gray-400 hover:bg-black/5 dark:hover:bg-white/5'
            }`}
            title={isReacted ? 'Unlike Thought' : 'Like / Resonate'}
          >
            <Heart size={15} className={isReacted ? 'fill-current text-rose-500' : ''} />
            {reactionCount > 0 && <span>{reactionCount}</span>}
          </button>

          {/* 2. Reshare */}
          <button
            type="button"
            onClick={handleToggleReshare}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              isReshared
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold'
                : 'text-gray-500 dark:text-gray-400 hover:bg-black/5 dark:hover:bg-white/5'
            }`}
            title={isReshared ? 'Undo Reshare' : 'Reshare Thought'}
          >
            <Repeat size={15} className={isReshared ? 'text-emerald-500' : ''} />
            {reshareCount > 0 && <span>{reshareCount}</span>}
          </button>

          {/* 3. Save / Bookmark */}
          <button
            type="button"
            onClick={handleToggleSave}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              isSaved
                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold'
                : 'text-gray-500 dark:text-gray-400 hover:bg-black/5 dark:hover:bg-white/5'
            }`}
            title={isSaved ? 'Remove from Saved' : 'Save Thought'}
          >
            <Bookmark size={15} className={isSaved ? 'fill-current text-amber-500' : ''} />
            {saveCount > 0 && <span>{saveCount}</span>}
          </button>

          {/* 4. Conversation Tray Toggle */}
          <button
            type="button"
            onClick={toggleConversation}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              showConversation
                ? 'bg-purple-600 text-white shadow-xs'
                : 'text-purple-700 dark:text-purple-300 bg-purple-500/10 hover:bg-purple-500/20'
            }`}
            title="Open Thought Discussion"
          >
            <MessageCircle size={15} />
            <span>Discussion</span>
            {comments.length > 0 && <span className="ml-0.5">({comments.length})</span>}
            {showConversation ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>

          {/* 5. Copy Link */}
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="p-1.5 rounded-full text-gray-500 dark:text-gray-400 hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
            title="Share Link"
          >
            {copiedLink ? <Check size={14} className="text-emerald-500" /> : <Share2 size={14} />}
          </button>
        </div>

        {/* Create Post from Thought Button */}
        <Link
          href={`/create?initialContent=${encodedPrompt}`}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gray-900 dark:bg-white text-white dark:text-gray-950 text-xs font-bold hover:opacity-90 active:scale-95 transition-all shadow-xs"
        >
          <span>Create Post</span>
          <ChevronRight size={13} strokeWidth={2.5} />
        </Link>
      </div>

      {/* ─── Expandable Conversation Area ─── */}
      {showConversation && (
        <div className="relative mt-4 pt-4 border-t border-amber-200/50 dark:border-slate-800/80 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-purple-900 dark:text-purple-300 flex items-center gap-1.5">
              <span>💬</span>
              <span>Thought Reflections & Dialogue</span>
            </h4>
            <span className="text-[11px] text-gray-500 dark:text-gray-400">
              {comments.length} {comments.length === 1 ? 'reflection' : 'reflections'}
            </span>
          </div>

          {/* Comments List */}
          {commentsLoading ? (
            <div className="py-4 text-center">
              <Loader2 size={18} className="animate-spin text-purple-600 mx-auto" />
            </div>
          ) : comments.length === 0 ? (
            <div className="py-3 px-4 rounded-2xl bg-white/40 dark:bg-slate-900/40 text-center border border-dashed border-amber-300/40 dark:border-slate-700/50">
              <p className="text-xs text-gray-500 dark:text-gray-400">
                No reflections shared yet. Be the first to start the conversation!
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {(() => {
                const byId = new Set(comments.map((c) => c.id))
                const repliesMap = new Map<string, PromptComment[]>()
                const topLevel: PromptComment[] = []
                for (const c of comments) {
                  if (c.parentId && byId.has(c.parentId)) {
                    const list = repliesMap.get(c.parentId) || []
                    list.push(c)
                    repliesMap.set(c.parentId, list)
                  } else {
                    topLevel.push(c)
                  }
                }
                const renderCard = (comment: PromptComment, isReply = false) => {
                  const displayName = comment.isMasked
                    ? comment.maskedPersona || 'Masked Voice'
                    : comment.author?.displayName || 'Community Member'
                  return (
                    <div
                      key={comment.id}
                      className={`p-3 rounded-2xl border text-xs shadow-2xs space-y-1.5 ${
                        isReply
                          ? 'bg-purple-50/60 dark:bg-slate-900/45 border-purple-200/50 dark:border-purple-900/40'
                          : 'bg-white/70 dark:bg-slate-900/60 border-amber-200/40 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 flex items-center justify-center font-bold text-[10px] overflow-hidden">
                            {comment.isMasked ? (
                              '🎭'
                            ) : comment.author?.avatarUrl ? (
                              <Image
                                src={comment.author.avatarUrl}
                                alt={comment.author.displayName}
                                width={24}
                                height={24}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              comment.author?.displayName?.charAt(0).toUpperCase() || 'U'
                            )}
                          </div>
                          <span className="font-bold text-gray-900 dark:text-gray-100">
                            {displayName}
                          </span>
                          {comment.isMasked && (
                            <span className="text-[10px] bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 px-1.5 py-0.2 rounded-full font-semibold">
                              Masked
                            </span>
                          )}
                        </div>

                        <span className="text-[10px] text-gray-400">
                          {new Date(comment.createdAt).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </div>

                      <p className="text-gray-800 dark:text-gray-200 leading-relaxed pl-8">
                        {comment.content}
                      </p>

                      <div className="pl-8 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyingTo(comment)
                            setTimeout(() => commentInputRef.current?.focus(), 40)
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 dark:text-purple-300 hover:text-purple-900 dark:hover:text-purple-200 cursor-pointer"
                        >
                          <CornerDownRight size={11} />
                          <span>Reply</span>
                        </button>
                      </div>
                    </div>
                  )
                }

                return topLevel.map((comment) => {
                  const childReplies = repliesMap.get(comment.id) || []
                  return (
                    <div key={comment.id} className="space-y-1.5">
                      {renderCard(comment, false)}
                      {childReplies.length > 0 && (
                        <div className="ml-5 pl-3 border-l-2 border-purple-200/70 dark:border-purple-800/50 space-y-1.5">
                          {childReplies.map((r) => renderCard(r, true))}
                        </div>
                      )}
                    </div>
                  )
                })
              })()}
            </div>
          )}

          {/* New Comment Composer Form */}
          <form
            onSubmit={async (e) => {
              await handleSubmitComment(e)
              setReplyingTo(null)
            }}
            className="pt-1 space-y-2"
          >
            {replyingTo && (
              <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-purple-500/10 border border-purple-300/40 dark:border-purple-700/40 text-[11px] text-purple-900 dark:text-purple-200">
                <span className="flex items-center gap-1.5 font-medium truncate">
                  <CornerDownRight size={12} className="text-purple-600 dark:text-purple-400 shrink-0" />
                  <span>
                    Replying to{' '}
                    <strong>
                      {replyingTo.isMasked
                        ? replyingTo.maskedPersona || 'Masked Voice'
                        : replyingTo.author?.displayName || 'Community Member'}
                    </strong>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  className="p-0.5 rounded-full hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 cursor-pointer"
                  aria-label="Cancel reply"
                >
                  <X size={12} />
                </button>
              </div>
            )}
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-gray-500 dark:text-gray-400 font-medium">Add your perspective</span>

              {/* Masked Voice Option */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCommentIsMasked(!commentIsMasked)}
                  className={`flex items-center gap-1 font-bold px-2 py-0.5 rounded-lg transition-colors cursor-pointer ${
                    commentIsMasked
                      ? 'bg-purple-600 text-white'
                      : 'text-gray-500 hover:text-purple-600 dark:text-gray-400'
                  }`}
                >
                  <span>🎭</span>
                  <span>{commentIsMasked ? 'Masked' : 'Reveal'}</span>
                </button>

                {commentIsMasked && (
                  <select
                    value={commentMaskedPersona}
                    onChange={(e) => setCommentMaskedPersona(e.target.value)}
                    className="text-[11px] bg-white dark:bg-slate-800 border border-purple-200 dark:border-purple-800 rounded-lg px-2 py-0.5 text-purple-900 dark:text-purple-200 font-semibold focus:outline-none cursor-pointer"
                  >
                    <option value="Thoughtful Owl">🦉 Owl</option>
                    <option value="Quiet Thinker">🌙 Thinker</option>
                    <option value="Curious Fox">🦊 Fox</option>
                    <option value="Gentle Breeze">🍃 Breeze</option>
                    <option value="Masked Voice">🎭 Masked</option>
                  </select>
                )}
              </div>
            </div>

            <div className="flex items-end gap-2">
              <textarea
                ref={commentInputRef}
                rows={1}
                placeholder={
                  commentIsMasked
                    ? `Reply as ${commentMaskedPersona}...`
                    : 'Share a thoughtful perspective...'
                }
                value={newComment}
                onChange={(e) => {
                  setNewComment(e.target.value)
                  e.target.style.height = 'auto'
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSubmitComment()
                    e.currentTarget.style.height = 'auto'
                  }
                }}
                className="flex-1 px-3.5 py-2 text-xs bg-white dark:bg-slate-900 border border-amber-300/60 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-purple-500 text-gray-900 dark:text-gray-100 placeholder-gray-400 resize-none max-h-28 overflow-y-auto leading-relaxed"
              />

              <button
                type="submit"
                disabled={submittingComment || !newComment.trim()}
                className="px-3.5 py-2 rounded-2xl bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white font-bold text-xs flex items-center gap-1 shadow-xs transition-all cursor-pointer"
              >
                {submittingComment ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <>
                    <span>Reply</span>
                    <Send size={12} />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
