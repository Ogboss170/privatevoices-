import { useSyncExternalStore } from 'react'

/**
 * Tiny external store that lets the Fytro screen tell the floating tab bar
 * whether a conversation is in progress, so the dock can auto-hide (X / Grok
 * style) once the user starts chatting and return on the landing state.
 */
let chatActive = false
const listeners = new Set<() => void>()

export function setFytroChatActive(next: boolean) {
  if (chatActive === next) return
  chatActive = next
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useFytroChatActive(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => chatActive,
    () => false
  )
}

// ─── Scroll-triggered Top/Bottom Chrome Visibility (Home & Explore) ───────────
let scrollChromeHidden = false
const scrollListeners = new Set<() => void>()

export function setScrollChromeHidden(next: boolean) {
  if (scrollChromeHidden === next) return
  scrollChromeHidden = next
  scrollListeners.forEach((l) => l())
}

function subscribeScroll(listener: () => void) {
  scrollListeners.add(listener)
  return () => {
    scrollListeners.delete(listener)
  }
}

export function useScrollChromeHidden(): boolean {
  return useSyncExternalStore(
    subscribeScroll,
    () => scrollChromeHidden,
    () => false
  )
}

export function handleScrollChromeDirection(y: number, lastYRef: { current: number }) {
  const prevY = lastYRef.current
  lastYRef.current = y
  if (y <= 24) {
    setScrollChromeHidden(false)
  } else if (y - prevY > 14) {
    setScrollChromeHidden(true)
  } else if (prevY - y > 10) {
    setScrollChromeHidden(false)
  }
}
