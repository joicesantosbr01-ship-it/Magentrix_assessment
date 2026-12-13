import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { ApiError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import { useBoardStore } from '@/stores/board'
import { useTicketsStore } from '@/stores/tickets'
import { useToastStore } from '@/stores/toasts'
import { makeTicket } from '@/test/factories'

const NO_FILTERS = { search: '', priority: [], type: [], label: null, assignee: null }
const SIZE = 50
const open = (id: number) => makeTicket({ id, status: 'Open', version: 1 })

/** A server whose Open column is `ids`, in this order; change the array to change what it lists. */
function server(ids: number[]) {
  return vi.spyOn(ticketsApi, 'list').mockImplementation(async (query) => {
    const all = query.status![0] === 'Open' ? ids : []
    const start = ((query.page ?? 1) - 1) * SIZE
    return { items: all.slice(start, start + SIZE).map(open), totalCount: all.length, page: query.page ?? 1, pageSize: SIZE }
  })
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

async function boardOf(ids: number[]) {
  server(ids)
  const board = useBoardStore()
  await board.load('SUP', NO_FILTERS)
  return board
}

beforeEach(() => setActivePinia(createPinia()))

describe('board: a column longer than a page', () => {
  it('still reaches every card after a ticket was created elsewhere at the top', async () => {
    const ids = range(1, 130)
    const board = await boardOf(ids)
    ids.unshift(999)

    for (let i = 0; i < 6; i++) await board.loadMore('Open')

    expect(board.columns.Open.ids).toHaveLength(131)
    expect(board.columns.Open.ids[0]).toBe(999)
    expect(new Set(board.columns.Open.ids).size).toBe(131)
  })

  it('says so when the next page cannot be loaded', async () => {
    const board = await boardOf(range(1, 60))
    vi.spyOn(ticketsApi, 'list').mockRejectedValue(new ApiError(0, 'Network error'))

    await board.loadMore('Open')

    expect(board.columns.Open.ids).toHaveLength(50)
    expect(useToastStore().toasts.at(-1)).toMatchObject({ kind: 'error', message: expect.stringContaining("Couldn't load more") })
  })

  it('shows a ticket I have just created, although not every card is loaded', async () => {
    const board = await boardOf(range(1, 60))
    vi.spyOn(ticketsApi, 'create').mockResolvedValue(open(999))

    await useTicketsStore().createTicket({} as never)
    await nextTick()

    expect(board.columns.Open.ids[0]).toBe(999)
    expect(board.columns.Open.total).toBe(61)
  })

  it('brings in a ticket someone else created at the next refresh', async () => {
    const ids = range(1, 60)
    const board = await boardOf(ids)
    ids.unshift(999)

    await board.refreshCards()

    expect(board.columns.Open.ids[0]).toBe(999)
    expect(board.columns.Open.total).toBe(61)
  })
})
