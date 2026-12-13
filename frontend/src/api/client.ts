const BASE_URL = '/api'

/** RFC 7807 problem details as returned by the API (validation errors add `errors`). */
interface ProblemDetails {
  title?: string
  detail?: string
  status?: number
  errors?: Record<string, string[]>
  /** A stable reason for a 409 (see ApiError.isStaleVersion); the wording of title and detail can change. */
  code?: string
}

/** The `code` the API gives a 409 caused by an out-of-date version (other 409s are rules, e.g. a project key already in use). */
const STALE_VERSION_CODE = 'stale_version'

/**
 * Every failed request becomes an ApiError, so callers can branch on `status` (0 = network failure)
 * and show `fieldErrors` next to the matching inputs.
 */
export class ApiError extends Error {
  readonly status: number
  readonly title: string
  readonly fieldErrors: Readonly<Record<string, string>>
  readonly code: string | undefined

  constructor(status: number, title: string, detail?: string, fieldErrors: Record<string, string> = {}, code?: string) {
    super(detail || title)
    this.name = 'ApiError'
    this.status = status
    this.title = title
    this.fieldErrors = fieldErrors
    this.code = code
  }

  get isNetworkError() {
    return this.status === 0
  }

  /** No clear answer: the network dropped or the server failed part way, so the request may have gone through. */
  get isUnanswered() {
    return this.status === 0 || this.status >= 500
  }

  get isConflict() {
    return this.status === 409
  }

  /** The edit was based on an older copy: reloading and trying again is the way forward. */
  get isStaleVersion() {
    return this.status === 409 && this.code === STALE_VERSION_CODE
  }

  get isNotFound() {
    return this.status === 404
  }
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

/** Server keys arrive as "Title", "title" or "$.priority"; the UI uses camelCase field names. */
function normalizeFieldKey(key: string): string {
  const name = key.replace(/^\$\./, '').split('.').pop() ?? key
  return name.charAt(0).toLowerCase() + name.slice(1)
}

function toFieldErrors(errors: ProblemDetails['errors']): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, messages] of Object.entries(errors ?? {})) {
    if (messages.length > 0) result[normalizeFieldKey(key)] = messages[0]
  }
  return result
}

async function toApiError(response: Response): Promise<ApiError> {
  let problem: ProblemDetails = {}
  try {
    problem = (await response.json()) as ProblemDetails
  } catch {
    // Not JSON (e.g. a proxy error page); fall back to the status text.
  }
  const fieldErrors = toFieldErrors(problem.errors)
  const firstFieldError = Object.values(fieldErrors)[0]
  return new ApiError(
    response.status,
    problem.title || response.statusText || 'Request failed',
    problem.detail || firstFieldError,
    fieldErrors,
    problem.code,
  )
}

export interface RequestOptions {
  signal?: AbortSignal
  /** Lets a request finish after the page is left (used to flush pending deletes). */
  keepalive?: boolean
}

async function request<T>(method: string, path: string, body?: unknown, options: RequestOptions = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers:
        body === undefined || body instanceof FormData
          ? { Accept: 'application/json' }
          : { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
      signal: options.signal,
      keepalive: options.keepalive,
    })
  } catch (error) {
    if (isAbortError(error)) throw error
    throw new ApiError(0, 'Network error', 'The server could not be reached. Check your connection and try again.')
  }

  if (!response.ok) throw await toApiError(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export const http = {
  get: <T>(path: string, options?: RequestOptions) => request<T>('GET', path, undefined, options),
  post: <T>(path: string, body: unknown, options?: RequestOptions) => request<T>('POST', path, body, options),
  patch: <T>(path: string, body: unknown, options?: RequestOptions) => request<T>('PATCH', path, body, options),
  delete: (path: string, options?: RequestOptions) => request<void>('DELETE', path, undefined, options),
  /** Sends a multipart form (file uploads); the browser sets the content type and its boundary. */
  upload: <T>(path: string, form: FormData, options?: RequestOptions) => request<T>('POST', path, form, options),
}
