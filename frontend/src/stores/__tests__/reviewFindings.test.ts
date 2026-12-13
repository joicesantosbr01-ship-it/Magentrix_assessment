import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ticketsApi } from '@/api/tickets'
import { DEFAULT_LIST_QUERY } from '@/composables/useListQuery'
import { useBoardStore } from '@/stores/board'
import { useTicketsStore } from '@/stores/tickets'
import { makeTicket } from '@/test/factories'

beforeEach(() => setActivePinia(createPinia()))

describe('Undo of a delete made before the list was loaded', () => {
  it('reads the list again, so the ticket is in it', async () => {
    const store = useTicketsStore()
    store.upsert(makeTicket({ id: 1 }))
    store.deleteTicket(1)
    const list = vi.spyOn(ticketsApi, 'list').mockResolvedValue({ items: [makeTicket({ id: 1 })], totalCount: 1, page: 1, pageSize: 25 })
    await store.fetchList({ ...DEFAULT_LIST_QUERY })
    expect(store.listIds).toEqual([])

    store.undoDelete(1)

    await vi.waitFor(() => expect(store.listIds).toEqual([1]))
    expect(store.total).toBe(1)
    expect(list).toHaveBeenCalledTimes(2)
  })
})

describe('board: a column that was exactly full', () => {
  it('offers Show more once the server has another card below', async () => {
    const all = Array.from({ length: 50 }, (_, i) => i + 1)
    vi.spyOn(ticketsApi, 'list').mockImplementation(async (query) => {
      const ids = query.status![0] === 'Open' ? all : []
      const start = ((query.page ?? 1) - 1) * 50
      const items = ids.slice(start, start + 50).map((id) => makeTicket({ id, status: 'Open', version: 1 }))
      return { items, totalCount: ids.length, page: query.page ?? 1, pageSize: 50 }
    })
    const board = useBoardStore()
    await board.load('SUP', { search: '', priority: [], type: [], label: null, assignee: null })
    all.push(51)

    await board.refreshCards()
    expect(board.columns.Open.total).toBe(51)

    await board.loadMore('Open')
    expect(board.columns.Open.ids).toContain(51)
  })
})
