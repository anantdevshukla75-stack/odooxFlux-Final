/**
 * Centralized Axios API Client for Dharti Agri Rentals.
 *
 * Contract rules (AGENT.md & PLAN.md Section 5):
 * - Base URL comes from VITE_API_BASE_URL (default: http://localhost:8000/api/v1)
 * - Requests/responses use snake_case JSON
 * - Auth header: Authorization: Bearer <access_token>
 * - Normalized error handling for both { detail: { code, message } } and FastAPI validation arrays
 * - Isolated mock adapter is only used when VITE_USE_MOCK_API === 'true'
 */

import axios from 'axios'

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1'
).replace(/\/+$/, '')

export const USE_MOCK_API =
  String(import.meta.env.VITE_USE_MOCK_API || 'false').toLowerCase() === 'true'

const TOKEN_STORAGE_KEY = 'dar_access_token'
let unauthorizedHandler = null

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler
}

/**
 * Token storage helper.
 * OPEN DECISION OD-02: HttpOnly cookie vs client-returned JWT is pending backend agreement.
 * Using localStorage for hackathon MVP dev convenience with explicit XSS awareness.
 */
export function getStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token)
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY)
    }
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

export function isMockMode() {
  return USE_MOCK_API
}

/**
 * Standardized error class surfaced across all API services.
 */
export class ApiError extends Error {
  constructor({ status, code, message, fieldErrors = null, raw = null }) {
    super(message || 'An unexpected error occurred.')
    this.name = 'ApiError'
    this.status = status
    this.code = code || 'API_ERROR'
    this.fieldErrors = fieldErrors
    this.raw = raw
  }
}

/**
 * Normalizes FastAPI and custom application error payloads.
 */
export function normalizeErrorPayload(status, payload) {
  if (!payload) {
    return new ApiError({
      status,
      code: status >= 500 ? 'SERVER_ERROR' : 'REQUEST_FAILED',
      message:
        status >= 500
          ? 'The server encountered an error. Please try again.'
          : 'Request failed. Please check your input and try again.',
    })
  }

  const detail = payload.detail

  if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
    return new ApiError({
      status,
      code: detail.code || 'API_ERROR',
      message: detail.message || 'Request could not be completed.',
      raw: payload,
    })
  }

  if (Array.isArray(detail)) {
    const fieldErrors = {}
    const messages = detail.map((item) => {
      const loc = Array.isArray(item.loc)
        ? item.loc.filter((part) => part !== 'body' && part !== 'query').join('.')
        : ''
      if (loc) {
        fieldErrors[loc] = item.msg
      }
      return loc ? `${loc}: ${item.msg}` : item.msg
    })
    return new ApiError({
      status,
      code: 'VALIDATION_ERROR',
      message: messages[0] || 'Please check the highlighted fields.',
      fieldErrors,
      raw: payload,
    })
  }

  if (typeof detail === 'string') {
    return new ApiError({
      status,
      code: 'API_ERROR',
      message: detail,
      raw: payload,
    })
  }

  return new ApiError({
    status,
    code: payload.code || 'API_ERROR',
    message: payload.message || 'Request could not be completed.',
    raw: payload,
  })
}

/**
 * Shared Axios instance with centralized auth & error interceptors.
 */
export const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
})

axiosClient.interceptors.request.use((config) => {
  const nextConfig = config
  // NOTE: our auth flag travels as `skipAuth` because `auth` is a RESERVED
  // axios option (HTTP Basic credentials). Passing auth:true into axios made
  // it overwrite the Bearer header with "Basic Og==" (empty user:pass).
  const useAuth = nextConfig.skipAuth !== true
  delete nextConfig.skipAuth
  nextConfig.headers = nextConfig.headers || {}

  if (nextConfig.data instanceof FormData) {
    // Let the browser set multipart/form-data with the proper boundary
    delete nextConfig.headers['Content-Type']
  } else if (!nextConfig.headers['Content-Type']) {
    nextConfig.headers['Content-Type'] = 'application/json'
  }

  if (useAuth) {
    const token = getStoredToken()
    if (token) {
      nextConfig.headers.Authorization = `Bearer ${token}`
    }
  }

  return nextConfig
})

