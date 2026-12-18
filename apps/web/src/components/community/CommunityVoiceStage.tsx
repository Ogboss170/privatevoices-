'use client'
import { toast } from '@/components/common/ToastProvider'

import React, { useState, useEffect, useCallback } from 'react'
import Image from 'next/image'
import {
  Radio,
  Plus,
  Users,
  Mic,
  Volume2,
  Sparkles,
  Loader2,
  X,
  Play,
  Hand,
  Shield,
  EyeOff,
  UserCheck,
} from 'lucide-react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { LiveSpace } from '@private-voices/shared'
import { useActiveSpace } from '@/context/ActiveSpaceContext'
import GuestAuthModal from '@/components/auth/GuestAuthModal'

interface CommunityVoiceStageProps {
  communityId: string
  communityName: string
  currentUserId?: string | null
  userRole?: 'owner' | 'moderator' | 'vip' | 'contributor' | 'member' | null
  isMember?: boolean
}

export default function CommunityVoiceStage({
  communityId,
  communityName,
  currentUserId,
  userRole,
  isMember = false,
}: CommunityVoiceStageProps) {
  const supabase = createSupabaseBrowserClient()
  const { joinSpace } = useActiveSpace()

  const [spaces, setSpaces] = useState<LiveSpace[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newTopic, setNewTopic] = useState('Community Stage')
  const [isMaskedAllowed, setIsMaskedAllowed] = useState(true)
  const [creating, setCreating] = useState(false)
  const [guestAuthOpen, setGuestAuthOpen] = useState(false)

  const isOwnerOrMod = userRole === 'owner' || userRole === 'moderator'

  const fetchCommunitySpaces = useCallback(async () => {
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('spaces')
        .select(`
          *,
          host:profiles!spaces_host_id_fkey(id, username, display_name, avatar_url)
        `)
        .eq('community_id', communityId)
        .eq('status', 'live')
        .order('created_at', { ascending: false })

      if (!error && data) {
        const mapped: LiveSpace[] = data.map((s: any) => ({
          id: s.id,
          title: s.title,
          topic: s.topic,
          hostId: s.host_id,
          host: s.host
            ? {
                id: s.host.id,
                username: s.host.username,
                displayName: s.host.display_name,
                avatarUrl: s.host.avatar_url,
              }
            : {
                id: s.host_id,
                username: 'community_member',
                displayName: 'Community Member',
                avatarUrl: null,
              },
          status: s.status,
          speakerCount: s.speaker_count || 1,
          listenerCount: s.listener_count || 0,
          isMaskedAllowed: s.is_masked_allowed ?? true,
          communityId: s.community_id,
          createdAt: s.created_at,
        }))
        setSpaces(mapped)
      } else {
        setSpaces([])
      }
    } finally {
      setLoading(false)
    }
  }, [communityId, supabase])

  useEffect(() => {
    fetchCommunitySpaces()

    const channel = supabase
      .channel(`comm-spaces:${communityId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'spaces',
          filter: `community_id=eq.${communityId}`,
        },
        () => {
          fetchCommunitySpaces()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [communityId, fetchCommunitySpaces, supabase])

  async function handleStartVoiceSpace(e: React.FormEvent) {
    e.preventDefault()
    if (!newTitle.trim() || !currentUserId) return

    if (!isMember && !isOwnerOrMod) {
      toast('Join this community to start a Voice Stage.')
      return
    }

    setCreating(true)
    try {
      const { data, error } = await supabase
        .from('spaces')
        .insert({
          title: newTitle.trim(),
          topic: newTopic.trim() || 'General Stage',
          host_id: currentUserId,
          community_id: communityId,
          status: 'live',
          speaker_count: 1,
          listener_count: 0,
          is_masked_allowed: isMaskedAllowed,
        })
        .select()
        .single()

      if (error) {
        toast(`Failed to launch Voice Stage: ${error.message}`)
      } else if (data) {
        // Add host as speaker participant
        await supabase.from('space_participants').insert({
          space_id: data.id,
          user_id: currentUserId,
          role: 'host',
          is_muted: false,
          hand_raised: false,
        })

        setShowCreateModal(false)
        setNewTitle('')
        fetchCommunitySpaces()

        // Auto-join into active space floating pill
        joinSpace(data.id)
      }
    } finally {
      setCreating(false)
    }
  }

  function handleJoinStage(space: LiveSpace) {
    if (!currentUserId) {
      setGuestAuthOpen(true)
      return
    }
    joinSpace(space.id)
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-brand-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
        <div className="relative z-10 space-y-3 max-w-xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-xs font-bold text-purple-200 border border-white/20">
            <Radio size={14} className="animate-pulse text-purple-300" />
            <span>Community Voice Stages</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
            Live Audio Lounges for {communityName}
          </h2>

          <p className="text-xs sm:text-sm text-purple-100 leading-relaxed">
            Drop in to listen or request the mic to speak. Pseudonymous masked personas and real identities both welcome.
          </p>

          <div className="pt-2 flex items-center gap-3">
            <button
              onClick={() => {
                if (!currentUserId) {
                  setGuestAuthOpen(true)
                  return
                }
                setShowCreateModal(true)
              }}
              className="px-5 py-2.5 rounded-full bg-white text-brand-900 font-extrabold text-xs shadow-lg hover:bg-brand-50 transition-all flex items-center gap-2 active:scale-95"
            >
              <Plus size={16} />
              <span>Start a Voice Stage</span>
            </button>
          </div>
        </div>

        {/* Decorative background glow */}
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-radial from-purple-500/20 to-transparent pointer-events-none" />
      </div>

      {/* Live Spaces Grid */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
            Live Stages Right Now ({spaces.length})
          </h3>
          <span className="flex items-center gap-1 text-xs text-emerald-600 font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Active Frequency
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-gray-400">Loading active stages...</div>
        ) : spaces.length === 0 ? (
          <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 mx-auto flex items-center justify-center">
              <Radio size={24} />
            </div>
            <h4 className="font-extrabold text-base text-gray-900 dark:text-white">
              No Voice Stages live at the moment
            </h4>
            <p className="text-xs text-gray-500 max-w-sm mx-auto">
              Be the first to open a room! Members can jump in to share perspectives, ask questions, or just listen.
            </p>
            <button
              onClick={() => {
                if (!currentUserId) {
                  setGuestAuthOpen(true)
                  return
                }
                setShowCreateModal(true)
              }}
              className="btn-primary text-xs py-2 px-4 shadow-sm inline-flex items-center gap-1.5"
            >
              <Mic size={14} />
              <span>Open the Mic</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {spaces.map((space) => (
              <div
                key={space.id}
                className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-gray-100 dark:border-slate-800 shadow-sm hover:shadow-md transition-all space-y-4"
              >
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300 uppercase tracking-wider flex items-center gap-1">
                    <Radio size={12} className="animate-pulse" />
                    <span>Live Room</span>
                  </span>

                  <span className="text-xs text-gray-400 font-semibold flex items-center gap-1">
                    <Users size={13} />
                    <span>{(space.speakerCount || 1) + (space.listenerCount || 0)} listening</span>
                  </span>
                </div>

                <div>
                  <h4 className="text-base font-black text-gray-900 dark:text-white leading-snug">
                    {space.title}
                  </h4>
                  {space.topic && (
                    <p className="text-xs text-brand-600 font-semibold mt-0.5">
                      {space.topic}
                    </p>
                  )}
                </div>

                {/* Host profile info */}
                <div className="flex items-center justify-between pt-3 border-t border-gray-100 dark:border-slate-800">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-brand-100 dark:bg-slate-800 flex items-center justify-center font-bold text-xs text-brand-600">
                      {(space.host?.displayName || 'Host').charAt(0)}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-gray-900 dark:text-white">
                        {space.host?.displayName || 'Host'}
                      </p>
                      <p className="text-[10px] text-gray-400">Host</p>
                    </div>
                  </div>

                  <button
                    onClick={() => handleJoinStage(space)}
                    className="px-4 py-2 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-xs font-extrabold shadow-sm flex items-center gap-1.5 transition-all active:scale-95"
                  >
                    <Play size={13} fill="white" />
                    <span>Tune In</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Start Stage Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full border border-gray-100 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Radio size={18} className="text-brand-600" />
                <h3 className="font-extrabold text-base text-gray-900 dark:text-white">
                  Launch Community Stage
                </h3>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 text-gray-400 hover:text-gray-700 dark:hover:text-white rounded-full"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleStartVoiceSpace} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase mb-1">
                  Stage Title
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Weekly Townhall, Sunday Reflections"
                  className="w-full bg-gray-50 dark:bg-slate-800 rounded-2xl px-4 py-2.5 text-sm text-gray-900 dark:text-white outline-none border border-gray-200 dark:border-slate-700 focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase mb-1">
                  Topic or Theme
                </label>
                <input
                  type="text"
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="e.g. Career Growth, Mental Well-being"
                  className="w-full bg-gray-50 dark:bg-slate-800 rounded-2xl px-4 py-2.5 text-sm text-gray-900 dark:text-white outline-none border border-gray-200 dark:border-slate-700 focus:border-brand-500"
                />
              </div>

              <div
                onClick={() => setIsMaskedAllowed(!isMaskedAllowed)}
                className="flex items-center justify-between p-3.5 rounded-2xl bg-gray-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <EyeOff size={16} className="text-purple-600" />
                  <div>
                    <p className="text-xs font-bold text-gray-900 dark:text-white">Allow Masked Voices</p>
                    <p className="text-[11px] text-gray-400">Members can speak anonymously</p>
                  </div>
                </div>
                <div
                  className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                    isMaskedAllowed ? 'bg-brand-600 border-brand-600 text-white' : 'border-gray-300'
                  }`}
                >
                  {isMaskedAllowed && '✓'}
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-full text-xs font-bold text-gray-600 dark:text-gray-400 hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !newTitle.trim()}
                  className="btn-primary text-xs py-2 px-5 shadow-sm"
                >
                  {creating ? 'Starting Stage...' : 'Go Live Now'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Guest Auth Prompt */}
      <GuestAuthModal
        isOpen={guestAuthOpen}
        onClose={() => setGuestAuthOpen(false)}
        actionTitle="Join Community Voice Stage"
        actionDescription="Sign in or create an account to tune in to live audio rooms and request the mic."
      />
    </div>
  )
}
