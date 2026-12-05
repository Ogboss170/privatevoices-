'use client'

import React, { useEffect, useRef, useState } from 'react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { DMCallModal } from '@/components/messages/DMCallModal'
import { playDMSound, startRingtone, stopRingtone } from '@/lib/sound/soundEffects'
import type { DMCallParticipant, DMCallStatus, DMCallType } from '@private-voices/shared'

export function GlobalCallListener({ currentUserId }: { currentUserId?: string }) {
  const supabase = createSupabaseBrowserClient()
  const [isOpen, setIsOpen] = useState(false)
  const [callId, setCallId] = useState<string | null>(null)
  const [conversationId, setConversationId] = useState<string>('')
  const [callType, setCallType] = useState<DMCallType>('audio')
  const [callStatus, setCallStatus] = useState<DMCallStatus>('idle')
  const [partner, setPartner] = useState<DMCallParticipant | null>(null)
  const dmChannelRef = useRef<any>(null)
  const statusRef = useRef<DMCallStatus>('idle')

  useEffect(() => {
    statusRef.current = callStatus
  }, [callStatus])

  const cleanupDmChannel = () => {
    if (dmChannelRef.current) {
      supabase.removeChannel(dmChannelRef.current)
      dmChannelRef.current = null
    }
  }

  useEffect(() => {
    if (!currentUserId) return

    const userChannel = supabase
      .channel(`user_calls:${currentUserId}`)
      .on('broadcast', { event: 'call_signal' }, ({ payload }) => {
        if (!payload) return
        if (payload.action === 'call_init' && statusRef.current === 'idle') {
          const convId = String(payload.conversationId || '')
          if (!convId || !payload.caller) return

          setCallId(payload.callId || null)
          setConversationId(convId)
          setCallType(payload.type === 'video' ? 'video' : 'audio')
          setPartner(payload.caller)
          setCallStatus('incoming_ringing')
          setIsOpen(true)
          startRingtone('incoming')

          cleanupDmChannel()
          const dmCh = supabase
            .channel(`dm:${convId}`)
            .on('broadcast', { event: 'call_signal' }, ({ payload: dmPayload }) => {
              if (!dmPayload || dmPayload.receiver?.id === currentUserId && dmPayload.action === 'call_init') return
              if (dmPayload.action === 'call_end' || dmPayload.action === 'call_decline') {
                stopRingtone()
                playDMSound('call_ended')
                setCallStatus('ended')
                setTimeout(() => {
                  setIsOpen(false)
                  setCallStatus('idle')
                  cleanupDmChannel()
                }, 1000)
              }
            })
            .subscribe()
          dmChannelRef.current = dmCh
        } else if (payload.action === 'call_end' && payload.callId === callId) {
          stopRingtone()
          playDMSound('call_ended')
          setCallStatus('ended')
          setTimeout(() => {
            setIsOpen(false)
            setCallStatus('idle')
            cleanupDmChannel()
          }, 1000)
        }
      })
      .subscribe()

    return () => {
      supabase.removeChannel(userChannel)
      cleanupDmChannel()
    }
  }, [currentUserId])

  const handleAccept = () => {
    stopRingtone()
    playDMSound('call_connected')
    setCallStatus('connected')
    dmChannelRef.current?.send({
      type: 'broadcast',
      event: 'call_signal',
      payload: {
        callId,
        conversationId,
        type: callType,
        action: 'call_accept',
        caller: partner,
        receiver: { id: currentUserId, username: 'you', displayName: 'You' },
        timestamp: Date.now(),
      },
    })
  }

  const handleDecline = () => {
    stopRingtone()
    playDMSound('call_ended')
    setCallStatus('declined')
    dmChannelRef.current?.send({
      type: 'broadcast',
      event: 'call_signal',
      payload: {
        callId,
        conversationId,
        type: callType,
        action: 'call_decline',
        caller: partner,
        receiver: { id: currentUserId, username: 'you', displayName: 'You' },
        timestamp: Date.now(),
      },
    })
    setTimeout(() => {
      setIsOpen(false)
      setCallStatus('idle')
      cleanupDmChannel()
    }, 1000)
  }

  const handleEnd = () => {
    stopRingtone()
    playDMSound('call_ended')
    setCallStatus('ended')
    dmChannelRef.current?.send({
      type: 'broadcast',
      event: 'call_signal',
      payload: {
        callId,
        conversationId,
        type: callType,
        action: 'call_end',
        caller: partner,
        receiver: { id: currentUserId, username: 'you', displayName: 'You' },
        timestamp: Date.now(),
      },
    })
    setTimeout(() => {
      setIsOpen(false)
      setCallStatus('idle')
      cleanupDmChannel()
    }, 1000)
  }

  if (!isOpen || !partner) return null

  return (
    <DMCallModal
      isOpen={isOpen}
      callType={callType}
      callStatus={callStatus}
      partner={partner}
      isIncoming={true}
      callId={callId}
      conversationId={conversationId}
      channel={dmChannelRef.current}
      currentUserId={currentUserId}
      onAccept={handleAccept}
      onDecline={handleDecline}
      onEndCall={handleEnd}
    />
  )
}
