import { useEffect, useRef, useState } from 'react'
import type { DMCallStatus, DMCallType } from '@private-voices/shared'

let webrtcMod: any = null
try {
  // Dynamically require so Expo Go does not crash when native module is absent
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  webrtcMod = require('react-native-webrtc')
} catch {
  webrtcMod = null
}

const ICE_SERVERS = {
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

interface UseMobileWebRTCArgs {
  isOpen: boolean
  callType: DMCallType
  callStatus: DMCallStatus
  isIncoming: boolean
  callId: string | null
  conversationId: string
  channel: any
  currentUserId: string
  partnerId: string
  muted: boolean
  cameraOff: boolean
}

export function useMobileWebRTC({
  isOpen,
  callType,
  callStatus,
  isIncoming,
  callId,
  conversationId,
  channel,
  currentUserId,
  partnerId,
  muted,
  cameraOff,
}: UseMobileWebRTCArgs) {
  const [localStreamUrl, setLocalStreamUrl] = useState<string | null>(null)
  const [remoteStreamUrl, setRemoteStreamUrl] = useState<string | null>(null)
  const pcRef = useRef<any>(null)
  const localStreamRef = useRef<any>(null)
  const pendingIceRef = useRef<any[]>([])

  const webrtcAvailable = !!webrtcMod?.RTCPeerConnection
  const RTCViewComponent = webrtcMod?.RTCView || null

  // Sync mute & camera state onto local tracks
  useEffect(() => {
    if (!localStreamRef.current) return
    localStreamRef.current.getAudioTracks?.().forEach((t: any) => {
      t.enabled = !muted
    })
  }, [muted])

  useEffect(() => {
    if (!localStreamRef.current) return
    localStreamRef.current.getVideoTracks?.().forEach((t: any) => {
      t.enabled = !cameraOff
    })
  }, [cameraOff])

  // Initialize PeerConnection & local media when call opens
  useEffect(() => {
    if (!isOpen || !webrtcAvailable) return
    if (callStatus !== 'outgoing_ringing' && callStatus !== 'connected' && callStatus !== 'incoming_ringing') {
      return
    }

    let cancelled = false
    const { RTCPeerConnection, mediaDevices } = webrtcMod

    async function start() {
      try {
        const stream = await mediaDevices.getUserMedia({
          audio: true,
          video: callType === 'video' ? { facingMode: 'user', width: 720, height: 1280 } : false,
        })
        if (cancelled) {
          stream.getTracks().forEach((t: any) => t.stop())
          return
        }
        localStreamRef.current = stream
        setLocalStreamUrl(stream.toURL())

        const pc = new RTCPeerConnection(ICE_SERVERS)
        pcRef.current = pc

        stream.getTracks().forEach((track: any) => pc.addTrack(track, stream))

        pc.ontrack = (event: any) => {
          const remoteStream = event.streams?.[0]
          if (remoteStream) {
            setRemoteStreamUrl(remoteStream.toURL())
          }
        }

        pc.onicecandidate = (event: any) => {
          if (event.candidate && channel && callId) {
            channel.send({
              type: 'broadcast',
              event: 'call_signal',
              payload: {
                callId,
                conversationId,
                type: callType,
                action: 'ice_candidate',
                candidate: event.candidate,
                caller: isIncoming ? { id: partnerId } : { id: currentUserId },
                receiver: isIncoming ? { id: currentUserId } : { id: partnerId },
                timestamp: Date.now(),
              },
            })
          }
        }

        if (!isIncoming && callStatus === 'connected') {
          const offer = await pc.createOffer()
          await pc.setLocalDescription(offer)
          channel?.send({
            type: 'broadcast',
            event: 'call_signal',
            payload: {
              callId,
              conversationId,
              type: callType,
              action: 'sdp_offer',
              sdp: offer,
              caller: { id: currentUserId },
              receiver: { id: partnerId },
              timestamp: Date.now(),
            },
          })
        }
      } catch (err) {
        console.warn('Mobile WebRTC start error:', err)
      }
    }

    start()

    return () => {
      cancelled = true
      if (pcRef.current) {
        pcRef.current.close()
        pcRef.current = null
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t: any) => t.stop())
        localStreamRef.current = null
      }
      setLocalStreamUrl(null)
      setRemoteStreamUrl(null)
      pendingIceRef.current = []
    }
  }, [isOpen, callType, isIncoming, callId, conversationId, webrtcAvailable])

  // Caller sends SDP offer once call transitions to connected
  useEffect(() => {
    if (!isOpen || !webrtcAvailable || isIncoming || callStatus !== 'connected' || !pcRef.current) return
    const pc = pcRef.current
    if (pc.signalingState === 'stable') {
      pc.createOffer()
        .then((offer: any) => pc.setLocalDescription(offer).then(() => offer))
        .then((offer: any) => {
          channel?.send({
            type: 'broadcast',
            event: 'call_signal',
            payload: {
              callId,
              conversationId,
              type: callType,
              action: 'sdp_offer',
              sdp: offer,
              caller: { id: currentUserId },
              receiver: { id: partnerId },
              timestamp: Date.now(),
            },
          })
        })
        .catch(() => {})
    }
  }, [callStatus, isIncoming, isOpen, webrtcAvailable, callId, conversationId, callType, channel, currentUserId, partnerId])

  // Listen for SDP offer, SDP answer, and ICE candidates from peer
  useEffect(() => {
    if (!channel || !isOpen || !webrtcAvailable) return
    const { RTCSessionDescription, RTCIceCandidate } = webrtcMod

    const sub = channel.on('broadcast', { event: 'call_signal' }, async ({ payload }: { payload: any }) => {
      if (!payload || payload.callId !== callId) return
      const pc = pcRef.current
      if (!pc) return

      try {
        if (payload.action === 'sdp_offer' && payload.sdp && isIncoming) {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
          while (pendingIceRef.current.length > 0) {
            const c = pendingIceRef.current.shift()
            if (c) await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {})
          }
          const answer = await pc.createAnswer()
          await pc.setLocalDescription(answer)
          channel.send({
            type: 'broadcast',
            event: 'call_signal',
            payload: {
              callId,
              conversationId,
              type: callType,
              action: 'sdp_answer',
              sdp: answer,
              caller: { id: partnerId },
              receiver: { id: currentUserId },
              timestamp: Date.now(),
            },
          })
        } else if (payload.action === 'sdp_answer' && payload.sdp && !isIncoming) {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
          while (pendingIceRef.current.length > 0) {
            const c = pendingIceRef.current.shift()
            if (c) await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {})
          }
        } else if (payload.action === 'ice_candidate' && payload.candidate) {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {})
          } else {
            pendingIceRef.current.push(payload.candidate)
          }
        }
      } catch (err) {
        console.warn('Mobile WebRTC signal error:', err)
      }
    })

    return () => {
      // channel cleanup handled by ChatModal
      void sub
    }
  }, [channel, isOpen, callId, isIncoming, webrtcAvailable, conversationId, callType, currentUserId, partnerId])

  const switchCamera = () => {
    localStreamRef.current?.getVideoTracks?.().forEach((track: any) => {
      track._switchCamera?.()
    })
  }

  return { localStreamUrl, remoteStreamUrl, webrtcAvailable, RTCViewComponent, switchCamera }
}
