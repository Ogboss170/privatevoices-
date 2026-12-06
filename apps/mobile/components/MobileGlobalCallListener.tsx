import React, { useEffect, useRef, useState } from 'react'
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native'
import { Phone, PhoneOff, Video } from 'lucide-react-native'
import { supabase } from '../lib/supabase'
import { ChatModal } from './ChatModal'
import type { DMCallType } from '@private-voices/shared'

export function MobileGlobalCallListener() {
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [ringing, setRinging] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [callId, setCallId] = useState<string | null>(null)
  const [conversationId, setConversationId] = useState('')
  const [callType, setCallType] = useState<DMCallType>('audio')
  const [caller, setCaller] = useState<any>(null)
  const dmChannelRef = useRef<any>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setCurrentUserId(session?.user?.id || null)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setCurrentUserId(session?.user?.id || null)
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!currentUserId) return

    const ch = supabase
      .channel(`user_calls:${currentUserId}`)
      .on('broadcast', { event: 'call_signal' }, ({ payload }) => {
        if (!payload) return
        if (payload.action === 'call_init' && !ringing && !chatOpen) {
          setCallId(payload.callId || null)
          setConversationId(String(payload.conversationId || ''))
          setCallType(payload.type === 'video' ? 'video' : 'audio')
          setCaller(payload.caller || { id: '', username: 'user', displayName: 'Caller' })
          setRinging(true)

          if (dmChannelRef.current) supabase.removeChannel(dmChannelRef.current)
          dmChannelRef.current = supabase.channel(`dm:${payload.conversationId}`).subscribe()
        } else if (payload.action === 'call_end' && payload.callId === callId) {
          setRinging(false)
        }
      })
      .subscribe()

    return () => {
      supabase.removeChannel(ch)
      if (dmChannelRef.current) {
        supabase.removeChannel(dmChannelRef.current)
        dmChannelRef.current = null
      }
    }
  }, [currentUserId, ringing, chatOpen, callId])

  const handleAccept = () => {
    dmChannelRef.current?.send({
      type: 'broadcast',
      event: 'call_signal',
      payload: {
        callId,
        conversationId,
        type: callType,
        action: 'call_accept',
        caller,
        receiver: { id: currentUserId, username: 'you', displayName: 'You' },
        timestamp: Date.now(),
      },
    })
    setRinging(false)
    setChatOpen(true)
  }

  const handleDecline = () => {
    dmChannelRef.current?.send({
      type: 'broadcast',
      event: 'call_signal',
      payload: {
        callId,
        conversationId,
        type: callType,
        action: 'call_decline',
        caller,
        receiver: { id: currentUserId, username: 'you', displayName: 'You' },
        timestamp: Date.now(),
      },
    })
    setRinging(false)
  }

  return (
    <>
      <Modal visible={ringing} transparent animationType="fade" onRequestClose={handleDecline}>
        <View style={styles.overlay}>
          <View style={styles.card}>
            <View style={styles.badge}>
              {callType === 'video' ? <Video size={18} color="#c4b5fd" /> : <Phone size={18} color="#c4b5fd" />}
              <Text style={styles.badgeText}>
                Incoming {callType === 'video' ? 'Video' : 'Voice'} Call
              </Text>
            </View>
            <Text style={styles.name}>{caller?.displayName || 'Private Voices User'}</Text>
            <Text style={styles.handle}>@{caller?.username || 'member'}</Text>

            <View style={styles.actions}>
              <TouchableOpacity style={[styles.btn, styles.declineBtn]} onPress={handleDecline}>
                <PhoneOff size={22} color="#fff" />
                <Text style={styles.btnText}>Decline</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, styles.acceptBtn]} onPress={handleAccept}>
                {callType === 'video' ? <Video size={22} color="#fff" /> : <Phone size={22} color="#fff" />}
                <Text style={styles.btnText}>Accept</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {!!currentUserId && !!conversationId && (
        <ChatModal
          visible={chatOpen}
          conversationId={conversationId}
          partner={caller}
          currentUserId={currentUserId}
          initialCall={{
            callId: callId || `call-${Date.now()}`,
            type: callType,
            status: 'connected',
            isIncoming: true,
          }}
          onClose={() => setChatOpen(false)}
        />
      )}
    </>
  )
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(5, 3, 15, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#120d26',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(139, 92, 246, 0.18)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    marginBottom: 6,
  },
  badgeText: { color: '#ddd6fe', fontSize: 12, fontWeight: '700' },
  name: { color: '#fff', fontSize: 22, fontWeight: '800' },
  handle: { color: 'rgba(255,255,255,0.55)', fontSize: 14, marginBottom: 18 },
  actions: { flexDirection: 'row', gap: 16, width: '100%' },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 18,
  },
  declineBtn: { backgroundColor: '#e11d48' },
  acceptBtn: { backgroundColor: '#059669' },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
})
