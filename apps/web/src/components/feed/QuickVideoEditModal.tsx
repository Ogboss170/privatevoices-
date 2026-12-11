'use client'

import React, { useEffect, useRef, useState } from 'react'
import {
  Volume2,
  VolumeX,
  Crop,
  Play,
  Check,
  Captions,
  Type,
  Settings,
  Sparkles,
  Scissors,
  X,
  Image as ImageIcon,
  Download,
} from 'lucide-react'
import type { VideoCropAspect, VideoEditMeta } from '@private-voices/shared'

const MAX_VIDEO_SECONDS = 60

interface QuickVideoEditModalProps {
  videoUrl: string
  initialMeta?: VideoEditMeta | null
  onCancel: () => void
  onSave: (meta: VideoEditMeta, posterDataUrl?: string | null) => void
}

type ToolId = 'trim' | 'crop' | 'text' | 'captions' | 'cover' | 'sound' | 'settings'

const ASPECTS: Array<{ id: VideoCropAspect; label: string }> = [
  { id: 'original', label: 'Original' },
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
  const [currentTime, setCurrentTime] = useState(0)
  const [trimStart, setTrimStart] = useState(initialMeta?.trimStart ?? 0)
  const [trimEnd, setTrimEnd] = useState(initialMeta?.trimEnd ?? 0)
  const [muted, setMuted] = useState(initialMeta?.muted ?? false)
  const [aspect, setAspect] = useState<VideoCropAspect>(
    initialMeta?.aspect && ASPECTS.some((a) => a.id === initialMeta.aspect) ? initialMeta.aspect : 'original'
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
  const [activeTool, setActiveTool] = useState<ToolId | null>(null)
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
    const cap = Math.min(dur, MAX_VIDEO_SECONDS)
    if (!initialMeta?.trimEnd || initialMeta.trimEnd > dur) {
      setTrimEnd(Math.floor(cap * 10) / 10)
    } else if (initialMeta.trimEnd - (initialMeta.trimStart ?? 0) > MAX_VIDEO_SECONDS) {
      setTrimEnd((initialMeta.trimStart ?? 0) + MAX_VIDEO_SECONDS)
    }
  }

  const handleTimeUpdate = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const v = e.currentTarget
    setCurrentTime(v.currentTime)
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
    setPosterUrl(canvas.toDataURL('image/jpeg', 0.8))
    setCoverFlash(true)
    setTimeout(() => setCoverFlash(false), 1200)
  }

  const effectiveEnd = trimEnd > trimStart ? trimEnd : duration
  const clipLength = Math.max(0, effectiveEnd - trimStart)

  const aspectRatioStyle: React.CSSProperties =
    aspect === 'original'
      ? {}
      : aspect === '1:1'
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
      : {}

  const buildMeta = (): VideoEditMeta => ({
    trimStart: Number(trimStart.toFixed(1)),
    trimEnd: Number(Math.min(trimStart + MAX_VIDEO_SECONDS, trimEnd || duration).toFixed(1)),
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

  const tools: Array<{ id: ToolId; label: string; icon: React.ReactNode; active: boolean }> = [
    { id: 'trim', label: 'Trim', icon: <Scissors size={20} />, active: trimStart > 0 || (trimEnd > 0 && trimEnd < duration) },
    { id: 'crop', label: 'Crop', icon: <Crop size={20} />, active: aspect !== 'original' },
    { id: 'text', label: 'Text', icon: <Type size={20} />, active: !!overlayText.trim() },
    { id: 'captions', label: 'Captions', icon: <Captions size={20} />, active: captionsEnabled },
    { id: 'cover', label: 'Cover', icon: <ImageIcon size={20} />, active: !!posterUrl },
    { id: 'sound', label: 'Sound', icon: muted ? <VolumeX size={20} /> : <Volume2 size={20} />, active: muted || voiceMask !== 'original' },
    { id: 'settings', label: 'Settings', icon: <Settings size={20} />, active: false },
  ]

  const selStartPct = duration > 0 ? (trimStart / duration) * 100 : 0
  const selEndPct = duration > 0 ? (effectiveEnd / duration) * 100 : 100
  const playPct = duration > 0 ? (currentTime / duration) * 100 : 0

  return (
    <div className="fixed inset-0 z-50 bg-black text-white flex flex-col">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 py-3">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel"
          className="p-2 -ml-2 rounded-full hover:bg-white/10 transition-colors"
        >
          <X size={22} />
        </button>
        <span className="text-sm font-semibold tracking-tight">Edit video</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSaveDraft}
            className="px-3 py-1.5 rounded-full text-xs font-semibold text-white/80 hover:bg-white/10 transition-colors flex items-center gap-1"
          >
            {savedFlash ? <Check size={13} className="text-emerald-400" /> : null}
            <span>{savedFlash ? 'Saved' : 'Save'}</span>
          </button>
          <button
            type="button"
            onClick={() => onSave(buildMeta(), posterUrl)}
            className="px-4 py-1.5 rounded-full bg-violet-600 hover:bg-violet-500 text-xs font-bold transition-colors"
          >
            Done
          </button>
        </div>
      </div>

      {/* Preview */}
      <div className="flex-1 min-h-0 flex items-center justify-center px-4 relative" onClick={togglePlay}>
        <div className="relative max-h-full flex items-center justify-center">
          <video
            ref={videoRef}
            src={videoUrl}
            autoPlay
            playsInline
            loop={loop}
            onLoadedMetadata={handleLoadedMetadata}
            onTimeUpdate={handleTimeUpdate}
            style={aspectRatioStyle}
            className={`w-full max-w-md max-h-[58vh] rounded-xl bg-zinc-950 ${
              aspect === 'original' ? 'object-contain' : 'object-cover'
            }`}
          />
          {overlayText.trim() && (
            <div className="pointer-events-none absolute inset-x-6 top-1/2 -translate-y-1/2 text-center">
              <span className="inline-block px-3 py-1.5 rounded-xl bg-black/60 text-white font-bold text-base shadow-lg">
                {overlayText}
              </span>
            </div>
          )}
          {captionsEnabled && (
            <div className="pointer-events-none absolute inset-x-6 bottom-8 text-center">
              <span className="inline-block px-3 py-1 rounded-lg bg-black/70 text-white text-xs font-medium">
                {captionText.trim() || 'Auto-captions enabled'}
              </span>
            </div>
          )}
          {paused && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-16 h-16 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center">
                <Play size={26} fill="white" />
              </div>
            </div>
          )}
          <div className="pointer-events-none absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/55 text-[11px] font-semibold tabular-nums">
            {fmt(clipLength)} / {fmt(MAX_VIDEO_SECONDS)}
          </div>
          <div className="pointer-events-none absolute bottom-0 inset-x-0 h-0.5 bg-white/20 rounded-b-xl overflow-hidden">
            <div className="h-full bg-white" style={{ width: `${playPct}%` }} />
          </div>
        </div>
      </div>

      {/* Tool Panel (slides open when a tool is tapped) */}
      <div
        className={`overflow-hidden transition-all duration-300 ease-out ${
          activeTool ? 'max-h-72 opacity-100' : 'max-h-0 opacity-0'
        }`}
      >
        <div className="mx-auto w-full max-w-lg px-5 pt-4 pb-3 space-y-3 bg-zinc-950/95 backdrop-blur-md rounded-t-3xl border-t border-white/10">
          <div className="mx-auto h-1 w-9 rounded-full bg-white/20" />

          {activeTool === 'trim' && duration > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white/60">Trim (max {MAX_VIDEO_SECONDS}s)</span>
                <span className="font-semibold tabular-nums text-violet-300">
                  {fmt(trimStart)} – {fmt(effectiveEnd)} · {fmt(clipLength)}
                </span>
              </div>
              <div className="relative h-2 rounded-full bg-white/10">
                <div
                  className="absolute inset-y-0 rounded-full bg-violet-500"
                  style={{ left: `${selStartPct}%`, width: `${Math.max(0, selEndPct - selStartPct)}%` }}
                />
                <div className="absolute -top-0.5 h-3 w-0.5 bg-white" style={{ left: `${playPct}%` }} />
              </div>
              <div className="grid grid-cols-2 gap-4 text-[11px] text-white/60">
                <label className="space-y-1">
                  <span>Start {fmt(trimStart)}</span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, effectiveEnd - 1)}
                    step={0.5}
                    value={trimStart}
                    onChange={(e) => {
                      const val = Number(e.target.value)
                      setTrimStart(val)
                      if (effectiveEnd - val > MAX_VIDEO_SECONDS) setTrimEnd(val + MAX_VIDEO_SECONDS)
                      if (videoRef.current) videoRef.current.currentTime = val
                    }}
                    className="w-full accent-violet-500"
                  />
                </label>
                <label className="space-y-1">
                  <span>End {fmt(effectiveEnd)}</span>
                  <input
                    type="range"
                    min={Math.min(duration, trimStart + 1)}
                    max={Math.min(duration, trimStart + MAX_VIDEO_SECONDS)}
                    step={0.5}
                    value={effectiveEnd}
                    onChange={(e) => setTrimEnd(Number(e.target.value))}
                    className="w-full accent-violet-500"
                  />
                </label>
              </div>
            </div>
          )}

          {activeTool === 'crop' && (
            <div className="space-y-3">
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {ASPECTS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAspect(opt.id)}
                    className={`flex-shrink-0 px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      aspect === opt.id ? 'bg-white text-black' : 'bg-white/10 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {aspect === 'custom' && (
                <div className="flex items-center justify-center gap-2 text-sm">
                  <input
                    type="number"
                    min={1}
                    max={32}
                    value={customW}
                    onChange={(e) => setCustomW(Math.max(1, Number(e.target.value) || 1))}
                    className="w-14 px-2 py-1.5 rounded-lg bg-white/10 text-center"
                  />
                  <span className="text-white/50">:</span>
                  <input
                    type="number"
                    min={1}
                    max={32}
                    value={customH}
                    onChange={(e) => setCustomH(Math.max(1, Number(e.target.value) || 1))}
                    className="w-14 px-2 py-1.5 rounded-lg bg-white/10 text-center"
                  />
                </div>
              )}
            </div>
          )}

          {activeTool === 'text' && (
            <input
              value={overlayText}
              onChange={(e) => setOverlayText(e.target.value)}
              placeholder="Add text to your video..."
              maxLength={80}
              autoFocus
              className="w-full bg-white/10 rounded-xl px-4 py-2.5 text-sm placeholder-white/40 outline-none focus:ring-1 focus:ring-violet-400"
            />
          )}

          {activeTool === 'captions' && (
            <div className="space-y-3">
              <label className="flex items-center justify-between text-sm">
                <span>Show captions</span>
                <input
                  type="checkbox"
                  checked={captionsEnabled}
                  onChange={(e) => setCaptionsEnabled(e.target.checked)}
                  className="h-4 w-4 accent-violet-500"
                />
              </label>
              <input
                value={captionText}
                onChange={(e) => {
                  setCaptionText(e.target.value)
                  if (!captionsEnabled) setCaptionsEnabled(true)
                }}
                placeholder="Type your captions..."
                className="w-full bg-white/10 rounded-xl px-4 py-2.5 text-sm placeholder-white/40 outline-none focus:ring-1 focus:ring-violet-400"
              />
            </div>
          )}

          {activeTool === 'cover' && duration > 0 && (
            <div className="space-y-3">
              <input
                type="range"
                min={0}
                max={duration}
                step={0.1}
                value={currentTime}
                onChange={(e) => {
                  const t = Number(e.target.value)
                  if (videoRef.current) {
                    videoRef.current.pause()
                    videoRef.current.currentTime = t
                    setPaused(true)
                  }
                }}
                className="w-full accent-violet-500"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCoverSource('frame')
                    captureCover()
                  }}
                  className="flex-1 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  {coverFlash && coverSource === 'frame' ? <Check size={14} className="text-emerald-400" /> : <ImageIcon size={14} />}
                  <span>Use this frame</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCoverSource('fytro')
                    captureCover()
                  }}
                  className="flex-1 px-3 py-2 rounded-xl bg-violet-600/30 hover:bg-violet-600/40 text-violet-100 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  {coverFlash && coverSource === 'fytro' ? <Check size={14} className="text-emerald-400" /> : <Sparkles size={14} />}
                  <span>Cover (Fytro)</span>
                </button>
              </div>
              {posterUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={posterUrl} alt="Cover preview" className="h-16 rounded-lg object-cover mx-auto" />
              )}
            </div>
          )}

          {activeTool === 'sound' && (
            <div className="space-y-3">
              <label className="flex items-center justify-between text-sm">
                <span>Original audio</span>
                <input
                  type="checkbox"
                  checked={!muted}
                  onChange={(e) => setMuted(!e.target.checked)}
                  className="h-4 w-4 accent-violet-500"
                />
              </label>
              <div className="flex gap-2">
                {VOICES.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVoiceMask(v.id)}
                    className={`flex-1 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      voiceMask === v.id ? 'bg-white text-black' : 'bg-white/10 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeTool === 'settings' && (
            <div className="space-y-3 text-sm">
              <label className="flex items-center justify-between">
                <span>Loop playback</span>
                <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} className="h-4 w-4 accent-violet-500" />
              </label>
              <label className="flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Download size={14} /> Allow save / download
                </span>
                <input
                  type="checkbox"
                  checked={allowDownload}
                  onChange={(e) => setAllowDownload(e.target.checked)}
                  className="h-4 w-4 accent-violet-500"
                />
              </label>
              <label className="flex items-center justify-between">
                <span>HD quality</span>
                <input type="checkbox" checked={hdQuality} onChange={(e) => setHdQuality(e.target.checked)} className="h-4 w-4 accent-violet-500" />
              </label>
            </div>
          )}
        </div>
      </div>

      {/* Instagram-style Tool Bar */}
      <div className="bg-black border-t border-white/10 pb-4 pt-2">
        <div className="mx-auto max-w-lg flex items-center justify-around px-2">
          {tools.map((tool) => {
            const selected = activeTool === tool.id
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => setActiveTool((cur) => (cur === tool.id ? null : tool.id))}
                className="flex flex-col items-center gap-1 px-2 py-1 group"
              >
                <span
                  className={`relative w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 ${
                    selected
                      ? 'bg-white text-black scale-105'
                      : 'bg-white/10 text-white group-hover:bg-white/15'
                  }`}
                >
                  {tool.icon}
                  {tool.active && !selected && (
                    <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-violet-400" />
                  )}
                </span>
                <span className={`text-[10px] font-medium ${selected ? 'text-white' : 'text-white/60'}`}>
                  {tool.label}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
