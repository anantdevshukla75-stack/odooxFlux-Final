import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Reusable async data fetching hook with loading, error, data, and refresh.
 */
export function useAsync(asyncFn, deps = [], { immediate = true } = {}) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(immediate)
  const requestIdRef = useRef(0)

  const execute = useCallback(async (...args) => {
    const reqId = requestIdRef.current + 1
    requestIdRef.current = reqId
    setLoading(true)
    setError(null)
    try {
      const result = await asyncFn(...args)
      if (requestIdRef.current === reqId) {
        setData(result)
      }
      return result
    } catch (err) {
      if (requestIdRef.current === reqId) {
        setError(err)
      }
      throw err
    } finally {
      if (requestIdRef.current === reqId) {
        setLoading(false)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => {
    if (immediate) {
      execute().catch(() => {})
    }
  }, [execute, immediate])

  return { data, setData, error, loading, refetch: execute }
}
