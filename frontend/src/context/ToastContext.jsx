import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { IconAlertCircle, IconCheckCircle, IconInfo, IconX } from '../components/ui/Icons'
import { cn } from '../utils/cn'

const ToastContext = createContext(null)

// Maps each toast type to its border color, icon color, and icon component.
const TOAST_STYLES = {
  success: {
    border: 'border-forest-100',
    iconColor: 'text-forest-600',
    Icon: IconCheckCircle,
  },
  error: {
    border: 'border-status-danger-border',
    iconColor: 'text-status-danger',
    Icon: IconAlertCircle,
  },
  info: {
    border: 'border-status-info-border',
    iconColor: 'text-status-info',
    Icon: IconInfo,
  },
}

let nextToastId = 0

function ToastItem({ item, onDismiss }) {
  const { border, iconColor, Icon } = TOAST_STYLES[item.type] || TOAST_STYLES.info

  return (
    <div
      role="status"
      className={cn(
        'anim-toast pointer-events-auto flex items-start gap-3 rounded-xl border bg-surface p-3.5 shadow-[var(--shadow-dropdown)]',
        border,
      )}
    >
      <Icon className={cn('mt-0.5 h-4.5 w-4.5 shrink-0', iconColor)} />

      <div className="min-w-0 flex-1">
        {item.title && <p className="text-sm font-semibold text-charcoal">{item.title}</p>}
        {item.message && (
          <p className="mt-0.5 text-xs leading-relaxed text-charcoal-muted">{item.message}</p>
        )}
      </div>

      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="Dismiss notification"
        className="rounded-md p-1 text-charcoal-subtle transition-colors hover:bg-surface-subtle hover:text-charcoal"
      >
        <IconX className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const show = useCallback(
    ({ title, message, type = 'success', duration = 4200 }) => {
      const id = `toast-${++nextToastId}`
      // Keep at most 4 visible toasts at a time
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
      show,
      dismiss,
      success: (message, title = 'Saved') => show({ type: 'success', title, message }),
      error: (message, title = 'Action failed') =>
        show({ type: 'error', title, message, duration: 5500 }),
      info: (message, title = 'Note') => show({ type: 'info', title, message }),
    }),
    [show, dismiss],
  )

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 sm:right-6 sm:bottom-6"
      >
        {toasts.map((item) => (
          <ToastItem key={item.id} item={item} onDismiss={dismiss} />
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
