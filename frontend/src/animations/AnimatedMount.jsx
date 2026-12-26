import { cn } from '../utils/cn'

/**
 * Lightweight entrance container for dashboard sections and cards.
 */
export function AnimatedMount({ children, delay = 0, className }) {
  const delayClass =
    delay === 1
      ? 'anim-stagger-1'
      : delay === 2
        ? 'anim-stagger-2'
        : delay === 3
          ? 'anim-stagger-3'
          : delay === 4
            ? 'anim-stagger-4'
            : ''

  return (
    <div className={cn('anim-page-enter', delayClass, className)}>
      {children}
    </div>
  )
}
