'use client'
import { toast } from '@/components/common/ToastProvider'

import React, { useState, useEffect, useRef, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Image from 'next/image'
import {
  X,
  Image as ImageIcon,
  Camera,
  Film,
  Smile,
  BarChart2,
  Globe,
  Users,
  Star,
  Plus,
  Trash2,
  Check,
  EyeOff,
  MapPin,
  ShieldCheck,
  Sparkles,
  Scissors,
} from 'lucide-react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { ModerationService } from '@/lib/moderation/moderation.service'
import { compressImage } from '@/lib/media/imageCompression'
import { probeVideoDurationSeconds } from '@/lib/media/videoDuration'
import { trimVideoFileClientSide } from '@/lib/media/videoTrim'
import { LocationPickerModal } from '@/components/common/LocationPickerModal'
import QuickVideoEditModal from '@/components/feed/QuickVideoEditModal'
import { validateVideoDuration, type LocationPlace, type VideoEditMeta } from '@private-voices/shared'

const SAMPLE_GIFS = [
  'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2Q1Y2E0MmE5OWIyZTZjNmEzZTVjMjIxM2ZhMWRlYTUwNmNlZjJjZCZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/l0HlHJGHe3yAMhdQY/giphy.gif',
  'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2Q1Y2E0MmE5OWIyZTZjNmEzZTVjMjIxM2ZhMWRlYTUwNmNlZjJjZCZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/26u4cqiYI30juCOGY/giphy.gif',
  'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2Q1Y2E0MmE5OWIyZTZjNmEzZTVjMjIxM2ZhMWRlYTUwNmNlZjJjZCZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/l3vR85PnGsBwu1PfG/giphy.gif',
  'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2Q1Y2E0MmE5OWIyZTZjNmEzZTVjMjIxM2ZhMWRlYTUwNmNlZjJjZCZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/3o7TKSjRrfIPjeiVyM/giphy.gif',
]

const EMOJIS = ['😊', '🤫', '🔥', '❤️', '🙌', '🎉', '💯', '✨', '👀', '💡', '🚀', '😎']

function CreatePostContent(): React.JSX.Element {
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createSupabaseBrowserClient()

  const [profile, setProfile] = useState<any>(null)
  const [content, setContent] = useState('')
  const [audience, setAudience] = useState<'everyone' | 'followers' | 'close_friends'>('everyone')
  const [selectedImages, setSelectedImages] = useState<string[]>([])
  const [imageFiles, setImageFiles] = useState<File[]>([])
  const [videoFile, setVideoFile] = useState<File | null>(null)
  const [videoPreview, setVideoPreview] = useState<string | null>(null)
  const [videoMeta, setVideoMeta] = useState<VideoEditMeta | null>(null)
  const [showVideoEditor, setShowVideoEditor] = useState(false)
  const [selectedGif, setSelectedGif] = useState<string | null>(null)
  const [showPollCreator, setShowPollCreator] = useState(false)
  const [viewportHeight, setViewportHeight] = useState<number | null>(null)
  const [viewportOffsetTop, setViewportOffsetTop] = useState(0)

  // Keep Post Creation Toolbar pinned directly above the virtual keyboard on mobile browsers
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null
    if (!vv) return
    const syncViewport = () => {
      setViewportHeight(vv.height)
      setViewportOffsetTop(vv.offsetTop)
    }
    syncViewport()
    vv.addEventListener('resize', syncViewport)
    vv.addEventListener('scroll', syncViewport)
    return () => {
      vv.removeEventListener('resize', syncViewport)
      vv.removeEventListener('scroll', syncViewport)
    }
  }, [])
  const [pollQuestion, setPollQuestion] = useState('')
  const [pollOptions, setPollOptions] = useState<string[]>(['', ''])

  const [isMasked, setIsMasked] = useState(false)
  const [maskedPersona, setMaskedPersona] = useState('Thoughtful Owl')
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null)
  const TOPIC_PILLS = ['Relationships', 'Career', 'Tech', 'Campus', 'Life']

  // Pre-fill from Fytro Flywheel (/create?masked=1&draft=...)
  useEffect(() => {
    const draftParam = searchParams.get('draft')
    const maskedParam = searchParams.get('masked')
    if (draftParam) setContent(draftParam)
    if (maskedParam === '1' || maskedParam === 'true') setIsMasked(true)
  }, [searchParams])

  // Fytro Anonymity Shield State
  const [isShieldScanning, setIsShieldScanning] = useState(false)
  const [shieldResult, setShieldResult] = useState<{
    safe: boolean
    riskScore?: number
    findings?: Array<{ type: string; snippet: string; suggestion: string; severity: string }>
    sanitizedText?: string
  } | null>(null)
  const [showShieldDrawer, setShowShieldDrawer] = useState(false)

  // Location Tagging state
  const [selectedLocation, setSelectedLocation] = useState<LocationPlace | null>(null)
  const [showLocationPicker, setShowLocationPicker] = useState(false)

  const [showGifPicker, setShowGifPicker] = useState(false)
  const [showEmojiPicker, setShowEmojiPicker] = useState(false)
  const [showDiscardModal, setShowDiscardModal] = useState(false)
  const [loading, setLoading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<number | null>(null)
  const [videoError, setVideoError] = useState<string | null>(null)

  // Populate prompt from URL if provided (e.g. from Daily Thought Starter)
  useEffect(() => {
    const initialContent = searchParams.get('initialContent')
    if (initialContent) {
      setContent(initialContent)
    }
  }, [searchParams])

  const imageInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const maxLength = 500

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        supabase.from('profiles').select('*').eq('id', data.user.id).single().then(({ data: prof }) => {
          if (prof) setProfile(prof)
        })
      }
    })
  }, [supabase])

  // Auto-expand textarea height
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = `${Math.max(160, textareaRef.current.scrollHeight)}px`
    }
  }, [content])

  const hasUnsavedChanges =
    content.trim().length > 0 ||
    selectedImages.length > 0 ||
    selectedGif !== null ||
    (showPollCreator && (pollQuestion.trim() !== '' || pollOptions.some((o) => o.trim() !== '')))

  function handleCancel() {
    if (hasUnsavedChanges) {
      setShowDiscardModal(true)
    } else {
      router.back()
    }
  }

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files
    if (!files) return

    const incoming = Array.from(files)
    const firstVideo = incoming.find((f) => f.type.startsWith('video/'))
    if (firstVideo) {
      if (firstVideo.size > 104_857_600) {
        e.target.value = ''
        const msg = 'Video exceeds the 100MB upload limit. Please choose a smaller clip.'
        setVideoError(msg)
        toast(msg)
        return
      }
      const nextUrl = URL.createObjectURL(firstVideo)
      e.target.value = ''
      setVideoError(null)
      probeVideoDurationSeconds(nextUrl)
        .then((dur) => {
          if (dur > 60.5) {
            URL.revokeObjectURL(nextUrl)
            const msg = 'Videos can be at most 60 seconds long. Please choose a shorter clip.'
            setVideoError(msg)
            toast(msg)
            return
          }
          if (videoPreview) URL.revokeObjectURL(videoPreview)
          setVideoFile(firstVideo)
          setVideoPreview(nextUrl)
          setVideoMeta(null)
        })
        .catch(() => {
          URL.revokeObjectURL(nextUrl)
          const msg = 'Could not read this video. Please try another file.'
          setVideoError(msg)
          toast(msg)
        })
      return
    }

    const availableSlots = 4 - imageFiles.length
    const toAdd = incoming.filter((f) => f.type.startsWith('image/')).slice(0, availableSlots)

    if (toAdd.length > 0) {
      setImageFiles((prev) => [...prev, ...toAdd])
      const newUrls = toAdd.map((file) => URL.createObjectURL(file))
      setSelectedImages((prev) => [...prev, ...newUrls])
    }
    e.target.value = ''
  }

  function handleRemoveVideo() {
    if (videoPreview) URL.revokeObjectURL(videoPreview)
    setVideoFile(null)
    setVideoPreview(null)
    setVideoMeta(null)
  }

  function handleAddPollOption() {
    if (pollOptions.length < 4) {
      setPollOptions((prev) => [...prev, ''])
    }
  }

  function handlePollOptionChange(index: number, val: string) {
    setPollOptions((prev) => {
      const next = [...prev]
      next[index] = val
      return next
    })
  }

  function handleRemovePollOption(index: number) {
    if (pollOptions.length > 2) {
      setPollOptions((prev) => prev.filter((_, i) => i !== index))
    }
  }

  async function handleScanWithShield() {
    if (!content.trim() || isShieldScanning) return
    setIsShieldScanning(true)
    setShowShieldDrawer(true)
    try {
      const res = await fetch('/api/fytro/shield', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: content }),
      })
      if (res.ok) {
        const data = await res.json()
        setShieldResult(data)
      } else {
        toast('Could not complete shield scan. Please try again.')
      }
    } catch (e) {
      console.error(e)
    } finally {
      setIsShieldScanning(false)
    }
  }

  function applySanitizedText() {
    if (shieldResult?.sanitizedText) {
      setContent(shieldResult.sanitizedText)
      setShieldResult((prev) => prev ? { ...prev, findings: [], safe: true } : null)
    }
  }

  async function handlePublish() {
    if (!hasUnsavedChanges || loading) return
    setLoading(true)

    const { data: userRes } = await supabase.auth.getUser()
    if (!userRes.user) {
      toast('You must be logged in to create a Voice.')
      setLoading(false)
      return
    }

    if (videoFile) {
      const durationCheck = validateVideoDuration(videoMeta)
      if (!durationCheck.valid) {
        setVideoError(durationCheck.reason || 'Videos can be at most 60 seconds long.')
        setLoading(false)
        return
      }
    }

    let finalContent = content.trim()
    if (selectedGif) {
      finalContent += `\n\n![GIF](${selectedGif})`
    }
    if (showPollCreator && pollQuestion.trim()) {
      const validOptions = pollOptions.filter((o) => o.trim() !== '')
      if (validOptions.length >= 2) {
        finalContent += `\n\n📊 Poll: ${pollQuestion.trim()}\n` + validOptions.map((o, i) => `${i + 1}. ${o.trim()}`).join('\n')
      }
    }

    let uploadedUrls: string[] = []
    if (imageFiles.length > 0) {
      setUploadProgress(10)
      for (let i = 0; i < imageFiles.length; i++) {
        let file = imageFiles[i]
        try {
          file = await compressImage(file, { maxWidth: 1920, maxHeight: 1920, quality: 0.82 })
        } catch (compErr) {
          console.warn('Image compression fallback to original:', compErr)
        }

        const fileExt = file.name.split('.').pop() || 'jpg'
        const fileName = `${userRes.user.id}/${Date.now()}_${i}.${fileExt}`

        const { error: uploadError } = await supabase.storage
          .from('post-media')
          .upload(fileName, file, {
            contentType: file.type || `image/${fileExt === 'png' ? 'png' : 'jpeg'}`,
            upsert: true,
          })

        if (!uploadError) {
          const { data: publicUrlData } = supabase.storage
            .from('post-media')
            .getPublicUrl(fileName)
          uploadedUrls.push(publicUrlData.publicUrl)
        } else {
          console.error('Failed to upload image:', uploadError)
        }
        setUploadProgress(Math.round(((i + 1) / imageFiles.length) * 80) + 10)
      }
    }
    setUploadProgress(95)

    let uploadedVideoUrl: string | null = null
    let effectiveVideoMeta = videoMeta
    if (videoFile) {
      setUploadProgress(15)
      let fileToUpload = videoFile
      if (
        effectiveVideoMeta &&
        typeof effectiveVideoMeta.trimStart === 'number' &&
        typeof effectiveVideoMeta.trimEnd === 'number'
      ) {
        const trimResult = await trimVideoFileClientSide(
          videoFile,
          effectiveVideoMeta.trimStart,
          effectiveVideoMeta.trimEnd,
          {
            muted: effectiveVideoMeta.muted,
            onProgress: (pct) => setUploadProgress(15 + Math.round(pct * 0.35)),
          }
        )
        if (trimResult.trimmed) {
          fileToUpload = trimResult.file
          const cutLen = Number(
            (effectiveVideoMeta.trimEnd - effectiveVideoMeta.trimStart).toFixed(2)
          )
          effectiveVideoMeta = {
            ...effectiveVideoMeta,
            trimStart: 0,
            trimEnd: cutLen,
          }
        }
      }

      setUploadProgress(55)
      const ext = fileToUpload.name.split('.').pop() || 'mp4'
      const vName = `${userRes.user.id}/video_${Date.now()}.${ext}`
      const { error: vErr } = await supabase.storage
        .from('post-media')
        .upload(vName, fileToUpload, {
          contentType: fileToUpload.type || 'video/mp4',
          upsert: true,
        })
      if (!vErr) {
        const { data: pub } = supabase.storage.from('post-media').getPublicUrl(vName)
        uploadedVideoUrl = pub.publicUrl
      } else {
        console.error('Failed to upload video:', vErr)
        const msg = `Video upload failed: ${vErr.message}`
        setVideoError(msg)
        toast(msg)
        setLoading(false)
        return
      }
      setUploadProgress(85)
    }

    if (selectedGif && !uploadedUrls.includes(selectedGif)) {
      uploadedUrls.push(selectedGif)
    }

    // Run Server-Side Content Moderation Engine
    const evalResult = await ModerationService.checkAndProcessContent({
      targetType: 'post',
      targetId: 'pending',
      content: finalContent || 'Voice attachment',
      authorId: userRes.user.id,
      imageUrls: uploadedUrls,
    })

    if (evalResult.action === 'BLOCK') {
      toast(`Publish Blocked: ${evalResult.reason}`)
      setLoading(false)
      return
    }

    const contentWithTopic =
      selectedTopic && !new RegExp(`#${selectedTopic}\\b`, 'i').test(finalContent)
        ? finalContent
          ? `${finalContent}\n\n#${selectedTopic}`
          : `#${selectedTopic}`
        : finalContent

    let insertPayload: any = {
      author_id: userRes.user.id,
      content: contentWithTopic || (uploadedVideoUrl ? '🎥 Video post' : 'Voice attachment'),
      image_urls: uploadedUrls,
      moderation_status: evalResult.action,
      is_sensitive: evalResult.isSensitive || false,
    }

    if (uploadedVideoUrl) {
      const valRes = await fetch('/api/video/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoUrl: uploadedVideoUrl, videoMeta: effectiveVideoMeta }),
      }).catch(() => null)

      if (valRes && !valRes.ok) {
        const valData = await valRes.json().catch(() => ({}))
        setVideoError(valData.error || 'Videos can be at most 60 seconds long.')
        setLoading(false)
        return
      }

      insertPayload.video_url = uploadedVideoUrl
      if (effectiveVideoMeta) insertPayload.video_meta = effectiveVideoMeta
    }

    if (isMasked) {
      insertPayload.is_masked = true
      insertPayload.masked_persona = maskedPersona
    }

    if (selectedLocation && !isMasked) {
      insertPayload.location_place_id = selectedLocation.placeId
      insertPayload.location_name = selectedLocation.name
      insertPayload.location_city = selectedLocation.city || null
      insertPayload.location_country = selectedLocation.country || null
      insertPayload.location_lat = selectedLocation.latitude || null
      insertPayload.location_lng = selectedLocation.longitude || null
    }

    let { data: newPost, error } = await supabase
      .from('posts')
      .insert(insertPayload)
      .select('id')
      .single()

    // Fallback 1: moderation columns may not exist yet
    if (error && /moderation_status|is_sensitive/i.test(error.message)) {
      const retryPayload: any = {
        author_id: userRes.user.id,
        content: finalContent || 'Voice attachment',
        image_urls: uploadedUrls,
      }
      if (isMasked) {
        retryPayload.is_masked = true
        retryPayload.masked_persona = maskedPersona
      }
      const retry = await supabase
        .from('posts')
        .insert(retryPayload)
        .select('id')
        .single()
      newPost = retry.data
      error = retry.error
    }

    // Fallback 2: if Supabase schema cache hasn't reloaded migration 053 yet
    if (error && /is_masked|masked_persona/i.test(error.message)) {
      const basicPayload = {
        author_id: userRes.user.id,
        content: isMasked ? `🎭 [Masked Voice: ${maskedPersona}]\n${finalContent}` : (finalContent || 'Voice attachment'),
        image_urls: uploadedUrls,
      }
      const retry = await supabase
        .from('posts')
        .insert(basicPayload)
        .select('id')
        .single()
      newPost = retry.data
      error = retry.error
    }

    if (!error && newPost && showPollCreator && pollQuestion.trim()) {
      const validOptions = pollOptions.filter((o) => o.trim() !== '')
      if (validOptions.length >= 2) {
        const { data: newPoll } = await supabase
          .from('polls')
          .insert({
            post_id: newPost.id,
            question: pollQuestion.trim(),
          })
          .select('id')
          .single()

        if (newPoll) {
          const optionRows = validOptions.map((opt, idx) => ({
            poll_id: newPoll.id,
            option_text: opt.trim(),
            option_order: idx,
            vote_count: 0,
          }))
          await supabase.from('poll_options').insert(optionRows)
        }
      }
    }

    setLoading(false)

    if (error) {
      toast(`Publish failed: ${error.message}`)
    } else {
      router.push('/feed')
      router.refresh()
    }
  }

  const isPublishEnabled =
    !loading &&
    (content.trim().length > 0 ||
      selectedImages.length > 0 ||
      videoFile !== null ||
      selectedGif !== null ||
      (showPollCreator && pollQuestion.trim() !== '' && pollOptions.filter((o) => o.trim()).length >= 2))

  return (
    <div
      className="fixed inset-x-0 top-0 h-[100dvh] bg-[#f8f8fb] dark:bg-[#09090f] text-gray-900 dark:text-gray-100 flex flex-col overflow-hidden transition-colors"
      style={
        viewportHeight
          ? {
              height: `${viewportHeight}px`,
              transform: viewportOffsetTop ? `translateY(${viewportOffsetTop}px)` : undefined,
            }
          : undefined
      }
    >
      {/* ── Hidden File Inputs ── */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        onChange={handleImageUpload}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleImageUpload}
        className="hidden"
      />

      {/* ── Top Header Bar ── */}
      <header className="sticky top-0 z-30 bg-white/85 dark:bg-[#111119]/85 backdrop-blur-xl border-b border-gray-200/70 dark:border-white/[0.08] px-4 py-3 flex items-center justify-between">
        <button
          onClick={handleCancel}
          className="text-sm font-semibold text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white transition-colors px-2.5 py-1 rounded-xl hover:bg-gray-100 dark:hover:bg-white/[0.07]"
        >
          Cancel
        </button>

        <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
          New Voice
        </span>

        <button
          onClick={handlePublish}
          disabled={!isPublishEnabled}
          className="btn-primary rounded-full px-5 py-1.5 text-xs font-bold"
        >
          {loading ? (
            <span className="animate-pulse">
              {uploadProgress !== null ? `Uploading (${uploadProgress}%)` : 'Publishing…'}
            </span>
          ) : (
            <span>Post</span>
          )}
        </button>
      </header>

      {videoError && (
        <div className="mx-auto max-w-xl w-full px-4 pt-3">
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-200">
            <span>{videoError}</span>
            <button type="button" onClick={() => setVideoError(null)} className="text-rose-500 hover:text-rose-800">
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Upload Progress Bar */}
      {uploadProgress !== null && (
        <div className="w-full bg-gray-100 h-1.5 overflow-hidden">
          <div
            className="bg-brand-600 h-full transition-all duration-300 ease-out"
            style={{ width: `${uploadProgress}%` }}
          />
        </div>
      )}

      {/* ── Composer Body ── */}
      <main className="flex-1 overflow-y-auto max-w-2xl w-full mx-auto px-4 py-6 space-y-6">
        {/* User Info & Audience Selector */}
        <div className="flex items-center space-x-3">
          <div className="w-11 h-11 rounded-full bg-brand-100 flex items-center justify-center font-bold text-brand-700 text-lg flex-shrink-0">
            {profile?.avatar_url ? (
              <Image src={profile.avatar_url} alt="Profile" width={44} height={44} className="rounded-full object-cover" />
            ) : (
              profile?.display_name?.charAt(0)?.toUpperCase() || 'G'
            )}
          </div>

          <div className="space-y-1">
            <h2 className="text-sm font-bold text-gray-900">
              {profile?.display_name || 'Ghost'}
            </h2>

            {/* Audience Dropdown */}
            <div className="relative inline-block">
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as any)}
                className="text-xs font-semibold bg-gray-100 border border-gray-200 text-gray-700 rounded-full px-2.5 py-0.5 pr-6 appearance-none cursor-pointer outline-none hover:bg-gray-200/70 transition-colors"
              >
                <option value="everyone">🌐 Everyone</option>
                <option value="followers">👥 Followers</option>
                <option value="close_friends">⭐️ Close Friends</option>
              </select>
            </div>
          </div>
        </div>

        {/* Text Input */}
        <div className="relative">
          <textarea
            ref={textareaRef}
            rows={5}
            maxLength={maxLength}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="What's on your mind?"
            className="w-full text-base text-gray-900 dark:text-gray-100 placeholder-gray-400 bg-transparent border-none outline-none resize-none p-0 focus:ring-0 leading-relaxed"
          />
        </div>

        {/* 1-tap Topic Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <span className="text-[11px] font-semibold text-gray-400 mr-1 shrink-0">Topic:</span>
          {TOPIC_PILLS.map((topic) => {
            const active = selectedTopic === topic
            return (
              <button
                key={topic}
                type="button"
                onClick={() => setSelectedTopic(active ? null : topic)}
                className={active ? 'pill-chip-active py-1 px-3 text-xs' : 'pill-chip py-1 px-3 text-xs'}
              >
                #{topic}
              </button>
            )
          })}
        </div>

        {/* Media Previews (Images Grid) */}
        {selectedImages.length > 0 && (
          <div className="grid grid-cols-2 gap-3 pt-2">
            {selectedImages.map((src, index) => (
              <div key={index} className="relative aspect-video rounded-2xl overflow-hidden bg-gray-100 border border-gray-200 group">
                <img src={src} alt={`Upload preview ${index + 1}`} className="w-full h-full object-cover" />
                <button
                  onClick={() => {
                    setSelectedImages((prev) => prev.filter((_, i) => i !== index))
                    setImageFiles((prev) => prev.filter((_, i) => i !== index))
                  }}
                  className="absolute top-2 right-2 p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-full transition-all"
                  title="Remove image"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Video Preview with Quick Edit */}
        {videoPreview && (
          <div className="relative rounded-2xl overflow-hidden bg-black max-h-80 border border-gray-200">
            <video
              src={videoPreview}
              controls
              playsInline
              muted={videoMeta?.muted ?? false}
              className="w-full max-h-80 object-contain"
            />
            <button
              type="button"
              onClick={() => setShowVideoEditor(true)}
              className="absolute top-2.5 left-2.5 px-3 py-1 bg-black/75 hover:bg-black text-white rounded-full text-xs font-bold flex items-center gap-1 shadow z-10"
            >
              <Scissors size={12} /> Edit
            </button>
            <button
              type="button"
              onClick={handleRemoveVideo}
              className="absolute top-2.5 right-2.5 p-1.5 bg-black/70 hover:bg-black text-white rounded-full transition-all z-10"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {showVideoEditor && videoPreview && (
          <QuickVideoEditModal
            videoUrl={videoPreview}
            initialMeta={videoMeta}
            onCancel={() => setShowVideoEditor(false)}
            onSave={(meta) => {
              setVideoMeta(meta)
              setShowVideoEditor(false)
            }}
          />
        )}

        {/* GIF Preview */}
        {selectedGif && (
          <div className="relative rounded-2xl overflow-hidden border border-gray-200 max-w-sm">
            <img src={selectedGif} alt="Selected GIF" className="w-full h-auto rounded-2xl" />
            <button
              onClick={() => setSelectedGif(null)}
              className="absolute top-2 right-2 p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-full transition-all"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Poll Creator Preview Card */}
        {showPollCreator && (
          <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4 space-y-3 relative">
            <button
              onClick={() => {
                setShowPollCreator(false)
                setPollQuestion('')
                setPollOptions(['', ''])
              }}
              className="absolute top-3 right-3 text-gray-400 hover:text-gray-600"
            >
              <X size={16} />
            </button>

            <div className="flex items-center space-x-2">
              <BarChart2 size={16} className="text-brand-600" />
              <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Create a Poll</h3>
            </div>

            <input
              type="text"
              placeholder="Ask a question..."
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              className="input-field text-xs bg-white"
            />

            <div className="space-y-2">
              {pollOptions.map((opt, i) => (
                <div key={i} className="flex items-center space-x-2">
                  <span className="w-5 h-5 rounded-full border border-gray-300 flex items-center justify-center text-[10px] font-bold text-gray-400">
                    {i + 1}
                  </span>
                  <input
                    type="text"
                    placeholder={`Option ${i + 1}`}
                    value={opt}
                    onChange={(e) => handlePollOptionChange(i, e.target.value)}
                    className="input-field text-xs bg-white flex-1"
                  />
                  {pollOptions.length > 2 && (
                    <button
                      onClick={() => handleRemovePollOption(i)}
                      className="text-gray-400 hover:text-red-500 p-1"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {pollOptions.length < 4 && (
              <button
                onClick={handleAddPollOption}
                className="text-xs font-semibold text-brand-600 hover:text-brand-700 flex items-center space-x-1 pt-1"
              >
                <Plus size={14} />
                <span>Add option</span>
              </button>
            )}
          </div>
        )}

        {/* Selected Location Pill */}
        {selectedLocation && !isMasked && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-50 border border-brand-200/80 w-fit text-xs text-brand-700 shadow-2xs">
            <MapPin size={14} className="text-brand-600 shrink-0" />
            <span className="font-semibold">{selectedLocation.name}</span>
            {(selectedLocation.city || selectedLocation.country) && (
              <span className="text-[11px] text-brand-600/70">
                • {[selectedLocation.city, selectedLocation.country].filter(Boolean).join(', ')}
              </span>
            )}
            <button
              type="button"
              onClick={() => setSelectedLocation(null)}
              className="ml-1 p-0.5 hover:bg-brand-200/50 rounded-full text-brand-500"
              title="Remove location"
            >
              <X size={12} />
            </button>
          </div>
        )}

        {/* Masked Voice Persona Selector Card */}
        {isMasked && (
          <div className="p-3.5 rounded-2xl bg-gradient-to-r from-purple-50 via-slate-50 to-brand-50/50 border border-purple-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-purple-600 text-white flex items-center justify-center shrink-0">
                <EyeOff size={16} />
              </div>
              <div>
                <p className="text-xs font-bold text-purple-900">
                  Posting as Masked Voice
                </p>
                <p className="text-[11px] text-purple-700/80">
                  Your identity and profile will remain hidden from other members.
                </p>
              </div>
            </div>

            <select
              value={maskedPersona}
              onChange={(e) => setMaskedPersona(e.target.value)}
              className="text-xs bg-white border border-purple-200 rounded-xl px-3 py-1.5 text-purple-900 font-semibold focus:outline-none cursor-pointer"
            >
              <option value="Thoughtful Owl">🦉 Thoughtful Owl</option>
              <option value="Quiet Thinker">🌙 Quiet Thinker</option>
              <option value="Curious Fox">🦊 Curious Fox</option>
              <option value="Gentle Breeze">🍃 Gentle Breeze</option>
              <option value="Masked Voice">🎭 Masked Voice</option>
            </select>
          </div>
        )}

        {/* Fytro Anonymity Shield Banner/Drawer */}
        {showShieldDrawer && shieldResult && (
          <div className="p-4 rounded-2xl bg-white border border-emerald-200 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className={`p-1.5 rounded-lg ${shieldResult.safe ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-gray-900">
                    {shieldResult.safe ? 'Fytro Shield: Safe to Publish' : 'Fytro Shield: De-Anonymization Alerts Found'}
                  </h4>
                  <p className="text-[11px] text-gray-500">
                    {shieldResult.safe
                      ? 'No personal identity markers, timestamps, or location leaks detected.'
                      : 'We flagged potential clues that could unintentionally reveal your identity.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowShieldDrawer(false)}
                className="text-gray-400 hover:text-gray-600 p-1"
              >
                <X size={16} />
              </button>
            </div>

            {shieldResult.findings && shieldResult.findings.length > 0 && (
              <div className="space-y-2 pt-1">
                {shieldResult.findings.map((f, idx) => (
                  <div key={idx} className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-amber-900 uppercase text-[10px] tracking-wider px-1.5 py-0.5 rounded bg-amber-200/60">
                        {f.type} leak
                      </span>
                      <span className="text-[10px] text-amber-700 font-mono">Severity: {f.severity}</span>
                    </div>
                    <p className="text-amber-950 font-medium">Flagged: <span className="font-bold underline decoration-amber-400">"{f.snippet}"</span></p>
                    <p className="text-amber-800 text-[11px]">Suggestion: {f.suggestion}</p>
                  </div>
                ))}

                {shieldResult.sanitizedText && shieldResult.sanitizedText !== content && (
                  <button
                    type="button"
                    onClick={applySanitizedText}
                    className="w-full mt-2 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-xs"
                  >
                    <Sparkles size={14} />
                    <span>Auto-Sanitize & Protect Anonymity</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* ── Attachment Toolbar (Sticky Bottom) ── */}
      <footer className="sticky bottom-0 bg-white border-t border-gray-200 px-4 py-3 z-30">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-1 sm:space-x-2">
            <button
              onClick={() => imageInputRef.current?.click()}
              className="p-2.5 text-gray-500 hover:text-brand-600 hover:bg-brand-50 rounded-full transition-colors"
              title="Gallery"
            >
              <ImageIcon size={20} />
            </button>

            <button
              onClick={() => cameraInputRef.current?.click()}
              className="p-2.5 text-gray-500 hover:text-brand-600 hover:bg-brand-50 rounded-full transition-colors"
              title="Camera"
            >
              <Camera size={20} />
            </button>

            <button
              onClick={() => setShowGifPicker((prev) => !prev)}
              className="p-2.5 text-gray-500 hover:text-brand-600 hover:bg-brand-50 rounded-full transition-colors"
              title="GIF"
            >
              <Film size={20} />
            </button>

            <button
              onClick={() => setShowEmojiPicker((prev) => !prev)}
              className="p-2.5 text-gray-500 hover:text-brand-600 hover:bg-brand-50 rounded-full transition-colors"
              title="Emoji"
            >
              <Smile size={20} />
            </button>

            <button
              onClick={() => setShowPollCreator((prev) => !prev)}
              className={`p-2.5 rounded-full transition-colors ${
                showPollCreator ? 'text-brand-600 bg-brand-50' : 'text-gray-500 hover:text-brand-600 hover:bg-brand-50'
              }`}
              title="Poll"
            >
              <BarChart2 size={20} />
            </button>

            {/* Location Tagging */}
            {!isMasked && (
              <button
                type="button"
                onClick={() => setShowLocationPicker(true)}
                className={`p-2.5 rounded-full transition-colors ${
                  selectedLocation
                    ? 'text-brand-600 bg-brand-50'
                    : 'text-gray-500 hover:text-brand-600 hover:bg-brand-50'
                }`}
                title="Add Location"
              >
                <MapPin size={20} />
              </button>
            )}

            {/* Masked Voices Toggle */}
            <button
              type="button"
              onClick={() => setIsMasked((prev) => !prev)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                isMasked
                  ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 ring-1 ring-purple-400/50'
                  : 'text-gray-500 hover:text-purple-600 hover:bg-purple-50'
              }`}
              title="Speak with Mask (Hide your identity from other members)"
            >
              <EyeOff size={16} />
              <span>{isMasked ? 'Masked' : 'Mask'}</span>
            </button>

            {/* Fytro Anonymity Shield Scanner Button */}
            <button
              type="button"
              onClick={handleScanWithShield}
              disabled={!content.trim() || isShieldScanning}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                shieldResult && !shieldResult.safe
                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
              } disabled:opacity-40 disabled:cursor-not-allowed`}
              title="Fytro Anonymity Shield: Scan draft for accidental personal leaks"
            >
              <ShieldCheck size={16} className={isShieldScanning ? 'animate-spin' : ''} />
              <span>{isShieldScanning ? 'Scanning...' : 'Fytro Shield'}</span>
            </button>
          </div>

          <div className="text-xs font-mono text-gray-400">
            {content.length} / {maxLength}
          </div>
        </div>

        {/* Popovers: GIF Picker */}
        {showGifPicker && (
          <div className="max-w-2xl mx-auto mt-3 p-3 bg-gray-50 border border-gray-200 rounded-2xl space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-gray-700">
              <span>Select a GIF</span>
              <button onClick={() => setShowGifPicker(false)}>
                <X size={14} />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SAMPLE_GIFS.map((gif, idx) => (
                <img
                  key={idx}
                  src={gif}
                  alt={`GIF ${idx}`}
                  onClick={() => {
                    setSelectedGif(gif)
                    setShowGifPicker(false)
                  }}
                  className="w-full h-24 object-cover rounded-xl cursor-pointer hover:opacity-80 transition-opacity border border-gray-200"
                />
              ))}
            </div>
          </div>
        )}

        {/* Popovers: Emoji Picker */}
        {showEmojiPicker && (
          <div className="max-w-2xl mx-auto mt-3 p-3 bg-gray-50 border border-gray-200 rounded-2xl flex items-center justify-between">
            <div className="flex items-center space-x-2 flex-wrap">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  onClick={() => {
                    setContent((prev) => prev + e)
                    setShowEmojiPicker(false)
                  }}
                  className="text-xl p-1.5 hover:bg-gray-200 rounded-xl transition-colors"
                >
                  {e}
                </button>
              ))}
            </div>
            <button onClick={() => setShowEmojiPicker(false)} className="text-gray-400 hover:text-gray-600">
              <X size={14} />
            </button>
          </div>
        )}
      </footer>

      {/* Discard Confirmation Modal */}
      {showDiscardModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl text-center">
            <h3 className="text-lg font-bold text-gray-900">Discard Voice?</h3>
            <p className="text-xs text-gray-500">
              Your post draft will be deleted. This action cannot be undone.
            </p>
            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => setShowDiscardModal(false)}
                className="flex-1 py-2.5 border border-gray-200 text-gray-700 font-semibold rounded-2xl text-xs hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowDiscardModal(false)
                  router.back()
                }}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-2xl text-xs shadow-md"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Location Picker Modal */}
      <LocationPickerModal
        isOpen={showLocationPicker}
        onClose={() => setShowLocationPicker(false)}
        initialSelected={selectedLocation}
        onSelectLocation={(loc) => setSelectedLocation(loc)}
      />
    </div>
  )
}

export default function CreatePostPage(): React.JSX.Element {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white flex items-center justify-center text-sm text-gray-400">Loading editor...</div>}>
      <CreatePostContent />
    </Suspense>
  )
}
