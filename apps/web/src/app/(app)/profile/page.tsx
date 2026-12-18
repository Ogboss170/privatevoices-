'use client'
import { toast } from '@/components/common/ToastProvider'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Edit3, Lock, Shield, ExternalLink, LogOut, Settings, Bookmark, LayoutGrid, Play, Repeat, UserCheck, Camera, Loader2 } from 'lucide-react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { compressImage } from '@/lib/media/imageCompression'
import EditProfileModal from '@/components/profile/EditProfileModal'
import FollowListModal from '@/components/profile/FollowListModal'
import PostCard from '@/components/feed/PostCard'
import { UserBadgesRow } from '@/components/common/PlatformBadge'
import type { Post } from '@private-voices/shared'
import { extractPostMediaAndCleanContent } from '@private-voices/shared'
import { useRouter } from 'next/navigation'

export default function ProfileDashboardPage(): React.JSX.Element {
  const router = useRouter()
  const supabase = createSupabaseBrowserClient()
  const [profile, setProfile] = useState<any>(null)
  const [privacy, setPrivacy] = useState<any>(null)
  const [posts, setPosts] = useState<Post[]>([])
  const [savedPosts, setSavedPosts] = useState<Post[]>([])
  const [stats, setStats] = useState({ followers: 0, following: 0, posts: 0 })
  const [loading, setLoading] = useState(true)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showFollowModal, setShowFollowModal] = useState(false)
  const [followModalTab, setFollowModalTab] = useState<'followers' | 'following'>('followers')
  const [activeSection, setActiveSection] = useState<'posts' | 'voices' | 'reposts' | 'tagged' | 'saved'>('posts')
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [userBadges, setUserBadges] = useState<string[]>([])
  const avatarInputRef = useRef<HTMLInputElement>(null)

  const fetchUserData = useCallback(async () => {
    setLoading(true)
    const { data: userRes } = await supabase.auth.getUser()
    if (!userRes.user) {
      router.push('/login')
      return
    }

    const userId = userRes.user.id

    const [{ data: prof }, { data: priv }, { count: followerCount }, { count: followingCount }, { count: postCount }, { data: badgeRows }] =
      await Promise.all([
        supabase.from('profiles').select('*').eq('id', userId).single(),
        supabase.from('privacy_settings').select('*').eq('user_id', userId).single(),
        supabase.from('follows').select('*', { count: 'exact', head: true }).eq('following_id', userId),
        supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', userId),
        supabase.from('posts').select('*', { count: 'exact', head: true }).eq('author_id', userId).or('is_masked.is.null,is_masked.eq.false'),
        supabase.from('user_badges').select('badge_id').eq('user_id', userId).is('revoked_at', null),
      ])
    if (badgeRows) {
      setUserBadges(badgeRows.map((b: any) => b.badge_id))
    }

    setProfile(prof)
    setPrivacy(priv)
    setStats({
      followers: followerCount ?? 0,
      following: followingCount ?? 0,
      posts: postCount ?? 0,
    })

    // Fetch user's public posts (never expose masked posts on public profile)
    const { data: myPosts } = await supabase
      .from('posts')
      .select('*, author:profiles!posts_author_id_fkey(id, username, display_name, avatar_url)')
      .eq('author_id', userId)
      .or('is_masked.is.null,is_masked.eq.false')
      .order('created_at', { ascending: false })

    if (myPosts) {
      const postIds = myPosts.map((p: any) => p.id)
      const [likesRes, commentsRes, myLikesRes, mySavesRes] =
        postIds.length > 0
          ? await Promise.all([
              supabase.from('likes').select('post_id').in('post_id', postIds),
              supabase.from('comments').select('post_id').in('post_id', postIds),
              supabase.from('likes').select('post_id').eq('user_id', userId).in('post_id', postIds),
              supabase.from('saved_posts').select('post_id').eq('user_id', userId).in('post_id', postIds),
            ])
          : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }]

      const likeCountMap = new Map<string, number>()
      for (const r of likesRes.data ?? []) likeCountMap.set(r.post_id, (likeCountMap.get(r.post_id) ?? 0) + 1)
      const commentCountMap = new Map<string, number>()
      for (const r of commentsRes.data ?? []) commentCountMap.set(r.post_id, (commentCountMap.get(r.post_id) ?? 0) + 1)
      const myLikedSet = new Set((myLikesRes.data ?? []).map((r: any) => r.post_id))
      const mySavedSet = new Set((mySavesRes.data ?? []).map((r: any) => r.post_id))

      const formatted: Post[] = myPosts.map((p: any) => {
        const { content: cleanContent, imageUrls, audioUrl, videoUrl } = extractPostMediaAndCleanContent(
          p.content,
          p.image_urls,
          null,
          p.video_url
        )
        return {
          id: p.id,
          authorId: p.author_id,
          author: {
            id: p.author?.id || p.author_id,
            username: p.author?.username || 'user',
            displayName: p.author?.display_name || p.author?.username || 'User',
            avatarUrl: p.author?.avatar_url,
          },
          content: cleanContent,
          imageUrls,
          audioUrl: audioUrl || null,
          videoUrl: videoUrl || p.video_url || null,
          videoMeta: p.video_meta || null,
          hashtags: [],
          likeCount: likeCountMap.get(p.id) ?? 0,
          commentCount: commentCountMap.get(p.id) ?? 0,
          repostCount: 0,
          isLikedByMe: myLikedSet.has(p.id),
          isSavedByMe: mySavedSet.has(p.id),
          isRepostedByMe: false,
          createdAt: p.created_at,
          updatedAt: p.updated_at,
        }
      })
      setPosts(formatted)
    }

    // Fetch user saved posts
    const { data: savedRows } = await supabase
      .from('saved_posts')
      .select('post_id, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })

    if (savedRows && savedRows.length > 0) {
      const savedIds = savedRows.map((r) => r.post_id)
      const pubSaved = await supabase
        .from('posts_public')
        .select('*')
        .in('id', savedIds)

      let rawSavedPosts: any[] | null = pubSaved.data
      if (pubSaved.error) {
        const fallbackSaved = await supabase.from('posts').select('*').in('id', savedIds)
        rawSavedPosts = (fallbackSaved.data ?? []).map((p: any) =>
          p.is_masked ? { ...p, author_id: null } : p
        )
      }

      if (rawSavedPosts) {
        const unmaskedAuthorIds = Array.from(
          new Set(rawSavedPosts.filter((p) => !p.is_masked && p.author_id).map((p) => p.author_id))
        )
        const { data: savedAuthors } =
          unmaskedAuthorIds.length > 0
            ? await supabase
                .from('profiles')
                .select('id, username, display_name, avatar_url')
                .in('id', unmaskedAuthorIds)
            : { data: [] as any[] }
        const savedAuthorMap = new Map((savedAuthors ?? []).map((a: any) => [a.id, a]))

        const postMap = new Map(rawSavedPosts.map((p) => [p.id, p]))
        const orderedSaved = savedIds.map((id) => postMap.get(id)).filter(Boolean) as any[]
        const orderedIds = orderedSaved.map((p) => p.id)

        const [sLikesRes, sCommentsRes, sMyLikesRes] =
          orderedIds.length > 0
            ? await Promise.all([
                supabase.from('likes').select('post_id').in('post_id', orderedIds),
                supabase.from('comments').select('post_id').in('post_id', orderedIds),
                supabase.from('likes').select('post_id').eq('user_id', userId).in('post_id', orderedIds),
              ])
            : [{ data: [] }, { data: [] }, { data: [] }]

        const sLikeMap = new Map<string, number>()
        for (const r of sLikesRes.data ?? []) sLikeMap.set(r.post_id, (sLikeMap.get(r.post_id) ?? 0) + 1)
        const sCommentMap = new Map<string, number>()
        for (const r of sCommentsRes.data ?? []) sCommentMap.set(r.post_id, (sCommentMap.get(r.post_id) ?? 0) + 1)
        const sMyLikeSet = new Set((sMyLikesRes.data ?? []).map((r: any) => r.post_id))

        const formattedSaved: Post[] = orderedSaved.map((p) => {
          const { content: cleanContent, imageUrls, audioUrl, videoUrl } = extractPostMediaAndCleanContent(
            p.content,
            p.image_urls,
            null,
            p.video_url
          )
          const authorObj = !p.is_masked && p.author_id ? savedAuthorMap.get(p.author_id) : null
          return {
            id: p.id,
            authorId: p.is_masked ? null : p.author_id,
            author: p.is_masked
              ? {
                  id: 'masked',
                  username: 'masked',
                  displayName: p.masked_persona || 'Masked Voice',
                  avatarUrl: undefined,
                }
              : {
                  id: authorObj?.id || p.author_id,
                  username: authorObj?.username || 'user',
                  displayName: authorObj?.display_name || authorObj?.username || 'User',
                  avatarUrl: authorObj?.avatar_url,
                },
            isMasked: !!p.is_masked,
            maskedPersona: p.masked_persona || null,
            content: cleanContent,
            imageUrls,
            audioUrl: audioUrl || null,
            videoUrl: videoUrl || p.video_url || null,
            videoMeta: p.video_meta || null,
            hashtags: [],
            likeCount: sLikeMap.get(p.id) ?? 0,
            commentCount: sCommentMap.get(p.id) ?? 0,
            repostCount: 0,
            isLikedByMe: sMyLikeSet.has(p.id),
            isSavedByMe: true,
            isRepostedByMe: false,
            createdAt: p.created_at,
            updatedAt: p.updated_at,
          }
        })
        setSavedPosts(formattedSaved)
      }
    } else {
      setSavedPosts([])
    }

    setLoading(false)
  }, [supabase, router])

  useEffect(() => {
    fetchUserData()
  }, [fetchUserData])

  async function handleUpdatePrivacy(key: string, value: any) {
    if (!profile) return
    const { error } = await supabase
      .from('privacy_settings')
      .update({ [key]: value })
      .eq('user_id', profile.id)

    if (!error) {
      setPrivacy((prev: any) => ({ ...prev, [key]: value }))
    }
  }

  async function handleQuickAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !profile) return

    if (!file.type.startsWith('image/')) {
      toast('Please select an image file.')
      return
    }

    setUploadingAvatar(true)
    try {
      const processedFile = await compressImage(file, {
        maxWidth: 800,
        maxHeight: 800,
        quality: 0.85,
        mimeType: 'image/jpeg',
      })
      const fileExt = processedFile.name.split('.').pop() || 'jpg'
      const fileName = `${profile.id}/avatar_${Date.now()}.${fileExt}`

      let bucketUsed = 'avatars'
      let uploadRes = await supabase.storage
        .from('avatars')
        .upload(fileName, processedFile, {
          contentType: processedFile.type || 'image/jpeg',
          upsert: true,
        })

      if (uploadRes.error) {
        bucketUsed = 'post-media'
        uploadRes = await supabase.storage
          .from('post-media')
          .upload(fileName, processedFile, {
            contentType: processedFile.type || 'image/jpeg',
            upsert: true,
          })
      }

      if (uploadRes.error || !uploadRes.data) {
        throw new Error(uploadRes.error?.message || 'Upload failed')
      }

      const { data: publicUrlData } = supabase.storage
        .from(bucketUsed)
        .getPublicUrl(uploadRes.data.path)

      const newAvatarUrl = publicUrlData.publicUrl

      const { error: updateErr } = await supabase
        .from('profiles')
        .update({ avatar_url: newAvatarUrl })
        .eq('id', profile.id)

      if (updateErr) throw updateErr

      setProfile((prev: any) => ({ ...prev, avatar_url: newAvatarUrl }))
    } catch (err: any) {
      toast(err?.message || 'Failed to upload profile photo. Please try again.')
    } finally {
      setUploadingAvatar(false)
      if (avatarInputRef.current) avatarInputRef.current.value = ''
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/login')
  }

  if (loading) {
    return (
      <div className="card p-12 text-center text-gray-400 max-w-2xl mx-auto">
        <p className="text-sm">Loading profile...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Top Header with Settings Gear Icon */}
      <div className="flex items-center justify-between px-1">
        <h1 className="text-xl font-bold text-gray-900 dark:text-white">Profile</h1>
        <Link
          href="/settings"
          className="p-2 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-gray-200/60 dark:hover:bg-white/[0.07] rounded-full transition-colors group relative"
          title="Settings"
          aria-label="Settings"
        >
          <Settings size={22} className="group-hover:rotate-45 transition-transform duration-200" />
        </Link>
      </div>
      {/* Profile Summary Card */}
      <div className="card p-6 space-y-4">
        <div className="flex items-start gap-4">
          {/* Direct 1-click Profile Avatar Upload */}
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            onChange={handleQuickAvatarUpload}
            className="hidden"
          />
          <div className="relative flex-shrink-0">
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              disabled={uploadingAvatar}
              title="Upload profile photo"
              className="w-20 h-20 rounded-full bg-brand-100 flex items-center justify-center font-bold text-2xl text-brand-600 relative overflow-hidden group cursor-pointer border-2 border-white shadow-sm"
            >
              {profile.avatar_url ? (
                <Image
                  src={profile.avatar_url}
                  alt={profile.display_name}
                  fill
                  unoptimized
                  className="w-full h-full object-cover"
                />
              ) : (
                profile.display_name.charAt(0).toUpperCase()
              )}
              <div
                className={`absolute inset-0 bg-black/45 flex items-center justify-center transition-opacity ${
                  uploadingAvatar ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                }`}
              >
                {uploadingAvatar ? (
                  <Loader2 size={20} className="text-white animate-spin" />
                ) : (
                  <Camera size={20} className="text-white drop-shadow" />
                )}
              </div>
            </button>
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              disabled={uploadingAvatar}
              aria-label="Upload profile photo"
              className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-brand-600 hover:bg-brand-700 text-white flex items-center justify-center border-2 border-white shadow-sm transition-colors cursor-pointer"
            >
              <Camera size={13} />
            </button>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl font-bold text-gray-900 dark:text-white">{profile.display_name}</h1>
                  {profile.is_private && <Lock size={16} className="text-brand-600 dark:text-brand-400" />}
                  <UserBadgesRow badges={userBadges} size={15} showLabels />
                </div>
                <p className="text-sm text-gray-500 dark:text-gray-400">@{profile.username}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowEditModal(true)}
                className="btn-secondary rounded-full px-3.5 py-1.5 text-xs gap-1.5 shrink-0"
              >
                <Edit3 size={13} />
                <span>Edit Profile</span>
              </button>
            </div>
            {profile.bio && <p className="mt-2 text-sm text-gray-700 dark:text-gray-300">{profile.bio}</p>}

            <div className="mt-3 flex gap-6 text-sm">
              <div>
                <span className="font-semibold text-gray-900 dark:text-white">{stats.posts}</span>{' '}
                <span className="text-gray-500 dark:text-gray-400">posts</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFollowModalTab('followers')
                  setShowFollowModal(true)
                }}
                className="hover:opacity-80 transition-opacity focus:outline-none"
              >
                <span className="font-semibold text-gray-900 dark:text-white">{stats.followers}</span>{' '}
                <span className="text-gray-500 dark:text-gray-400">followers</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFollowModalTab('following')
                  setShowFollowModal(true)
                }}
                className="hover:opacity-80 transition-opacity focus:outline-none"
              >
                <span className="font-semibold text-gray-900 dark:text-white">{stats.following}</span>{' '}
                <span className="text-gray-500 dark:text-gray-400">following</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Inline Privacy Controls Bar (Privacy as a Product Feature) */}
      <div className="card p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield size={15} className="text-brand-600 dark:text-brand-400" />
            <span className="text-xs font-bold text-gray-900 dark:text-white">Your Privacy Controls</span>
          </div>
          <Link href="/settings" className="text-[11px] font-semibold text-brand-600 hover:underline">
            Export or Delete Data &rarr;
          </Link>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={async () => {
              const nextPrivate = !profile.is_private
              setProfile((prev: any) => ({ ...prev, is_private: nextPrivate }))
              await supabase.from('profiles').update({ is_private: nextPrivate }).eq('id', profile.id)
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              profile.is_private
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            Profile: {profile.is_private ? 'Private' : 'Public'}
          </button>

          <button
            type="button"
            onClick={async () => {
              const order = ['anyone', 'followers', 'nobody']
              const cur = privacy?.whisper_visibility || 'anyone'
              const next = order[(order.indexOf(cur) + 1) % order.length]
              setPrivacy((prev: any) => ({ ...(prev || {}), whisper_visibility: next }))
              await supabase
                .from('privacy_settings')
                .upsert({ user_id: profile.id, whisper_visibility: next }, { onConflict: 'user_id' })
            }}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-purple-200 bg-purple-50 text-purple-800 transition-colors"
          >
            Whispers:{' '}
            {privacy?.whisper_visibility === 'nobody'
              ? 'Paused'
              : privacy?.whisper_visibility === 'followers'
              ? 'Followers'
              : 'Open'}
          </button>

          <button
            type="button"
            onClick={async () => {
              const order = ['anyone', 'followers', 'nobody']
              const cur = privacy?.who_can_message || 'anyone'
              const next = order[(order.indexOf(cur) + 1) % order.length]
              setPrivacy((prev: any) => ({ ...(prev || {}), who_can_message: next }))
              await supabase
                .from('privacy_settings')
                .upsert({ user_id: profile.id, who_can_message: next }, { onConflict: 'user_id' })
            }}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-sky-200 bg-sky-50 text-sky-800 transition-colors"
          >
            Messages:{' '}
            {privacy?.who_can_message === 'nobody'
              ? 'Off'
              : privacy?.who_can_message === 'followers'
              ? 'Followers'
              : 'Everyone'}
          </button>
        </div>
      </div>

      {/* Your Anonymous Whisper Link Card */}
      <div className="card p-5 bg-gradient-to-r from-purple-900 to-indigo-900 text-white space-y-3 shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="text-xl">🤫</span>
            <h3 className="font-bold text-sm">Your Anonymous Whisper Link</h3>
          </div>
          <span className="text-[10px] bg-white/20 px-2.5 py-0.5 rounded-full font-mono text-purple-200 font-semibold">
            Public Link
          </span>
        </div>
        <p className="text-xs text-purple-200 leading-relaxed">
          Let people send you anonymous messages. Share on WhatsApp, Instagram, X, TikTok, or your bio.
        </p>
        <div className="flex flex-wrap items-center gap-2 bg-black/40 border border-white/20 rounded-xl p-2.5 text-xs font-mono">
          <span className="truncate flex-1 min-w-[140px] text-purple-200">
            privatevoices.app/w/@{profile.username}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                const url = `${window.location.origin}/w/@${profile.username}`
                navigator.clipboard.writeText(url)
                toast('Whisper link copied to clipboard!')
              }}
              className="px-3 py-1.5 bg-white text-purple-950 font-bold rounded-lg text-xs hover:bg-purple-100 transition-colors shadow-sm"
            >
              Copy Link
            </button>
            <button
              onClick={() => {
                const url = `${window.location.origin}/w/@${profile.username}`
                if (navigator.share) {
                  navigator.share({
                    title: `Send an Anonymous Whisper to ${profile.display_name}`,
                    text: 'Receive honest thoughts from people around you — anonymously.',
                    url,
                  })
                } else {
                  navigator.clipboard.writeText(url)
                  toast('Whisper link copied to clipboard!')
                }
              }}
              className="px-3 py-1.5 bg-purple-500 hover:bg-purple-600 text-white font-bold rounded-lg text-xs transition-colors shadow-sm"
            >
              Share
            </button>
            <a
              href={`/w/@${profile.username}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-lg text-xs transition-colors"
            >
              Preview
            </a>
          </div>
        </div>
      </div>

      {/* 4-Tab Content Navigation: Posts | Voices | Reposts | Tagged */}
      <div className="flex border-b border-gray-200">
        <button
          type="button"
          onClick={() => setActiveSection('posts')}
          title="Posts"
          aria-label="Posts"
          className="flex-1 py-3 flex flex-col items-center justify-center relative transition-colors focus:outline-none"
        >
          <LayoutGrid
            size={20}
            className={`transition-colors ${
              activeSection === 'posts' ? 'text-brand-600' : 'text-gray-400 hover:text-gray-600'
            }`}
            strokeWidth={activeSection === 'posts' ? 2.5 : 1.8}
          />
          {activeSection === 'posts' && (
            <span className="absolute bottom-0 h-0.5 w-12 bg-brand-600 rounded-full transition-all duration-200" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('voices')}
          title="Voices"
          aria-label="Voices"
          className="flex-1 py-3 flex flex-col items-center justify-center relative transition-colors focus:outline-none"
        >
          <Play
            size={20}
            className={`transition-colors ${
              activeSection === 'voices' ? 'text-brand-600 fill-brand-600' : 'text-gray-400 hover:text-gray-600'
            }`}
            strokeWidth={activeSection === 'voices' ? 2.5 : 1.8}
          />
          {activeSection === 'voices' && (
            <span className="absolute bottom-0 h-0.5 w-12 bg-brand-600 rounded-full transition-all duration-200" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('reposts')}
          title="Reposts"
          aria-label="Reposts"
          className="flex-1 py-3 flex flex-col items-center justify-center relative transition-colors focus:outline-none"
        >
          <Repeat
            size={20}
            className={`transition-colors ${
              activeSection === 'reposts' ? 'text-brand-600' : 'text-gray-400 hover:text-gray-600'
            }`}
            strokeWidth={activeSection === 'reposts' ? 2.5 : 1.8}
          />
          {activeSection === 'reposts' && (
            <span className="absolute bottom-0 h-0.5 w-12 bg-brand-600 rounded-full transition-all duration-200" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('tagged')}
          title="Tagged"
          aria-label="Tagged"
          className="flex-1 py-3 flex flex-col items-center justify-center relative transition-colors focus:outline-none"
        >
          <UserCheck
            size={20}
            className={`transition-colors ${
              activeSection === 'tagged' ? 'text-brand-600' : 'text-gray-400 hover:text-gray-600'
            }`}
            strokeWidth={activeSection === 'tagged' ? 2.5 : 1.8}
          />
          {activeSection === 'tagged' && (
            <span className="absolute bottom-0 h-0.5 w-12 bg-brand-600 rounded-full transition-all duration-200" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('saved')}
          title="Saved Bookmarks"
          aria-label="Saved Bookmarks"
          className="flex-1 py-3 flex flex-col items-center justify-center relative transition-colors focus:outline-none"
        >
          <Bookmark
            size={20}
            className={`transition-colors ${
              activeSection === 'saved' ? 'text-brand-600 fill-brand-600' : 'text-gray-400 hover:text-gray-600'
            }`}
            strokeWidth={activeSection === 'saved' ? 2.5 : 1.8}
          />
          {activeSection === 'saved' && (
            <span className="absolute bottom-0 h-0.5 w-12 bg-brand-600 rounded-full transition-all duration-200" />
          )}
        </button>
      </div>

      {/* Section Content */}
      {activeSection === 'posts' && (
        posts.length === 0 ? (
          <div className="card p-12 text-center text-gray-400 space-y-1">
            <p className="text-sm font-medium">You haven't posted anything yet.</p>
            <p className="text-xs text-gray-500">Share your thoughts freely with the world!</p>
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUserId={profile.id}
                onDelete={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                onToggleSave={(id, isSaved) => {
                  if (!isSaved) {
                    setSavedPosts((prev) => prev.filter((p) => p.id !== id))
                  } else {
                    const postToAdd = posts.find((p) => p.id === id)
                    if (postToAdd) setSavedPosts((prev) => [postToAdd, ...prev])
                  }
                }}
              />
            ))}
          </div>
        )
      )}

      {activeSection === 'voices' && (() => {
        const voicePosts = posts.filter(
          (p) =>
            p.content?.includes('🎙️') ||
            p.content?.includes('audio') ||
            (p as any).audio_url ||
            (p as any).media_type === 'audio'
        )
        return voicePosts.length === 0 ? (
          <div className="card p-12 text-center text-gray-400 space-y-2 flex flex-col items-center">
            <div className="w-12 h-12 rounded-full bg-brand-50 flex items-center justify-center text-brand-600 mb-2">
              <Play size={22} className="fill-brand-600" />
            </div>
            <p className="text-sm font-semibold text-gray-700">No Voices recorded</p>
            <p className="text-xs text-gray-500">
              Audio whispers and voice notes you record will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {voicePosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUserId={profile.id}
                onDelete={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                onToggleSave={(id, isSaved) => {
                  if (!isSaved) {
                    setSavedPosts((prev) => prev.filter((p) => p.id !== id))
                  }
                }}
              />
            ))}
          </div>
        )
      })()}

      {activeSection === 'reposts' && (() => {
        const repostList = posts.filter((p) => p.isRepostedByMe)
        return repostList.length === 0 ? (
          <div className="card p-12 text-center text-gray-400 space-y-2 flex flex-col items-center">
            <div className="w-12 h-12 rounded-full bg-brand-50 flex items-center justify-center text-brand-600 mb-2">
              <Repeat size={22} />
            </div>
            <p className="text-sm font-semibold text-gray-700">No reposts yet</p>
            <p className="text-xs text-gray-500">
              Voices and posts you repost will appear on your profile tab.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {repostList.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUserId={profile.id}
                onDelete={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
              />
            ))}
          </div>
        )
      })()}

      {activeSection === 'tagged' && (() => {
        const taggedPosts = posts.filter(
          (p) => profile?.username && p.content?.toLowerCase().includes(`@${profile.username.toLowerCase()}`)
        )
        return taggedPosts.length === 0 ? (
          <div className="card p-12 text-center text-gray-400 space-y-2 flex flex-col items-center">
            <div className="w-12 h-12 rounded-full bg-brand-50 flex items-center justify-center text-brand-600 mb-2">
              <UserCheck size={22} />
            </div>
            <p className="text-sm font-semibold text-gray-700">No tagged voices</p>
            <p className="text-xs text-gray-500">
              When someone tags you in a voice or whisper, it will show up here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {taggedPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUserId={profile.id}
                onDelete={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
              />
            ))}
          </div>
        )
      })()}

      {activeSection === 'saved' && (
        savedPosts.length === 0 ? (
          <div className="card p-12 text-center text-gray-400 space-y-2 flex flex-col items-center">
            <div className="w-12 h-12 rounded-full bg-amber-50 flex items-center justify-center text-amber-600 mb-2">
              <Bookmark size={22} className="fill-amber-600" />
            </div>
            <p className="text-sm font-semibold text-gray-700">No saved voices</p>
            <p className="text-xs text-gray-500">
              Posts and voices you bookmark will appear here. You can also view your saved Thoughts of the Day in your{' '}
              <Link href="/saved" className="text-purple-600 font-bold underline">
                Saved Sanctuary
              </Link>.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-1">
              <span className="text-xs text-gray-500 font-medium">{savedPosts.length} saved voices</span>
              <Link href="/saved" className="text-xs font-bold text-purple-600 hover:text-purple-700 flex items-center gap-1">
                <span>View Full Saved Hub</span>
                <ExternalLink size={12} />
              </Link>
            </div>
            {savedPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUserId={profile.id}
                onDelete={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                onToggleSave={(id, isSaved) => {
                  if (!isSaved) {
                    setSavedPosts((prev) => prev.filter((p) => p.id !== id))
                  }
                }}
              />
            ))}
          </div>
        )
      )}

      {/* Edit Profile Modal */}
      {showEditModal && (
        <EditProfileModal
          initialProfile={{
            displayName: profile.display_name,
            bio: profile.bio,
            isPrivate: profile.is_private,
            avatarUrl: profile.avatar_url,
          }}
          onClose={() => setShowEditModal(false)}
          onUpdated={fetchUserData}
        />
      )}

      {/* Follow List Modal (Followers & Following) */}
      <FollowListModal
        isOpen={showFollowModal}
        onClose={() => setShowFollowModal(false)}
        targetUserId={profile.id}
        targetUsername={profile.username}
        initialTab={followModalTab}
        canView={true}
        currentUserId={profile.id}
      />
    </div>
  )
}
