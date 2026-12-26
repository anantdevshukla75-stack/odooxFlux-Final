import { cn } from '../utils/cn'

/**
 * Subtle route entrance wrapper. Respects prefers-reduced-motion via motion.css.
 */
export function PageTransition({ children, className }) {
  return <div className={cn('anim-page-enter', className)}>{children}</div>
}
