'use client'

import React, { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX, Crop, Image as ImageIcon, Play, Pause, Check, Captions, Type, Settings, Bookmark, Sparkles } from 'lucide-react'
import type { VideoCropAspect, VideoEditMeta } from '@private-voices/shared'

interface QuickVideoEditModalProps {
  videoUrl: string
  initialMeta?: VideoEditMeta | null
  onCancel: () => void
  onSave: (meta: VideoEditMeta, posterDataUrl?: string | null) => void
}

const ASPECTS: Array<{ id: VideoCropAspect; label: string }> = [
  { id: '3:4', label: '3:4' },
  { id: '1:1', label: '1:1' },
  { id: '4:3', label: '4:3' },
  { id: '3:2', label: '3:2' },
  { id: '2:3', label: '2:3' },
  { id: 'custom', label: 'Custom' },
]
const VOICES: Array<{ id: 'original' | 'deep' | 'soft'; label: string }> = [
  { id: 'original', label: 'Original' },
  { id: 'deep', label: 'Deep Mask' },
  { id: 'soft', label: 'Soft Pitch' },
]

function fmt(sec: number) {
  const s = Math.max(0, Math.floor(sec))
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`
}

export default function QuickVideoEditModal({
  videoUrl,
  initialMeta,
  onCancel,
  onSave,
}: QuickVideoEditModalProps): React.JSX.Element {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [duration, setDuration] = useState(0)
  const [trimStart, setTrimStart] = useState(initialMeta?.trimStart ?? 0)
  const [trimEnd, setTrimEnd] = useState(initialMeta?.trimEnd ?? 0)
  const [muted, setMuted] = useState(initialMeta?.muted ?? false)
  const [aspect, setAspect] = useState<VideoCropAspect>(
    initialMeta?.aspect && ASPECTS.some((a) => a.id === initialMeta.aspect) ? initialMeta.aspect : '3:4'
  )
  const [customW, setCustomW] = useState(initialMeta?.customAspect?.width ?? 4)
  const [customH, setCustomH] = useState(initialMeta?.customAspect?.height ?? 5)
  const [voiceMask, setVoiceMask] = useState<'original' | 'deep' | 'soft'>(initialMeta?.voiceMask ?? 'original')
  const [posterUrl, setPosterUrl] = useState<string | null>(initialMeta?.posterUrl ?? null)
  const [coverFlash, setCoverFlash] = useState(false)
  const [paused, setPaused] = useState(false)
  const [captionsEnabled, setCaptionsEnabled] = useState(initialMeta?.captionsEnabled ?? false)
  const [captionText, setCaptionText] = useState(initialMeta?.captionText ?? '')
  const [overlayText, setOverlayText] = useState(initialMeta?.overlayText ?? '')
  const [coverSource, setCoverSource] = useState<'frame' | 'fytro'>(initialMeta?.coverSource ?? 'frame')
  const [loop, setLoop] = useState(initialMeta?.loop ?? true)
  const [allowDownload, setAllowDownload] = useState(initialMeta?.allowDownload ?? true)
  const [hdQuality, setHdQuality] = useState(initialMeta?.hdQuality ?? true)
  const [activePanel, setActivePanel] = useState<'none' | 'captions' | 'text' | 'settings'>('none')
  const [savedFlash, setSavedFlash] = useState(false)

  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    v.muted = muted
    v.playbackRate = voiceMask === 'deep' ? 0.88 : voiceMask === 'soft' ? 1.12 : 1
  }, [muted, voiceMask])

  const handleLoadedMetadata = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const dur = e.currentTarget.duration || 0
    setDuration(dur)
    if (!initialMeta?.trimEnd || initialMeta.trimEnd > dur) {
      setTrimEnd(Math.floor(dur * 10) / 10)
    }
  }

  const handleTimeUpdate = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const v = e.currentTarget
    const end = trimEnd > trimStart ? trimEnd : duration
    if (end > 0 && v.currentTime >= end) {
      v.currentTime = trimStart
    }
  }

  const togglePlay = () => {
    const v = videoRef.current
    if (!v) return
    if (v.paused) {
      if (v.currentTime < trimStart || (trimEnd > trimStart && v.currentTime >= trimEnd)) {
        v.currentTime = trimStart
      }
      v.play().catch(() => {})
      setPaused(false)
    } else {
      v.pause()
      setPaused(true)
    }
  }

  const captureCover = () => {
    const v = videoRef.current
    if (!v || !v.videoWidth || !v.videoHeight) return
    const canvas = document.createElement('canvas')
    canvas.width = Math.min(720, v.videoWidth)
    canvas.height = Math.round((canvas.width / v.videoWidth) * v.videoHeight)
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8)
    setPosterUrl(dataUrl)
    setCoverFlash(true)
    setTimeout(() => setCoverFlash(false), 1200)
  }

  const aspectRatioStyle: React.CSSProperties =
    aspect === '1:1'
      ? { aspectRatio: '1 / 1' }
      : aspect === '4:3'
      ? { aspectRatio: '4 / 3' }
      : aspect === '3:4'
      ? { aspectRatio: '3 / 4' }
      : aspect === '3:2'
      ? { aspectRatio: '3 / 2' }
      : aspect === '2:3'
      ? { aspectRatio: '2 / 3' }
      : aspect === 'custom'
      ? { aspectRatio: `${Math.max(1, customW)} / ${Math.max(1, customH)}` }
      : { aspectRatio: '3 / 4' }

  const buildMeta = (): VideoEditMeta => ({
    trimStart: Number(trimStart.toFixed(1)),
    trimEnd: Number((trimEnd || duration).toFixed(1)),
    muted,
    aspect,
    customAspect: aspect === 'custom' ? { width: Math.max(1, customW), height: Math.max(1, customH) } : null,
    voiceMask,
    posterUrl,
    captionsEnabled,
    captionText: captionText.trim() || null,
    overlayText: overlayText.trim() || null,
    coverSource,
    loop,
    allowDownload,
    hdQuality,
  })

  const handleSaveDraft = () => {
    try {
      localStorage.setItem('pv_video_edit_draft', JSON.stringify(buildMeta()))
    } catch {
      // ignore storage errors
    }
    setSavedFlash(true)
    setTimeout(() => setSavedFlash(false), 1500)
  }

  return (
    <div className="fixed inset-0 z-50 bg-black text-white flex flex-col justify-between">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <button type="button" onClick={onCancel} className="text-sm text-white/75 hover:text-white font-medium">
          Cancel
        </button>
        <span className="text-sm font-bold tracking-tight">Edit Video</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSaveDraft}
            className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold flex items-center gap-1"
          >
            {savedFlash ? <Check size={13} className="text-emerald-400" /> : <Bookmark size={13} />}
            <span>{savedFlash ? 'Saved' : 'Save'}</span>
          </button>
          <button
            type="button"
            onClick={() => onSave(buildMeta(), posterUrl)}
            className="px-4 py-1.5 rounded-full bg-violet-600 hover:bg-violet-500 text-xs font-bold"
          >
            Done
          </button>
        </div>
      </div>

      {/* Preview */}
      <div className="flex-1 flex items-center justify-center p-4 min-h-0 relative" onClick={togglePlay}>
        <video
          ref={videoRef}
          src={videoUrl}
          autoPlay
          playsInline
          loop={loop}
          onLoadedMetadata={handleLoadedMetadata}
          onTimeUpdate={handleTimeUpdate}
          style={aspectRatioStyle}
          className="w-full max-w-md max-h-[52vh] rounded-2xl bg-zinc-950 object-cover"
        />
        {overlayText.trim() && (
          <div className="pointer-events-none absolute inset-x-8 top-1/2 -translate-y-1/2 text-center">
            <span className="inline-block px-3 py-1.5 rounded-xl bg-black/65 text-white font-bold text-sm shadow-lg">
              {overlayText}
            </span>
          </div>
        )}
        {captionsEnabled && (
          <div className="pointer-events-none absolute inset-x-8 bottom-6 text-center">
            <span className="inline-block px-3 py-1 rounded-lg bg-black/75 text-white text-xs font-medium">
              {captionText.trim() || 'Auto-captions enabled'}
            </span>
          </div>
        )}
        {paused && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-14 h-14 rounded-full bg-black/60 flex items-center justify-center">
              <Play size={24} fill="white" />
            </div>
          </div>
        )}
      </div>

      {/* Quick Controls + Trim */}
      <div className="px-4 pb-6 pt-3 bg-zinc-950/90 border-t border-white/10 space-y-3 max-w-lg w-full mx-auto">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border ${
              muted ? 'bg-rose-500/20 border-rose-500/40 text-rose-200' : 'bg-white/10 border-white/15'
            }`}
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            {muted ? 'Muted' : 'Sound On'}
          </button>

          <div className="flex items-center gap-1.5 flex-wrap">
            <Crop size={14} className="text-white/70 mr-0.5" />
            {ASPECTS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAspect(opt.id)}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                  aspect === opt.id
                    ? 'bg-violet-600 border-violet-400 text-white'
                    : 'bg-white/10 border-white/15 text-white/80 hover:bg-white/15'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {aspect === 'custom' && (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="number"
                min={1}
                max={32}
                value={customW}
                onChange={(e) => setCustomW(Math.max(1, Number(e.target.value) || 1))}
                className="w-12 px-2 py-1 rounded-lg bg-white/10 border border-white/15 text-center"
              />
              <span>:</span>
              <input
                type="number"
                min={1}
                max={32}
                value={customH}
                onChange={(e) => setCustomH(Math.max(1, Number(e.target.value) || 1))}
                className="w-12 px-2 py-1 rounded-lg bg-white/10 border border-white/15 text-center"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setCoverSource('fytro')
              captureCover()
            }}
            className="px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 bg-white/10 border border-white/15"
          >
            {coverFlash ? <Check size={14} className="text-emerald-400" /> : <Sparkles size={14} className="text-violet-300" />}
            {coverFlash ? 'Cover Set' : 'Cover (Fytro)'}
          </button>

          <button
            type="button"
            onClick={() => {
              setCaptionsEnabled((c) => !c)
              setActivePanel((p) => (p === 'captions' ? 'none' : 'captions'))
            }}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border ${
              captionsEnabled ? 'bg-violet-600/25 border-violet-400/50 text-violet-200' : 'bg-white/10 border-white/15'
            }`}
          >
            <Captions size={14} />
            Captions
          </button>

          <button
            type="button"
            onClick={() => setActivePanel((p) => (p === 'text' ? 'none' : 'text'))}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border ${
              overlayText.trim() || activePanel === 'text'
                ? 'bg-violet-600/25 border-violet-400/50 text-violet-200'
                : 'bg-white/10 border-white/15'
            }`}
          >
            <Type size={14} />
            Text
          </button>

          <button
            type="button"
            onClick={() => setActivePanel((p) => (p === 'settings' ? 'none' : 'settings'))}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border ${
              activePanel === 'settings' ? 'bg-violet-600/25 border-violet-400/50 text-violet-200' : 'bg-white/10 border-white/15'
            }`}
          >
            <Settings size={14} />
            Settings
          </button>

          <button
            type="button"
            onClick={() =>
              setVoiceMask((v) => {
                const idx = VOICES.findIndex((o) => o.id === v)
                return VOICES[(idx + 1) % VOICES.length].id
              })
            }
            className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border ${
              voiceMask !== 'original'
                ? 'bg-violet-600/25 border-violet-400/50 text-violet-200'
                : 'bg-white/10 border-white/15'
            }`}
          >
            <span>🎭 Voice: {VOICES.find((v) => v.id === voiceMask)?.label}</span>
          </button>
        </div>

        {activePanel === 'captions' && (
          <div className="flex items-center gap-2 pt-1">
            <input
              value={captionText}
              onChange={(e) => {
                setCaptionText(e.target.value)
                if (!captionsEnabled) setCaptionsEnabled(true)
              }}
              placeholder="Enter or edit video captions..."
              className="flex-1 bg-white/10 border border-white/15 rounded-xl px-3 py-1.5 text-xs placeholder-white/40"
            />
          </div>
        )}

        {activePanel === 'text' && (
          <div className="flex items-center gap-2 pt-1">
            <input
              value={overlayText}
              onChange={(e) => setOverlayText(e.target.value)}
              placeholder="Add on-video text overlay..."
              className="flex-1 bg-white/10 border border-white/15 rounded-xl px-3 py-1.5 text-xs placeholder-white/40"
            />
          </div>
        )}

        {activePanel === 'settings' && (
          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-white/80">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
              Loop playback
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={allowDownload} onChange={(e) => setAllowDownload(e.target.checked)} />
              Allow save/download
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={hdQuality} onChange={(e) => setHdQuality(e.target.checked)} />
              HD quality
            </label>
          </div>
        )}

        {/* Trim Start / End */}
        {duration > 0 && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs text-white/70">
              <span>Trim Clip</span>
              <span className="font-semibold text-violet-300 tabular-nums">
                {fmt(trimStart)} – {fmt(trimEnd || duration)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-[11px] text-white/60">
              <label className="space-y-1">
                <span>Start ({fmt(trimStart)})</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, (trimEnd || duration) - 1)}
                  step={0.5}
                  value={trimStart}
                  onChange={(e) => {
                    const val = Number(e.target.value)
                    setTrimStart(val)
                    if (videoRef.current) videoRef.current.currentTime = val
                  }}
                  className="w-full accent-violet-500"
                />
              </label>
              <label className="space-y-1">
                <span>End ({fmt(trimEnd || duration)})</span>
                <input
                  type="range"
                  min={Math.min(duration, trimStart + 1)}
                  max={duration}
                  step={0.5}
                  value={trimEnd || duration}
                  onChange={(e) => setTrimEnd(Number(e.target.value))}
                  className="w-full accent-violet-500"
                />
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