axiosClient.interceptors.response.use(
  (response) => {
    if (response.status === 204) return null
    const data = response.data
    // Backend list endpoints return a Page envelope {items, total, limit,
    // offset}; every UI page expects a plain array. Unwrap in this single
    // place and keep `total` on the array for pagination.
    if (
      data &&
      typeof data === 'object' &&
      Array.isArray(data.items) &&
      typeof data.total === 'number' &&
      typeof data.limit === 'number'
    ) {
      const items = data.items
      try {
        Object.defineProperty(items, 'total', {
          value: data.total,
          enumerable: false,
          configurable: true,
          writable: true,
        })
      } catch {
        // Non-fatal; pagination can fall back to the raw envelope.
      }
      return items
    }
    return data
  },
  (error) => {
    if (axios.isCancel(error) || error?.name === 'CanceledError' || error?.name === 'AbortError') {
      return Promise.reject(error)
    }

    if (!error?.response) {
      const isTimeout = error?.code === 'ECONNABORTED'
      return Promise.reject(
        new ApiError({
          status: 0,
          code: isTimeout ? 'TIMEOUT_ERROR' : 'NETWORK_ERROR',
          message: isTimeout
            ? 'The request timed out. Please try again.'
            : 'Unable to reach the server. Check your internet connection or API configuration.',
          raw: error,
        }),
      )
    }

    const { status, data } = error.response
    const payload =
      typeof data === 'string' && data.trim() ? { detail: data } : data || null
    const apiErr = normalizeErrorPayload(status, payload)

    if (status === 401 && error.config?.skipAuth !== true && unauthorizedHandler) {
      unauthorizedHandler()
    }

    return Promise.reject(apiErr)
  },
)

let mockAdapterPromise = null
function loadMockAdapter() {
  if (!mockAdapterPromise) {
    mockAdapterPromise = import('./mockAdapter.js')
  }
  return mockAdapterPromise
}

/**
 * Primary HTTP request wrapper.
 * Supports JSON bodies, query params, AbortSignal, and FormData uploads.
 */
export async function apiRequest(
  path,
  { method = 'GET', params, body, isFormData = false, auth = true, signal } = {},
) {
  const cleanPath = path.startsWith('/') ? path : `/${path}`

  if (USE_MOCK_API) {
    const { handleMockRequest } = await loadMockAdapter()
    const token = auth ? getStoredToken() : null
    try {
      return await handleMockRequest({
        method: method.toUpperCase(),
        path: cleanPath,
        params: params || {},
        body,
        isFormData,
        token,
      })
    } catch (err) {
      if (err instanceof ApiError && err.status === 401 && unauthorizedHandler) {
        unauthorizedHandler()
      }
      throw err
    }
  }

  // `auth` is OUR custom flag (skip bearer for login). It is forwarded to
  // axios as `skipAuth` - never as `auth`, which axios would convert into
  // HTTP Basic credentials and overwrite the Bearer header.
  return axiosClient.request({
    url: cleanPath,
    method,
    params,
    data: body,
    skipAuth: auth === false,
    signal,
    headers: isFormData ? { 'Content-Type': undefined } : undefined,
  })
}

export const api = {
  get: (path, options) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path, body, options) => apiRequest(path, { ...options, method: 'POST', body }),
  patch: (path, body, options) => apiRequest(path, { ...options, method: 'PATCH', body }),
  delete: (path, options) => apiRequest(path, { ...options, method: 'DELETE' }),
  upload: (path, formData, options) =>
    apiRequest(path, { ...options, method: 'POST', body: formData, isFormData: true }),
}
