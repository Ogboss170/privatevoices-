'use client'

import React, { useEffect, useRef, useState } from 'react'

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    {
      urls: [
        'turn:openrelay.metered.ca:80',
        'turn:openrelay.metered.ca:443',
        'turn:openrelay.metered.ca:443?transport=tcp',
      ],
      username: 'openrelay',
      credential: 'openrelay',
    },
  ],
  iceCandidatePoolSize: 10,
}

export default function CallBridgePage() {
  const localVideoRef = useRef<HTMLVideoElement>(null)
  const remoteVideoRef = useRef<HTMLVideoElement>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([])
  const [status, setStatus] = useState('Initializing...')
  const [isVideo, setIsVideo] = useState(false)

  const postToRN = (msg: any) => {
    try {
      ;(window as any).ReactNativeWebView?.postMessage(JSON.stringify(msg))
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const callType = params.get('type') === 'video' ? 'video' : 'audio'
    const isIncoming = params.get('incoming') === '1'
    setIsVideo(callType === 'video')

    let cancelled = false

    async function init() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: callType === 'video' ? { facingMode: 'user' } : false,
        })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream
        }

        const pc = new RTCPeerConnection(ICE_SERVERS)
        pcRef.current = pc
        stream.getTracks().forEach((track) => pc.addTrack(track, stream))

        pc.ontrack = (e) => {
          const remote = e.streams?.[0]
          if (remote && remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = remote
          }
          setStatus('Connected')
        }

        pc.onicecandidate = (e) => {
          if (e.candidate) {
            postToRN({ action: 'ice_candidate', candidate: e.candidate })
          }
        }

        if (!isIncoming) {
          const offer = await pc.createOffer()
          await pc.setLocalDescription(offer)
          postToRN({ action: 'sdp_offer', sdp: offer })
          setStatus('Calling...')
        } else {
          postToRN({ action: 'bridge_ready' })
          setStatus('Connecting...')
        }
      } catch (err: any) {
        setStatus(err?.message || 'Camera/Mic permission required')
      }
    }

    init()

    const handleBridgeMessage = async (raw: string) => {
      try {
        const msg = JSON.parse(raw)
        const pc = pcRef.current
        if (!msg) return

        if (msg.action === 'set_muted') {
          streamRef.current?.getAudioTracks().forEach((t) => {
            t.enabled = !msg.muted
          })
          return
        }
        if (msg.action === 'set_camera_off') {
          streamRef.current?.getVideoTracks().forEach((t) => {
            t.enabled = !msg.cameraOff
          })
          return
        }
        if (!pc) return

        if (msg.action === 'sdp_offer' && msg.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp))
          while (pendingIceRef.current.length > 0) {
            const c = pendingIceRef.current.shift()
            if (c) await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {})
          }
          const answer = await pc.createAnswer()
          await pc.setLocalDescription(answer)
          postToRN({ action: 'sdp_answer', sdp: answer })
        } else if (msg.action === 'sdp_answer' && msg.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp))
          while (pendingIceRef.current.length > 0) {
            const c = pendingIceRef.current.shift()
            if (c) await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {})
          }
        } else if (msg.action === 'ice_candidate' && msg.candidate) {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {})
          } else {
            pendingIceRef.current.push(msg.candidate)
          }
        }
      } catch {
        // ignore malformed bridge message
      }
    }

    ;(window as any).__handleRNBridgeMessage = handleBridgeMessage
    const onMsg = (e: MessageEvent) => {
      if (typeof e.data === 'string') handleBridgeMessage(e.data)
    }
    window.addEventListener('message', onMsg)

    return () => {
      cancelled = true
      window.removeEventListener('message', onMsg)
      pcRef.current?.close()
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  return (
    <div className="fixed inset-0 bg-[#05030f] text-white flex items-center justify-center overflow-hidden">
      <video
        ref={remoteVideoRef}
        autoPlay
        playsInline
        className={isVideo ? 'w-full h-full object-cover' : 'hidden'}
      />
      {isVideo && (
        <video
          ref={localVideoRef}
          autoPlay
          playsInline
          muted
          className="absolute bottom-4 right-4 w-24 h-36 rounded-2xl object-cover border border-white/25 shadow-xl"
        />
      )}
      {!isVideo && (
        <div className="text-center space-y-2">
          <div className="text-sm font-bold text-violet-300">Private Voices WebRTC Bridge</div>
          <div className="text-xs text-white/60">{status}</div>
        </div>
      )}
    </div>
  )
}
