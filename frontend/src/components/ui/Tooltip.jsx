import { useId, useState } from 'react'
import { cn } from '../../utils/cn'

/**
 * Lightweight hover/focus tooltip with zero external dependencies.
 */
export function Tooltip({ content, side = 'top', children, className }) {
  const [visible, setVisible] = useState(false)
  const tooltipId = useId()

  if (!content) return children

  const posClass =
    side === 'bottom'
      ? 'top-full left-1/2 mt-1.5 -translate-x-1/2'
      : side === 'right'
        ? 'left-full top-1/2 ml-2 -translate-y-1/2'
        : side === 'left'
          ? 'right-full top-1/2 mr-2 -translate-y-1/2'
          : 'bottom-full left-1/2 mb-1.5 -translate-x-1/2'

  return (
    <span
      className={cn('relative inline-flex items-center', className)}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
      aria-describedby={visible ? tooltipId : undefined}
    >
      {children}
      {visible && (
        <span
          id={tooltipId}
          role="tooltip"
          className={cn(
            'anim-fade-in pointer-events-none absolute z-50 rounded-md bg-forest-950 px-2 py-1 text-[11px] font-medium whitespace-nowrap text-white shadow-md dark:border dark:border-[var(--dark-border)] dark:bg-[var(--dark-surface-elevated)] dark:text-[var(--dark-text-primary)]',
            posClass,
          )}
        >
          {content}
        </span>
      )}
    </span>
  )
}
