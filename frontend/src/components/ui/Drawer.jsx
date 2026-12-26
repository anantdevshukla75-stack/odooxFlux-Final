import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { IconX } from './Icons'
import { cn } from '../../utils/cn'
import { lockBodyScroll } from '../../utils/scrollLock'

/**
 * Accessible slide-over drawer reusing lightweight animations from src/animations/motion.css.
 */
export function Drawer({
  open,
  onClose,
  title,
  description,
  side = 'right',
  size = 'md',
  footer,
  children,
}) {
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') onCloseRef.current?.()
    }
    const unlockScroll = lockBodyScroll()
    window.addEventListener('keydown', onKey)
    return () => {
      unlockScroll()
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!open) return null

  const widthClass =
    size === 'sm'
      ? 'max-w-sm'
      : size === 'lg'
        ? 'max-w-xl'
        : 'max-w-md'

  return createPortal(
    <div
      className={cn(
        'fixed inset-0 z-50 flex',
        side === 'right' ? 'justify-end' : 'justify-start',
      )}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="anim-fade-in fixed inset-0 bg-forest-950/45 backdrop-blur-[1px] dark:bg-black/65"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={cn(
          'relative z-10 flex h-full w-full flex-col border-border-subtle bg-surface shadow-[var(--shadow-modal)]',
          side === 'right'
            ? 'anim-drawer-right border-l'
            : 'anim-drawer-left border-r',
          widthClass,
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border-subtle px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-charcoal">{title}</h2>
            {description && (
              <p className="mt-0.5 text-xs leading-relaxed text-charcoal-subtle">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="cursor-pointer rounded-lg p-1.5 text-charcoal-subtle transition-colors hover:bg-surface-subtle hover:text-charcoal"
          >
            <IconX className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-border-subtle bg-canvas/60 px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
