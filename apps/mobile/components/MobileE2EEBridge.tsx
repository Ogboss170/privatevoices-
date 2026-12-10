import React, { useRef, useCallback, useEffect } from 'react'
import { View } from 'react-native'
import WebView, { type WebViewMessageEvent } from 'react-native-webview'
import * as SecureStore from 'expo-secure-store'

export interface MobileEncryptedPayload {
  ciphertext: string
  iv: string
  senderEphemeralPublicKey: string
}

interface PendingRequest {
  resolve: (value: any) => void
  reject: (err: Error) => void
}

const BRIDGE_HTML = `<!doctype html><html><head><meta charset="utf-8"/></head><body><script>
(function() {
  function bufToB64(buf) {
    var bytes = new Uint8Array(buf);
    var bin = '';
    for (var i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64ToBuf(b64) {
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  async function handle(msg) {
    var id = msg.id, action = msg.action, payload = msg.payload || {};
    if (action === 'generateKeyPair') {
      var kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey', 'deriveBits']);
      var spki = await crypto.subtle.exportKey('spki', kp.publicKey);
      var privJwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
      return { publicKeySpki: bufToB64(spki), privateKeyJwk: JSON.stringify(privJwk) };
    }
    if (action === 'encrypt') {
      var recPub = await crypto.subtle.importKey('spki', b64ToBuf(payload.recipientSpki), { name: 'ECDH', namedCurve: 'P-256' }, true, []);
      var eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
      var aesKey = await crypto.subtle.deriveKey({ name: 'ECDH', public: recPub }, eph.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
      var iv = crypto.getRandomValues(new Uint8Array(12));
      var enc = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, aesKey, new TextEncoder().encode(payload.plaintext));
      var ephSpki = await crypto.subtle.exportKey('spki', eph.publicKey);
      return { ciphertext: bufToB64(enc), iv: bufToB64(iv.buffer), senderEphemeralPublicKey: bufToB64(ephSpki) };
    }
    if (action === 'decrypt') {
      var privKey = await crypto.subtle.importKey('jwk', JSON.parse(payload.privateKeyJwk), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
      var ephPub = await crypto.subtle.importKey('spki', b64ToBuf(payload.senderEphemeralPublicKey), { name: 'ECDH', namedCurve: 'P-256' }, true, []);
      var sharedKey = await crypto.subtle.deriveKey({ name: 'ECDH', public: ephPub }, privKey, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      var dec = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(b64ToBuf(payload.iv)) }, sharedKey, b64ToBuf(payload.ciphertext));
      return { plaintext: new TextDecoder().decode(dec) };
    }
    throw new Error('Unknown action');
  }

  window.handleE2EERequest = function(raw) {
    var msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }
    handle(msg).then(function(res) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ id: msg.id, ok: true, result: res }));
    }).catch(function(err) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ id: msg.id, ok: false, error: String(err && err.message || err) }));
    });
  };
  window.ReactNativeWebView.postMessage(JSON.stringify({ ready: true }));
})();
</script></body></html>`

export interface MobileE2EEApi {
  isReady: boolean
  ensureIdentityKeys: (userId: string) => Promise<{ publicKeySpki: string; privateKeyJwk: string } | null>
  encryptText: (plaintext: string, recipientSpki: string) => Promise<MobileEncryptedPayload>
  decryptText: (payload: MobileEncryptedPayload, userId: string) => Promise<string>
}

const WebViewAny = WebView as React.ComponentType<any>

export function useMobileE2EEBridge(): {
  bridgeElement: React.ReactElement
  api: MobileE2EEApi
} {
  const webViewRef = useRef<any>(null)
  const readyRef = useRef(false)
  const pendingRef = useRef<Map<string, PendingRequest>>(new Map())
  const reqCounter = useRef(0)
  const readyResolvers = useRef<Array<() => void>>([])

  const waitUntilReady = useCallback(() => {
    if (readyRef.current) return Promise.resolve()
    return new Promise<void>((resolve) => {
      readyResolvers.current.push(resolve)
      setTimeout(resolve, 2500)
    })
  }, [])

  const callBridge = useCallback(
    async <T,>(action: string, payload: Record<string, any>): Promise<T> => {
      await waitUntilReady()
      const id = `e2ee_${++reqCounter.current}_${Date.now()}`
      return new Promise<T>((resolve, reject) => {
        const timeout = setTimeout(() => {
          pendingRef.current.delete(id)
          reject(new Error('E2EE bridge timeout'))
        }, 6000)

        pendingRef.current.set(id, {
          resolve: (val) => {
            clearTimeout(timeout)
            resolve(val)
          },
          reject: (err) => {
            clearTimeout(timeout)
            reject(err)
          },
        })

        const serialized = JSON.stringify({ id, action, payload })
        webViewRef.current?.injectJavaScript(
          `window.handleE2EERequest(${JSON.stringify(serialized)}); true;`
        )
      })
    },
    [waitUntilReady]
  )

  const onMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data)
      if (msg.ready) {
        readyRef.current = true
        readyResolvers.current.forEach((r) => r())
        readyResolvers.current = []
        return
      }
      const pending = pendingRef.current.get(msg.id)
      if (!pending) return
      pendingRef.current.delete(msg.id)
      if (msg.ok) pending.resolve(msg.result)
      else pending.reject(new Error(msg.error || 'E2EE bridge error'))
    } catch {
      // ignore malformed messages
    }
  }, [])

  useEffect(() => {
    return () => {
      pendingRef.current.forEach((p) => p.reject(new Error('Unmounted')))
      pendingRef.current.clear()
    }
  }, [])

  const ensureIdentityKeys = useCallback(
    async (userId: string) => {
      try {
        const privKeyName = `pv_e2ee_priv_jwk_${userId}`
        const pubKeyName = `pv_e2ee_pub_spki_${userId}`
        const existingPriv = await SecureStore.getItemAsync(privKeyName)
        const existingPub = await SecureStore.getItemAsync(pubKeyName)
        if (existingPriv && existingPub) {
          return { publicKeySpki: existingPub, privateKeyJwk: existingPriv }
        }
        const generated = await callBridge<{ publicKeySpki: string; privateKeyJwk: string }>(
          'generateKeyPair',
          {}
        )
        await SecureStore.setItemAsync(privKeyName, generated.privateKeyJwk)
        await SecureStore.setItemAsync(pubKeyName, generated.publicKeySpki)
        return generated
      } catch {
        return null
      }
    },
    [callBridge]
  )

  const encryptText = useCallback(
    async (plaintext: string, recipientSpki: string) => {
      return callBridge<MobileEncryptedPayload>('encrypt', { plaintext, recipientSpki })
    },
    [callBridge]
  )

  const decryptText = useCallback(
    async (payload: MobileEncryptedPayload, userId: string) => {
      const privKey = await SecureStore.getItemAsync(`pv_e2ee_priv_jwk_${userId}`)
      if (!privKey) throw new Error('Missing local E2EE private key')
      const res = await callBridge<{ plaintext: string }>('decrypt', {
        ...payload,
        privateKeyJwk: privKey,
      })
      return res.plaintext
    },
    [callBridge]
  )

  const bridgeElement = (
    <View style={{ width: 1, height: 1, opacity: 0, position: 'absolute', left: -9999 }} pointerEvents="none">
      <WebViewAny
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: BRIDGE_HTML }}
        onMessage={onMessage}
        javaScriptEnabled
      />
    </View>
  )

  return {
    bridgeElement,
    api: {
      isReady: readyRef.current,
      ensureIdentityKeys,
      encryptText,
      decryptText,
    },
  }
}
