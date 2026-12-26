import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { authApi } from '../services/authApi'
import {
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from '../services/apiClient'

const AuthContext = createContext(null)

/**
 * Centralized authentication & role state.
 * OPEN DECISION OD-02: Backend must confirm final JWT storage (HttpOnly cookie vs Bearer token)
 * and whether POST /auth/refresh will be implemented. Frontend intentionally omits refresh
 * calls until that contract is frozen.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isInitializing, setIsInitializing] = useState(true)
  const [sessionExpired, setSessionExpired] = useState(false)
  const [authError, setAuthError] = useState(null)
  const wasAuthenticatedRef = useRef(false)

  useEffect(() => {
    wasAuthenticatedRef.current = Boolean(user)
  }, [user])

  const clearSession = useCallback(({ expired = false } = {}) => {
    setStoredToken(null)
    setUser(null)
    setSessionExpired(expired)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession({ expired: wasAuthenticatedRef.current })
    })
    return () => setUnauthorizedHandler(null)
  }, [clearSession])

  const refreshUser = useCallback(async () => {
    const profile = await authApi.me()
    setUser(profile)
    setAuthError(null)
    return profile
  }, [])

  useEffect(() => {
    let active = true
    async function restoreSession() {
      const token = getStoredToken()
      if (!token) {
        if (active) setIsInitializing(false)
        return
      }
      try {
        const profile = await authApi.me()
        if (active) {
          setUser(profile)
          setAuthError(null)
        }
      } catch (err) {
        if (active) {
          const isAuthFailure = err?.status === 401 || err?.status === 403
          clearSession({ expired: isAuthFailure })
          if (!isAuthFailure) {
            setAuthError(err?.message || 'Unable to verify your session right now.')
          }
        }
      } finally {
        if (active) setIsInitializing(false)
      }
    }
    restoreSession()
    return () => {
      active = false
    }
  }, [clearSession])

  const login = useCallback(async ({ phone, password }) => {
    setSessionExpired(false)
    setAuthError(null)
    const res = await authApi.login({ phone, password })
    if (res?.access_token) {
      setStoredToken(res.access_token)
    }
    if (res?.user) {
      setUser(res.user)
    } else {
      const profile = await authApi.me()
      setUser(profile)
    }
    return res
  }, [])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } catch {
      // Clear local session regardless of network failure
    } finally {
      clearSession({ expired: false })
      setAuthError(null)
    }
  }, [clearSession])

  const clearSessionNotice = useCallback(() => {
    setSessionExpired(false)
    setAuthError(null)
  }, [])

  const hasRole = useCallback(
    (...roles) => Boolean(user && roles.includes(user.role)),
    [user],
  )

  const value = useMemo(
    () => ({
      user,
      role: user?.role || null,
      isAuthenticated: Boolean(user),
      isInitializing,
      sessionExpired,
      authError,
      login,
      logout,
      refreshUser,
      clearSessionNotice,
      hasRole,
    }),
    [
      user,
      isInitializing,
      sessionExpired,
      authError,
      login,
      logout,
      refreshUser,
      clearSessionNotice,
      hasRole,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return ctx
}
