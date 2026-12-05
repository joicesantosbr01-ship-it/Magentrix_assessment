import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ApiError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import { useTicketsStore } from '@/stores/tickets'
import { DEFAULT_LIST_QUERY } from '@/composables/useListQuery'
import type { PagedResult, Ticket } from '@/types/ticket'
import { makeTicket } from '@/test/factories'

function page(...items: Ticket[]): PagedResult<Ticket> {
  return { items, totalCount: items.length, page: 1, pageSize: 25 }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('tickets store: fetchList', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('stores the page and total', async () => {
    vi.spyOn(ticketsApi, 'list').mockResolvedValue({ ...page(makeTicket({ id: 1 }), makeTicket({ id: 2 })), totalCount: 40 })
    const store = useTicketsStore()
    await store.fetchList({ ...DEFAULT_LIST_QUERY })
    expect(store.list.map((t) => t.id)).toEqual([1, 2])
    expect(store.total).toBe(40)
    expect(store.status).toBe('ready')
  })

  it('never lets a slow older response overwrite a newer one', async () => {
    const slow = deferred<PagedResult<Ticket>>()
    const fast = deferred<PagedResult<Ticket>>()
    const list = vi.spyOn(ticketsApi, 'list').mockReturnValueOnce(slow.promise).mockReturnValueOnce(fast.promise)
    const store = useTicketsStore()

    const first = store.fetchList({ ...DEFAULT_LIST_QUERY, search: 'ref' })
    const second = store.fetchList({ ...DEFAULT_LIST_QUERY, search: 'refund' })
    expect(list.mock.calls[0][1]?.signal?.aborted).toBe(true)

    fast.resolve(page(makeTicket({ id: 7, title: 'Refund request' })))
    await second
    slow.resolve(page(makeTicket({ id: 3, title: 'Old result' })))
    await first

    expect(store.list.map((t) => t.id)).toEqual([7])
    expect(store.status).toBe('ready')
  })

  it('ignores the abort of a superseded request', async () => {
    const slow = deferred<PagedResult<Ticket>>()
    vi.spyOn(ticketsApi, 'list')
      .mockReturnValueOnce(slow.promise)
      .mockResolvedValueOnce(page(makeTicket({ id: 9 })))
    const store = useTicketsStore()

    const first = store.fetchList({ ...DEFAULT_LIST_QUERY })
    await store.fetchList({ ...DEFAULT_LIST_QUERY, page: 2 })
    slow.reject(new DOMException('aborted', 'AbortError'))
    await first

    expect(store.status).toBe('ready')
    expect(store.error).toBeNull()
  })

  it('keeps the query and reports the error when the request fails, and refresh retries it', async () => {
    const list = vi
      .spyOn(ticketsApi, 'list')
      .mockRejectedValueOnce(new ApiError(0, 'Network error'))
      .mockResolvedValueOnce(page(makeTicket({ id: 1 })))
    const store = useTicketsStore()
    const query = { ...DEFAULT_LIST_QUERY, priority: ['High' as const] }

    await store.fetchList(query)
    expect(store.status).toBe('error')
    expect(store.error?.title).toBe('Network error')

    await store.refresh()
    expect(list).toHaveBeenLastCalledWith(query, expect.anything())
    expect(store.status).toBe('ready')
  })
})
