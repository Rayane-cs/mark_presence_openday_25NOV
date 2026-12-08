const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')

export class ApiError extends Error {
  constructor(
    message,
    { status = 0, code = 'api_error', fields = null, retryAfter = null } = {},
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fields = fields
    this.retryAfter = retryAfter
  }
}

export function buildUrl(path) {
  const cleanPath = path.startsWith('/') ? path : `/${path}`
  return `${API_BASE}${cleanPath}`
}

function encodeRequestBody(body) {
  const json = typeof body === 'string' ? body : JSON.stringify(body)
  if (typeof json !== 'string') throw new TypeError('Request body must be JSON serializable.')
  return Array.from(new TextEncoder().encode(json), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

export async function secureFetch(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase()
  const headers = new Headers(options.headers)

  if (options.body !== undefined) {
    headers.set('Content-Type', 'text/plain')
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers.set('X-Requested-With', 'XMLHttpRequest')
  }

  return fetch(buildUrl(path), {
    ...options,
    method,
    headers,
    credentials: 'same-origin',
    body: options.body === undefined ? undefined : encodeRequestBody(options.body),
  })
}

export async function apiRequest(path, options = {}) {
  const response = await secureFetch(path, options)

  const isJson = (response.headers.get('content-type') || '').includes('application/json')
  const payload = isJson ? await response.json().catch(() => null) : null

  if (!response.ok) {
    throw new ApiError(payload?.error || `Request failed (${response.status})`, {
      status: response.status,
      code: payload?.code || 'http_error',
      fields: payload?.fields || null,
      retryAfter: response.headers.get('Retry-After'),
    })
  }

  return payload
}

export async function downloadFile(path) {
  const response = await secureFetch(path, {
    method: 'GET',
    credentials: 'same-origin',
  })

  if (!response.ok) {
    const isJson = (response.headers.get('content-type') || '').includes('application/json')
    const payload = isJson ? await response.json().catch(() => null) : null
    throw new ApiError(payload?.error || `Download failed (${response.status})`, {
      status: response.status,
      code: payload?.code || 'http_error',
    })
  }

  return response.blob()
}

export const api = {
  get: (path, options) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path, body, options) => apiRequest(path, { ...options, method: 'POST', body }),
}
