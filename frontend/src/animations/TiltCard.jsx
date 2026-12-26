import { useEffect, useRef } from 'react'
import { cn } from '../utils/cn'

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/**
 * Restrained 3D perspective tilt wrapper for professional SaaS cards.
 * - Caches bounds on pointerenter (zero getBoundingClientRect calls on pointermove)
 * - Smoothly lerps transform inside requestAnimationFrame and sleeps when settled
 * - Automatically disabled for touch pointers and prefers-reduced-motion
 */
export function TiltCard({
  maxTilt = 4.5,
  lift = 2,
  className,
  children,
}) {
  const ref = useRef(null)
  const stateRef = useRef({
    rect: null,
    raf: 0,
    tx: 0,
    ty: 0,
    tlift: 0,
    cx: 0,
    cy: 0,
    clift: 0,
    hovering: false,
  })

  useEffect(() => {
    const state = stateRef.current
    return () => {
      if (state.raf) cancelAnimationFrame(state.raf)
    }
  }, [])

  const scheduleFrame = () => {
    const state = stateRef.current
    if (state.raf) return

    const step = () => {
      state.raf = 0
      const el = ref.current
      if (!el) return

      const factor = state.hovering ? 0.2 : 0.14
      state.cx += (state.tx - state.cx) * factor
      state.cy += (state.ty - state.cy) * factor
      state.clift += (state.tlift - state.clift) * factor

      const settled =
        Math.abs(state.tx - state.cx) < 0.02 &&
        Math.abs(state.ty - state.cy) < 0.02 &&
        Math.abs(state.tlift - state.clift) < 0.02

      if (settled && !state.hovering) {
        state.cx = 0
        state.cy = 0
        state.clift = 0
        el.style.transform = ''
        el.style.willChange = ''
        return
      }

      el.style.transform = `perspective(900px) rotateX(${state.cx.toFixed(2)}deg) rotateY(${state.cy.toFixed(2)}deg) translateY(-${state.clift.toFixed(2)}px)`
      if (!settled) {
        state.raf = requestAnimationFrame(step)
      }
    }

    state.raf = requestAnimationFrame(step)
  }

  const handleEnter = (e) => {
    if (e.pointerType === 'touch' || prefersReducedMotion()) return
    const el = ref.current
    if (!el) return
    const state = stateRef.current
    state.hovering = true
    state.rect = el.getBoundingClientRect()
    el.style.willChange = 'transform'
  }

  const handleMove = (e) => {
    if (e.pointerType === 'touch' || prefersReducedMotion()) return
    const el = ref.current
    if (!el) return
    const state = stateRef.current
    const rect = state.rect || el.getBoundingClientRect()
    state.rect = rect
    if (!rect.width || !rect.height) return

    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height))

    state.hovering = true
    state.ty = (x - 0.5) * 2 * maxTilt
    state.tx = (0.5 - y) * 2 * maxTilt
    state.tlift = lift
    el.style.willChange = 'transform'
    scheduleFrame()
  }

  const handleLeave = () => {
    const state = stateRef.current
    state.hovering = false
    state.rect = null
    state.tx = 0
    state.ty = 0
    state.tlift = 0
    scheduleFrame()
  }

  return (
    <div
      ref={ref}
      onPointerEnter={handleEnter}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={cn('tilt-card rounded-xl', className)}
    >
      {children}
    </div>
  )
}
