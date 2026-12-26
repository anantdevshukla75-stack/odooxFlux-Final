let lockCount = 0
let savedOverflow = ''

/**
 * Reference-counted body scroll lock for stacked Modal / Drawer overlays.
 * Saves body.style.overflow on the first lock and restores it only when the
 * last active overlay releases its lock.
 */
export function lockBodyScroll() {
  if (typeof document === 'undefined') return () => {}

  if (lockCount === 0) {
    savedOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  lockCount += 1

  let released = false
  return () => {
    if (released) return
    released = true
    lockCount = Math.max(0, lockCount - 1)
    if (lockCount === 0) {
      document.body.style.overflow = savedOverflow
    }
  }
}
