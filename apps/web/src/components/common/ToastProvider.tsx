'use client'

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react'

export type ToastVariant = 'success' | 'error' | 'info'

export interface ToastItem {
  id: string
  message: string
  variant: ToastVariant
}

type ToastListener = (item: ToastItem) => void
const listeners = new Set<ToastListener>()

function inferVariant(message: string): ToastVariant {
  if (
    /fail|error|invalid|exceed|blocked\.|publish blocked|required|not supported|could not|must be|only owners|muted|unable|did not match|ended\b|already voted/i.test(
      message
    ) &&
    !/has been blocked/i.test(message)
  ) {
    return 'error'
  }
  if (
    /success|updated|saved|copied|submitted|thank you|has been blocked|transferred|deleted|created|pinned|unpinned|enabled|disabled/i.test(
      message
    )
  ) {
    return 'success'
  }
  return 'info'
}

function dispatchToast(message: string, variant?: ToastVariant) {
  const item: ToastItem = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    message,
    variant: variant ?? inferVariant(message),
  }
  listeners.forEach((fn) => fn(item))
}

export const toast = Object.assign(
  (message: string, variant?: ToastVariant) => dispatchToast(message, variant),
  {
    success: (message: string) => dispatchToast(message, 'success'),
    error: (message: string) => dispatchToast(message, 'error'),
    info: (message: string) => dispatchToast(message, 'info'),
  }
)

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant) => void
}

const ToastContext = createContext<ToastContextValue>({
  showToast: (message, variant) => dispatchToast(message, variant),
})

export function useToast() {
  return useContext(ToastContext)
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  useEffect(() => {
    const handler: ToastListener = (item) => {
      setToasts((prev) => [...prev.slice(-3), item])
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id))
      }, 4200)
    }
    listeners.add(handler)
    return () => {
      listeners.delete(handler)
    }
  }, [])

  return (
    <ToastContext.Provider value={{ showToast: dispatchToast }}>
      {children}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed top-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-2xl shadow-lg border backdrop-blur-md text-sm font-medium transition-all ${
                t.variant === 'error'
                  ? 'bg-red-50/95 dark:bg-red-950/90 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100'
                  : t.variant === 'success'
                  ? 'bg-emerald-50/95 dark:bg-emerald-950/90 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
                  : 'bg-white/95 dark:bg-gray-900/95 border-gray-200 dark:border-gray-800 text-gray-900 dark:text-gray-100'
              }`}
            >
              {t.variant === 'error' ? (
                <AlertCircle size={18} className="shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
              ) : t.variant === 'success' ? (
                <CheckCircle2 size={18} className="shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Info size={18} className="shrink-0 mt-0.5 text-brand-600 dark:text-brand-400" />
              )}
              <span className="flex-1 leading-snug">{t.message}</span>
              <button
                onClick={() => dismiss(t.id)}
                className="shrink-0 p-0.5 rounded-lg opacity-60 hover:opacity-100 transition-opacity"
                aria-label="Dismiss notification"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  )
}
