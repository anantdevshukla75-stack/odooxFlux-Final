import { useRef } from 'react'
import { cn } from '../utils/cn'

/**
 * Restrained 3D perspective tilt wrapper for professional SaaS cards.
 * - Updates transform directly via ref (no React re-renders on mouse move)
 * - Automatically disabled for touch pointers and prefers-reduced-motion
 */
export function TiltCard({
  maxTilt = 4.5,
  lift = 2,
  className,
  children,
}) {
  const ref = useRef(null)

  const handleMove = (e) => {
    if (e.pointerType === 'touch') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const el = ref.current
    if (!el) return

    const rect = el.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width // 0..1
    const y = (e.clientY - rect.top) / rect.height // 0..1

    const rotateY = (x - 0.5) * 2 * maxTilt
    const rotateX = (0.5 - y) * 2 * maxTilt

    el.style.transition = 'transform 110ms ease-out, box-shadow 200ms ease'
    el.style.transform = `perspective(900px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-${lift}px)`
    el.style.boxShadow = '0 10px 26px -10px rgba(17, 48, 36, 0.14), 0 3px 8px -2px rgba(17, 48, 36, 0.06)'
  }

  const handleLeave = () => {
    const el = ref.current
    if (!el) return
    el.style.transition = 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 280ms ease'
    el.style.transform = ''
    el.style.boxShadow = ''
  }

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={cn('rounded-xl will-change-transform', className)}
    >
      {children}
    </div>
  )
}
