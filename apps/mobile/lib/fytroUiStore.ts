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
