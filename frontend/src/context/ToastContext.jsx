import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { IconCheckCircle, IconAlertCircle, IconInfo, IconX } from '../components/ui/Icons'
import { cn } from '../utils/cn'

const ToastContext = createContext(null)

let toastCounter = 0

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const showToast = useCallback(
    ({ title, message, type = 'success', duration = 4200 }) => {
      toastCounter += 1
      const id = `toast-${toastCounter}`
      setToasts((prev) => [...prev.slice(-3), { id, title, message, type }])
      if (duration > 0) {
        window.setTimeout(() => dismiss(id), duration)
      }
      return id
    },
    [dismiss],
  )

  const toast = useMemo(
    () => ({
      show: showToast,
      success: (message, title = 'Saved') =>
        showToast({ type: 'success', title, message }),
      error: (message, title = 'Action failed') =>
        showToast({ type: 'error', title, message, duration: 5500 }),
      info: (message, title = 'Note') =>
        showToast({ type: 'info', title, message }),
      dismiss,
    }),
    [showToast, dismiss],
  )

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 sm:right-6 sm:bottom-6"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            role="status"
            className={cn(
              'anim-toast pointer-events-auto flex items-start gap-3 rounded-xl border bg-surface p-3.5 shadow-[var(--shadow-dropdown)]',
              item.type === 'success' && 'border-forest-100',
              item.type === 'error' && 'border-status-danger-border',
              item.type === 'info' && 'border-status-info-border',
            )}
          >
            <span
              className={cn(
                'mt-0.5 shrink-0',
                item.type === 'success' && 'text-forest-600',
                item.type === 'error' && 'text-status-danger',
                item.type === 'info' && 'text-status-info',
              )}
            >
              {item.type === 'success' && <IconCheckCircle className="h-4.5 w-4.5" />}
              {item.type === 'error' && <IconAlertCircle className="h-4.5 w-4.5" />}
              {item.type === 'info' && <IconInfo className="h-4.5 w-4.5" />}
            </span>
            <div className="min-w-0 flex-1">
              {item.title && (
                <p className="text-sm font-semibold text-charcoal">{item.title}</p>
              )}
              {item.message && (
                <p className="mt-0.5 text-xs leading-relaxed text-charcoal-muted">
                  {item.message}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Dismiss notification"
              className="rounded-md p-1 text-charcoal-subtle transition-colors hover:bg-surface-subtle hover:text-charcoal"
            >
              <IconX className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider')
  }
  return ctx
}
