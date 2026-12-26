import { useCallback, useState } from 'react'
import { cn } from '../../utils/cn'
import { IconCheckCircle } from './Icons'

const VARIANTS = {
  primary:
    'btn-elevated bg-forest-800 text-white hover:bg-forest-700 active:bg-forest-900 border-transparent shadow-xs dark:text-[#071A11] dark:active:bg-[#38C76D]',
  secondary:
    'btn-outline-lift bg-sage-100 text-forest-900 hover:bg-sage-200 border-sage-200 dark:text-[var(--dark-text-primary)] dark:hover:bg-[var(--dark-surface-hover)]',
  outline:
    'btn-outline-lift bg-surface text-charcoal border-border-subtle hover:bg-surface-subtle hover:border-border-strong dark:hover:bg-[var(--dark-surface-hover)]',
  ghost:
    'bg-transparent text-charcoal-muted border-transparent hover:bg-surface-subtle hover:text-charcoal dark:hover:bg-[var(--dark-surface-hover)]',
  amber:
    'btn-elevated bg-amber-600 text-white hover:bg-amber-700 active:bg-amber-800 border-transparent shadow-xs dark:text-[#1F1502] dark:hover:bg-[#FCD34D] dark:active:bg-[#D97706]',
  success:
    'btn-elevated bg-forest-600 text-white hover:bg-forest-700 border-transparent shadow-xs dark:text-[#071A11]',
  danger:
    'btn-elevated bg-status-danger text-white hover:bg-[#912018] border-transparent shadow-xs dark:text-[#1F0707] dark:hover:bg-[#FCA5A5]',
  dangerOutline:
    'btn-outline-lift bg-surface text-status-danger border-status-danger-border hover:bg-status-danger-bg',
}

const SIZES = {
  xs: 'h-7 px-2.5 text-xs rounded-md gap-1.5',
  sm: 'h-8.5 px-3 text-xs font-medium rounded-lg gap-1.5',
  md: 'h-10 px-4 text-sm font-medium rounded-lg gap-2',
  medium: 'h-10 px-4 text-sm font-medium rounded-lg gap-2',
  lg: 'h-11.5 px-5 text-sm font-semibold rounded-xl gap-2',
  icon: 'h-9 w-9 rounded-lg justify-center',
}

const ICON_EFFECT_CLASSES = {
  arrow: 'btn-icon-arrow',
  back: 'btn-icon-back',
  plus: 'btn-icon-plus',
  search: 'btn-icon-search',
  download: 'btn-icon-download',
  refresh: 'btn-icon-refresh',
}

function useRipple(enabled) {
  const [ripples, setRipples] = useState([])

  const trigger = useCallback(
    (event) => {
      if (!enabled) return
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
      const el = event.currentTarget
      const rect = el.getBoundingClientRect()
      const size = Math.max(rect.width, rect.height)
      const x = event.clientX ? event.clientX - rect.left : rect.width / 2
      const y = event.clientY ? event.clientY - rect.top : rect.height / 2
      const id = `${Date.now()}-${Math.random()}`
      setRipples((prev) => [...prev.slice(-2), { id, x, y, size }])
    },
    [enabled],
  )

  const remove = useCallback((id) => {
    setRipples((prev) => prev.filter((r) => r.id !== id))
  }, [])

  return { ripples, trigger, remove }
}

/**
 * Reusable motion-aware Button for Dharti Agri Rentals.
 * Supports: primary, secondary, outline, ghost, amber, success, danger, dangerOutline.
 * Includes hover lift, tactile press, optional click ripple (primary by default),
 * directional icon micro-interactions, loading spinner, and real-state success checkmark.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  loadingText,
  success = false,
  successText,
  disabled = false,
  icon,
  iconPosition = 'left',
  iconEffect,
  fullWidth = false,
  ripple,
  type = 'button',
  className,
  onClick,
  children,
  ...props
}) {
  const isDisabled = disabled || loading
  const enableRipple = (ripple ?? variant === 'primary') && !isDisabled
  const { ripples, trigger, remove } = useRipple(enableRipple)

  const resolvedVariant = success ? 'success' : variant
  const iconClass = cn('btn-icon', ICON_EFFECT_CLASSES[iconEffect])

  const handleClick = (e) => {
    if (enableRipple) trigger(e)
    onClick?.(e)
  }

  const renderedIcon = success ? (
    <IconCheckCircle className="btn-success-pop h-4 w-4 shrink-0" aria-hidden="true" />
  ) : loading ? (
    <span
      className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
      aria-hidden="true"
    />
  ) : icon ? (
    <span className={iconClass} aria-hidden="true">
      {icon}
    </span>
  ) : null

  const labelContent = success && successText ? successText : loading && loadingText ? loadingText : children

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      onClick={handleClick}
      className={cn(
        'btn-motion inline-flex shrink-0 cursor-pointer items-center justify-center border font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-forest-600/40 focus-visible:ring-offset-1 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-55',
        VARIANTS[resolvedVariant] || VARIANTS.primary,
        SIZES[size] || SIZES.md,
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          onAnimationEnd={() => remove(r.id)}
          className="btn-ripple"
          style={{ left: r.x, top: r.y, width: r.size, height: r.size }}
        />
      ))}

      {iconPosition === 'left' && renderedIcon}
      <span className="relative z-10 inline-flex items-center gap-1.5">{labelContent}</span>
      {iconPosition === 'right' && renderedIcon}
    </button>
  )
}

const ICON_SIZES = {
  xs: 'h-7 w-7 rounded-md',
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-9 w-9 rounded-lg',
  lg: 'h-10 w-10 rounded-xl',
}

export function IconButton({
  label,
  variant = 'ghost',
  size = 'md',
  iconEffect,
  loading = false,
  disabled = false,
  type = 'button',
  className,
  children,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-label={label}
      aria-busy={loading || undefined}
      title={label}
      className={cn(
        'btn-motion inline-flex shrink-0 cursor-pointer items-center justify-center border focus-visible:ring-2 focus-visible:ring-forest-600/40 focus-visible:ring-offset-1 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
        VARIANTS[variant] || VARIANTS.ghost,
        ICON_SIZES[size] || ICON_SIZES.md,
        className,
      )}
      {...props}
    >
      {loading ? (
        <span
          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        />
      ) : (
        <span className={cn('btn-icon', ICON_EFFECT_CLASSES[iconEffect])} aria-hidden="true">
          {children}
        </span>
      )}
    </button>
  )
}

/**
 * Floating Action Button (FAB) ready for mobile/primary quick actions.
 */
export function FloatingActionButton({
  label,
  icon,
  onClick,
  className,
  ...props
}) {
  const { ripples, trigger, remove } = useRipple(true)

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        trigger(e)
        onClick?.(e)
      }}
      className={cn(
        'btn-motion btn-elevated fixed right-5 bottom-20 z-30 inline-flex h-13 w-13 cursor-pointer items-center justify-center rounded-full bg-forest-800 text-white shadow-lg hover:bg-forest-700 focus-visible:ring-2 focus-visible:ring-forest-600/50 focus-visible:ring-offset-2 focus-visible:outline-none dark:text-[#071A11] md:bottom-6',
        className,
      )}
      {...props}
    >
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          onAnimationEnd={() => remove(r.id)}
          className="btn-ripple"
          style={{ left: r.x, top: r.y, width: r.size, height: r.size }}
        />
      ))}
      <span className="btn-icon btn-icon-plus relative z-10" aria-hidden="true">
        {icon}
      </span>
    </button>
  )
}
