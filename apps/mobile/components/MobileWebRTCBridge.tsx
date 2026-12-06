import React, { useEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import { WebView } from 'react-native-webview'
import type { DMCallType } from '@private-voices/shared'

const WebViewComponent = WebView as unknown as React.ComponentType<any>

interface MobileWebRTCBridgeProps {
  callType: DMCallType
  isIncoming: boolean
  callId: string | null
  conversationId: string
  channel: any
  currentUserId: string
  partnerId: string
  muted: boolean
  cameraOff: boolean
}

export function MobileWebRTCBridge({
  callType,
  isIncoming,
  callId,
  conversationId,
  channel,
  currentUserId,
  partnerId,
  muted,
  cameraOff,
}: MobileWebRTCBridgeProps) {
  const webViewRef = useRef<any>(null)
  const bridgeReadyRef = useRef(false)
  const queuedSignalsRef = useRef<any[]>([])
  const baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://www.privatevoices.com'
  const bridgeUrl = `${baseUrl}/call-bridge?type=${callType}&incoming=${isIncoming ? '1' : '0'}`

  const sendToBridge = (payload: any) => {
    const serialized = JSON.stringify(JSON.stringify(payload))
    webViewRef.current?.injectJavaScript(`window.__handleRNBridgeMessage && window.__handleRNBridgeMessage(${serialized}); true;`)
  }

  useEffect(() => {
    sendToBridge({ action: 'set_muted', muted })
  }, [muted])

  useEffect(() => {
    sendToBridge({ action: 'set_camera_off', cameraOff })
  }, [cameraOff])

  useEffect(() => {
    if (!channel || !callId) return
    const sub = channel.on('broadcast', { event: 'call_signal' }, ({ payload }: { payload: any }) => {
      if (!payload || payload.callId !== callId) return
      if (
        (payload.action === 'sdp_offer' && isIncoming) ||
        (payload.action === 'sdp_answer' && !isIncoming) ||
        payload.action === 'ice_candidate'
      ) {
        if (bridgeReadyRef.current || !isIncoming) {
          sendToBridge(payload)
        } else {
          queuedSignalsRef.current.push(payload)
        }
      }
    })
    return () => {
      void sub
    }
  }, [channel, callId, isIncoming])

  return (
    <View style={callType === 'video' ? StyleSheet.absoluteFill : styles.hiddenAudio}>
      <WebViewComponent
        ref={webViewRef}
        source={{ uri: bridgeUrl }}
        style={{ flex: 1, backgroundColor: 'transparent' }}
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback={true}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        onMessage={(event: { nativeEvent: { data: string } }) => {
          try {
            const msg = JSON.parse(event.nativeEvent.data)
            if (!msg?.action) return
            if (msg.action === 'bridge_ready') {
              bridgeReadyRef.current = true
              while (queuedSignalsRef.current.length > 0) {
                const queued = queuedSignalsRef.current.shift()
                if (queued) sendToBridge(queued)
              }
              return
            }
            if (!channel || !callId) return
            channel.send({
              type: 'broadcast',
              event: 'call_signal',
              payload: {
                callId,
                conversationId,
                type: callType,
                action: msg.action,
                sdp: msg.sdp,
                candidate: msg.candidate,
                caller: isIncoming ? { id: partnerId } : { id: currentUserId },
                receiver: isIncoming ? { id: currentUserId } : { id: partnerId },
                timestamp: Date.now(),
              },
            })
          } catch {
            // ignore
          }
        }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  hiddenAudio: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
})
