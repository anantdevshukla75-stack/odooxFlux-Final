import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

const STORAGE_KEY = 'dar_theme'
const TRANSITION_CLASS = 'theme-transitioning'
const VT_CLASS = 'theme-vt'
const FALLBACK_MS = 340
const VT_DURATION_MS = 480

const ThemeContext = createContext(null)

function getInitialTheme() {
  if (typeof window === 'undefined') return 'light'
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

function getOriginPoint(event) {
  if (event && typeof event.clientX === 'number' && (event.clientX !== 0 || event.clientY !== 0)) {
    return { x: event.clientX, y: event.clientY }
  }
  const el = event?.currentTarget
  if (el?.getBoundingClientRect) {
    const rect = el.getBoundingClientRect()
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  }
  return { x: window.innerWidth / 2, y: window.innerHeight / 2 }
}

function writeDomTheme(nextTheme) {
  const root = document.documentElement
  if (nextTheme === 'dark') {
    root.setAttribute('data-theme', 'dark')
  } else {
    root.removeAttribute('data-theme')
  }
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(getInitialTheme)
  const fallbackTimerRef = useRef(null)
  const vtRef = useRef(null)

  const applyThemeWithFallback = useCallback((nextTheme, animate = false) => {
    const root = document.documentElement
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (animate && !reducedMotion) {
      root.classList.add(TRANSITION_CLASS)
      // Force style flush so every element transitions from its current computed value
      void root.offsetWidth
      writeDomTheme(nextTheme)
      if (fallbackTimerRef.current) window.clearTimeout(fallbackTimerRef.current)
      fallbackTimerRef.current = window.setTimeout(() => {
        root.classList.remove(TRANSITION_CLASS)
        fallbackTimerRef.current = null
      }, FALLBACK_MS)
      return
    }

    writeDomTheme(nextTheme)
  }, [])

  // Keep DOM synchronized on mount and across browser tabs
  useEffect(() => {
    writeDomTheme(theme)
    const onStorage = (event) => {
      if (event.key !== STORAGE_KEY) return
      const next = event.newValue === 'dark' ? 'dark' : 'light'
      setThemeState(next)
      applyThemeWithFallback(next, true)
    }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('storage', onStorage)
      if (fallbackTimerRef.current) window.clearTimeout(fallbackTimerRef.current)
    }
  }, [applyThemeWithFallback, theme])

  const persistTheme = useCallback((normalized) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, normalized)
    } catch {
      // Storage may be unavailable in restricted browsing modes
    }
  }, [])

  const setTheme = useCallback(
    (nextTheme, event) => {
      const normalized = nextTheme === 'dark' ? 'dark' : 'light'
      if (normalized === theme) return

      const root = document.documentElement
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      const canUseViewTransition =
        typeof document.startViewTransition === 'function' && !reducedMotion

      persistTheme(normalized)

      if (!canUseViewTransition) {
        setThemeState(normalized)
        applyThemeWithFallback(normalized, !reducedMotion)
        return
      }

      // Skip any in-flight transition cleanly when user toggles rapidly
      if (vtRef.current?.skipTransition) {
        vtRef.current.skipTransition()
      }

      const { x, y } = getOriginPoint(event)
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      )

      root.classList.remove(TRANSITION_CLASS)
      root.classList.add(VT_CLASS)

      const transition = document.startViewTransition(() => {
        flushSync(() => {
          setThemeState(normalized)
          writeDomTheme(normalized)
        })
      })
      vtRef.current = transition

      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: VT_DURATION_MS,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-new(root)',
            },
          )
        })
        .catch(() => {
          // Safely ignore aborted transitions
        })

      transition.finished
        .catch(() => {})
        .finally(() => {
          if (vtRef.current === transition) {
            vtRef.current = null
            root.classList.remove(VT_CLASS)
          }
        })
    },
    [applyThemeWithFallback, persistTheme, theme],
  )

  const toggleTheme = useCallback(
    (event) => {
      setTheme(theme === 'dark' ? 'light' : 'dark', event)
    },
    [setTheme, theme],
  )

  const value = useMemo(
    () => ({
      theme,
      isDark: theme === 'dark',
      setTheme,
      toggleTheme,
    }),
    [theme, setTheme, toggleTheme],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }
  return ctx
}
