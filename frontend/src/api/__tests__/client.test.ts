import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, http, isAbortError } from '../client'
import { toSearchParams } from '../tickets'

function respond(status: number, body?: unknown, contentType = 'application/problem+json') {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: { 'Content-Type': contentType },
      }),
    ),
  )
}

async function failure(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise
  } catch (error) {
    return error as ApiError
  }
  throw new Error('Expected the request to fail')
}

describe('http client', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('maps 400 validation problems to camelCase field errors', async () => {
    respond(400, {
      title: 'One or more validation errors occurred.',
      status: 400,
      errors: { Title: ['Title is required (3–120 characters).'], '$.priority': ['Invalid value.'] },
    })

    const error = await failure(http.post('/tickets', {}))

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(400)
    expect(error.fieldErrors).toEqual({ title: 'Title is required (3–120 characters).', priority: 'Invalid value.' })
    expect(error.message).toBe('Title is required (3–120 characters).')
  })

  it('flags 404 and 409 problems', async () => {
    respond(404, { title: 'Not found', detail: 'Ticket 9 was not found.', status: 404 })
    const notFound = await failure(http.get('/tickets/9'))
    expect(notFound.isNotFound).toBe(true)
    expect(notFound.message).toBe('Ticket 9 was not found.')

    respond(409, { title: 'This ticket was changed by someone else', status: 409 })
    const conflict = await failure(http.patch('/tickets/9', {}))
    expect(conflict.isConflict).toBe(true)
    expect(conflict.title).toBe('This ticket was changed by someone else')
  })

  it('turns a failed connection into a network error with status 0', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    const error = await failure(http.get('/tickets'))

    expect(error.isNetworkError).toBe(true)
  })

  it('rethrows aborts unchanged so callers can ignore them', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('aborted', 'AbortError')))

    const error = await failure(http.get('/tickets'))

    expect(isAbortError(error)).toBe(true)
  })

  it('handles a non-JSON error body', async () => {
    respond(502, undefined, 'text/html')

    const error = await failure(http.get('/tickets'))

    expect(error.status).toBe(502)
  })

  it('returns undefined for 204 No Content', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })))

    await expect(http.delete('/tickets/1')).resolves.toBeUndefined()
  })
})

describe('toSearchParams', () => {
  it('repeats multi-value filters and omits defaults', () => {
    const params = toSearchParams({
      status: ['Open', 'InProgress'],
      priority: [],
      search: '  refund ',
      sortBy: 'Urgency',
      page: 1,
      pageSize: 25,
      view: 'Overdue',
    })

    expect(params.toString()).toBe('status=Open&status=InProgress&view=Overdue&search=refund')
  })
})
