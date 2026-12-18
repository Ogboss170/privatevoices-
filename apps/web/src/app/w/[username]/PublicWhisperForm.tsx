'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { ModerationService } from '@/lib/moderation/moderation.service'
import { PlatformBadge } from '@/components/common/PlatformBadge'

interface RecipientProfile {
  id: string
  username: string
  display_name: string
  avatar_url?: string | null
  bio?: string | null
  is_verified?: boolean | null
}

interface Props {
  recipient: RecipientProfile | null
  cleanUsername: string
  whisperVisibility: string
  allowNonMembers?: boolean
  requireModeration?: boolean
  blockedWords?: string[]
  isSignedIn?: boolean
}

export default function PublicWhisperForm({
  recipient,
  cleanUsername,
  whisperVisibility,
  allowNonMembers = true,
  requireModeration = false,
  blockedWords = [],
  isSignedIn = false,
}: Props) {
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [shieldChecking, setShieldChecking] = useState(false)
  const [shieldNotice, setShieldNotice] = useState<{ safe: boolean; sanitizedText?: string } | null>(null)

  const maxLength = 500

  async function handleShieldCheck() {
    if (!content.trim() || shieldChecking) return
    setShieldChecking(true)
    setShieldNotice(null)
    try {
      const res = await fetch('/api/fytro/shield', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: content.trim() }),
      })
      if (res.ok) {
        const data = await res.json()
        setShieldNotice({
          safe: Boolean(data.safe),
          sanitizedText: data.sanitizedText,
        })
      }
    } catch {
      // ignore optional shield failure
    } finally {
      setShieldChecking(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!content.trim() || !recipient) return

    // Client/session rate limiting & duplicate spam detection (max 3 per 60s)
    if (typeof window !== 'undefined') {
      try {
        const raw = sessionStorage.getItem('pv_whisper_rl')
        const parsed = raw ? (JSON.parse(raw) as { ts: number[]; lastText?: string }) : { ts: [] }
        const now = Date.now()
        const recent = (parsed.ts || []).filter((t) => now - t < 60_000)
        if (recent.length >= 3) {
          setError('You are sending Whispers too quickly. Please wait a minute before trying again.')
          return
        }
        if (parsed.lastText && parsed.lastText === content.trim().toLowerCase() && recent.length > 0) {
          setError('Duplicate Whisper detected. Please avoid sending repeated spam messages.')
          return
        }
        sessionStorage.setItem(
          'pv_whisper_rl',
          JSON.stringify({ ts: [...recent, now], lastText: content.trim().toLowerCase() })
        )
      } catch {
        // ignore storage errors
      }
    }

    // Custom recipient word/topic filter check
    if (blockedWords.length > 0) {
      const lower = content.trim().toLowerCase()
      const matched = blockedWords.find((w) => w.trim() && lower.includes(w.trim().toLowerCase()))
      if (matched) {
        setError(`This message contains a word or topic filtered by @${recipient.username}.`)
        return
      }
    }

    setLoading(true)
    setError(null)

    // Run Server-side Moderation Engine Pipeline for Anonymous Whisper
    const evalResult = await ModerationService.checkAndProcessContent({
      targetType: 'whisper',
      targetId: recipient.id,
      content: content.trim(),
      isAnonymousWhisper: true,
    })

    if (evalResult.action === 'BLOCK') {
      setError(evalResult.reason || 'This whisper contains prohibited or harmful content and cannot be delivered.')
      setLoading(false)
      return
    }

    let delivered = false

    // 1. Try sending via NestJS API if NEXT_PUBLIC_API_URL is available
    if (process.env.NEXT_PUBLIC_API_URL) {
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/whispers/${cleanUsername}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: content.trim() }),
        })
        if (res.ok) {
          delivered = true
        } else {
          const errData = await res.json()
          setError(errData.message || 'Failed to send whisper.')
          setLoading(false)
          return
        }
      } catch {
        // Fallback to Supabase below
      }
    }

    // 2. Fallback directly to Supabase client
    if (!delivered) {
      const supabase = createSupabaseBrowserClient()
      const baseInsert: any = {
        recipient_id: recipient.id,
        content: content.trim(),
        moderation_status: requireModeration ? 'HOLD_FOR_REVIEW' : evalResult.action,
        is_approved: !requireModeration,
      }
      let { error: insertError } = await supabase.from('whispers').insert(baseInsert)
      if (insertError && /is_approved/i.test(insertError.message)) {
        delete baseInsert.is_approved
        const retry = await supabase.from('whispers').insert(baseInsert)
        insertError = retry.error
      }

      if (insertError) {
        setError('Unable to deliver whisper right now. Please try again.')
        setLoading(false)
        return
      }
    }

    setLoading(false)
    setSent(true)
  }

  if (!recipient) {
    return (
      <div className="bg-white/10 backdrop-blur-xl border border-white/15 rounded-3xl p-8 text-center space-y-4 shadow-2xl">
        <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto text-3xl">
          🔍
        </div>
        <h2 className="text-2xl font-bold text-white">User Not Found</h2>
        <p className="text-gray-300 text-sm">
          We couldn&apos;t find a Private Voices user with the username <span className="font-semibold text-purple-300">@{cleanUsername}</span>.
        </p>
        <Link
          href="/"
          className="inline-block px-6 py-2.5 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white rounded-full font-medium text-sm transition-all shadow-lg"
        >
          Return to Private Voices
        </Link>
      </div>
    )
  }

  if (whisperVisibility === 'nobody') {
    return (
      <div className="bg-white/10 backdrop-blur-xl border border-white/15 rounded-3xl p-8 text-center space-y-4 shadow-2xl">
        <div className="w-16 h-16 bg-amber-500/20 rounded-full flex items-center justify-center mx-auto text-3xl">
          🤫
        </div>
        <h2 className="text-2xl font-bold text-white">Whispers Disabled</h2>
        <p className="text-gray-300 text-sm">
          <span className="font-semibold text-purple-300">@{recipient.username}</span> is currently not accepting anonymous Whispers.
        </p>
        <Link
          href="/"
          className="inline-block px-6 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-full font-medium text-sm transition-all"
        >
          Explore Private Voices
        </Link>
      </div>
    )
  }

  if (!allowNonMembers && !isSignedIn && recipient) {
    return (
      <div className="bg-white/10 backdrop-blur-xl border border-white/15 rounded-3xl p-8 text-center space-y-4 shadow-2xl">
        <div className="w-16 h-16 bg-purple-500/20 rounded-full flex items-center justify-center mx-auto text-3xl">
          🛡️
        </div>
        <h2 className="text-2xl font-bold text-white">Members-Only Anonymous Inbox</h2>
        <p className="text-gray-300 text-sm">
          <span className="font-semibold text-purple-300">@{recipient.username}</span> only accepts anonymous Whispers from signed-in Private Voices members. Your identity remains hidden from the recipient.
        </p>
        <Link
          href="/login"
          className="inline-block px-6 py-2.5 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white rounded-full font-medium text-sm transition-all shadow-lg"
        >
          Sign In to Send Whisper
        </Link>
      </div>
    )
  }

  if (whisperVisibility === 'followers') {
    return (
      <div className="bg-white/10 backdrop-blur-xl border border-white/15 rounded-3xl p-8 text-center space-y-4 shadow-2xl">
        <div className="w-16 h-16 bg-purple-500/20 rounded-full flex items-center justify-center mx-auto text-3xl">
          🔒
        </div>
        <h2 className="text-2xl font-bold text-white">Followers-Only Whispers</h2>
        <p className="text-gray-300 text-sm">
          <span className="font-semibold text-purple-300">@{recipient.username}</span> only accepts Whispers from followers inside Private Voices.
        </p>
        <Link
          href={`/${encodeURIComponent(recipient.username)}`}
          className="inline-block px-6 py-2.5 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white rounded-full font-medium text-sm transition-all shadow-lg"
        >
          View @{recipient.username}&apos;s Profile
        </Link>
      </div>
    )
  }

  if (sent) {
    return (
      <div className="bg-white/10 backdrop-blur-xl border border-white/15 rounded-3xl p-8 text-center space-y-5 shadow-2xl animate-fade-in">
        <div className="w-20 h-20 bg-gradient-to-tr from-purple-500 to-pink-500 rounded-full flex items-center justify-center mx-auto text-4xl shadow-lg shadow-purple-500/30">
          🤫
        </div>
        <div>
          <h2 className="text-2xl font-black text-white">
            {requireModeration ? 'Submitted for Approval!' : 'Whisper Sent!'}
          </h2>
          <p className="text-purple-200 text-sm mt-1">
            {requireModeration
              ? `Your anonymous message is waiting for @${recipient.username}'s approval before appearing.`
              : `Your anonymous message has been delivered to ${recipient.display_name}.`}
          </p>
        </div>

        <div className="p-4 bg-white/5 border border-white/10 rounded-2xl text-xs text-gray-300 leading-relaxed">
          🔒 Your identity is 100% protected. Sender details are never shared with the recipient.
        </div>

        <div className="pt-2 space-y-3">
          <button
            onClick={() => {
              setContent('')
              setSent(false)
            }}
            className="w-full py-3 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-2xl transition-all text-sm"
          >
            Send Another Whisper
          </button>
          <Link
            href="/register"
            className="block w-full py-3 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white font-semibold rounded-2xl transition-all text-sm shadow-lg shadow-purple-500/25"
          >
            Create Your Own Whisper Link
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white/10 backdrop-blur-xl border border-white/15 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
      {/* Recipient Profile Card */}
      <div className="flex items-center space-x-4">
        {recipient.avatar_url ? (
          <img
            src={recipient.avatar_url}
            alt={recipient.display_name}
            className="w-14 h-14 rounded-full object-cover border-2 border-purple-400 shadow-md"
          />
        ) : (
          <div className="w-14 h-14 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white font-extrabold text-xl shadow-md border-2 border-purple-300">
            {recipient.display_name.charAt(0).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className="text-xl font-bold text-white truncate">{recipient.display_name}</h1>
            {recipient.is_verified && <PlatformBadge badgeId="verified" size={18} />}
          </div>
          <p className="text-xs text-purple-300 font-medium">@{recipient.username}</p>
          {recipient.bio && (
            <p className="text-xs text-gray-300 line-clamp-1 mt-0.5">{recipient.bio}</p>
          )}
        </div>
      </div>

      <div className="border-t border-white/10 pt-5 space-y-1">
        <h2 className="text-lg font-extrabold text-white">
          Send an Anonymous Whisper to {recipient.display_name}
        </h2>
        <p className="text-xs text-purple-200">
          Your identity will not be shown to the recipient.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="relative">
          <textarea
            rows={5}
            required
            maxLength={maxLength}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write your Whisper..."
            className="w-full bg-black/40 border border-white/20 focus:border-purple-400 focus:ring-2 focus:ring-purple-400/30 rounded-2xl p-4 text-white placeholder-gray-400 text-sm resize-none outline-none transition-all"
          />
          <div className="absolute right-3 bottom-3 text-[11px] font-mono text-gray-400 bg-black/60 px-2 py-0.5 rounded-md">
            {content.length} / {maxLength}
          </div>
        </div>

        {error && (
          <p className="text-xs text-red-300 bg-red-500/20 border border-red-500/30 rounded-xl p-3">
            {error}
          </p>
        )}

        {shieldNotice && (
          <div className="p-3 rounded-xl bg-white/10 border border-white/15 text-xs text-purple-100 space-y-2">
            <p>
              {shieldNotice.safe
                ? 'Fytro Shield: No obvious personal clues detected.'
                : 'Fytro Shield spotted possible identifying clues in your wording.'}
            </p>
            {shieldNotice.sanitizedText && shieldNotice.sanitizedText !== content && (
              <button
                type="button"
                onClick={() => {
                  setContent(shieldNotice.sanitizedText || content)
                  setShieldNotice(null)
                }}
                className="px-3 py-1 rounded-lg bg-purple-500 hover:bg-purple-600 text-white font-semibold text-[11px]"
              >
                Apply Fytro Mask Rewrite
              </button>
            )}
          </div>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleShieldCheck}
            disabled={shieldChecking || !content.trim()}
            className="px-3.5 py-3.5 bg-white/10 hover:bg-white/20 disabled:opacity-40 text-purple-200 font-semibold rounded-2xl transition-all text-xs shrink-0"
            title="Check for identifying clues with Fytro"
          >
            {shieldChecking ? 'Checking...' : '🛡️ Fytro Check'}
          </button>
          <button
            type="submit"
            disabled={loading || !content.trim()}
            className="flex-1 py-3.5 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 disabled:opacity-50 text-white font-bold rounded-2xl transition-all shadow-lg shadow-purple-500/30 flex items-center justify-center space-x-2 text-sm"
          >
            <span>{loading ? 'Sending Whisper…' : 'Send Whisper'}</span>
            <span>🤫</span>
          </button>
        </div>
      </form>

      <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 text-center">
        <p className="text-[11px] text-gray-300">
          Receive honest thoughts from people around you — anonymously.
        </p>
      </div>
    </div>
  )
}
