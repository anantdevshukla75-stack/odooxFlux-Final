/**
 * Centralized API Client for Dharti Agri Rentals.
 *
 * Contract rules (AGENT.md & PLAN.md Section 5):
 * - Base URL comes from VITE_API_BASE_URL (default: http://localhost:8000/api/v1)
 * - Requests/responses use snake_case JSON
 * - Auth header: Authorization: Bearer <access_token>
 * - Normalized error handling for both { detail: { code, message } } and FastAPI validation arrays
 * - Isolated mock adapter is only used when VITE_USE_MOCK_API === 'true'
 */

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

export function getApiBaseUrl() {
  return API_BASE_URL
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

function buildQueryString(params) {
  if (!params) return ''
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.append(key, String(value))
    }
  })
  const qs = search.toString()
  return qs ? `?${qs}` : ''
}

let mockAdapterPromise = null
function loadMockAdapter() {
  if (!mockAdapterPromise) {
    mockAdapterPromise = import('./mockAdapter.js')
  }
  return mockAdapterPromise
}

/**
 * Primary HTTP request wrapper.
 * Supports JSON bodies and FormData (for photo uploads).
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

  const headers = {}
  if (!isFormData) {
    headers['Content-Type'] = 'application/json'
  }
  if (auth) {
    const token = getStoredToken()
    if (token) {
      headers.Authorization = `Bearer ${token}`
    }
  }

  const url = `${API_BASE_URL}${cleanPath}${buildQueryString(params)}`
  let response
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
      signal,
    })
  } catch (networkError) {
    if (networkError?.name === 'AbortError') throw networkError
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message:
        'Unable to reach the server. Check your internet connection or API configuration.',
      raw: networkError,
    })
  }

  if (response.status === 204) {
    return null
  }

  const contentType = response.headers.get('content-type') || ''
  let payload = null
  if (contentType.includes('application/json')) {
    payload = await response.json().catch(() => null)
  } else {
    const text = await response.text().catch(() => '')
    payload = text ? { detail: text } : null
  }

  if (!response.ok) {
    const apiErr = normalizeErrorPayload(response.status, payload)
    if (response.status === 401 && auth && unauthorizedHandler) {
      unauthorizedHandler()
    }
    throw apiErr
  }

  return payload
}

export const api = {
  get: (path, options) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path, body, options) => apiRequest(path, { ...options, method: 'POST', body }),
  patch: (path, body, options) => apiRequest(path, { ...options, method: 'PATCH', body }),
  delete: (path, options) => apiRequest(path, { ...options, method: 'DELETE' }),
  upload: (path, formData, options) =>
    apiRequest(path, { ...options, method: 'POST', body: formData, isFormData: true }),
}
