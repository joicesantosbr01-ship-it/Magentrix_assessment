import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ApiError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import { useBoardStore } from '@/stores/board'
import { useTicketsStore } from '@/stores/tickets'
import { useToastStore } from '@/stores/toasts'
import { makeTicket } from '@/test/factories'
import type { Ticket, TicketListQuery, TicketStatus } from '@/types/ticket'

const NO_FILTERS = { search: '', priority: [], type: [], label: null, assignee: null }

function boardTicket(id: number, status: TicketStatus, overrides: Partial<Ticket> = {}) {
  return makeTicket({ id, status, version: 1, ...overrides })
}

/** The API as the board sees it: one page per status, taken from `byStatus`. */
function mockColumns(byStatus: Partial<Record<TicketStatus, Ticket[]>>) {
  return vi.spyOn(ticketsApi, 'list').mockImplementation(async (query: Partial<TicketListQuery>) => {
    const items = byStatus[query.status![0]!] ?? []
    return { items, totalCount: items.length, page: 1, pageSize: 50 }
  })
}

async function loadedBoard(byStatus: Partial<Record<TicketStatus, Ticket[]>>) {
  mockColumns(byStatus)
  const board = useBoardStore()
  await board.load('SUP', NO_FILTERS)
  return board
}

function ids(board: ReturnType<typeof useBoardStore>) {
  return Object.fromEntries(Object.entries(board.columns).map(([status, column]) => [status, [...column.ids]]))
}

beforeEach(() => setActivePinia(createPinia()))

describe('board store: loading', () => {
  it('asks for each status of the project with the filters, and fills four columns', async () => {
    const list = mockColumns({ Open: [boardTicket(1, 'Open'), boardTicket(2, 'Open')], Closed: [boardTicket(3, 'Closed')] })
    const board = useBoardStore()

    await board.load('SUP', { search: 'refund', priority: ['High'], type: [], label: null, assignee: 'Dana Lee' })

    expect(list).toHaveBeenCalledTimes(4)
    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({
        project: 'SUP',
        status: ['Open'],
        search: 'refund',
        priority: ['High'],
        assignee: 'Dana Lee',
        pageSize: 50,
      }),
      expect.anything(),
    )
    expect(ids(board)).toEqual({ Open: [1, 2], InProgress: [], Resolved: [], Closed: [3] })
    expect(board.columns.Open.total).toBe(2)
    expect(board.totalCards).toBe(3)
    expect(board.loaded).toBe(true)
  })

  it('keeps the columns that loaded when one fails', async () => {
    vi.spyOn(ticketsApi, 'list').mockImplementation(async (query) => {
      if (query.status![0] === 'Closed') throw new ApiError(500, 'Server error')
      return { items: [boardTicket(query.status![0] === 'Open' ? 1 : 2, query.status![0]!)], totalCount: 1, page: 1, pageSize: 50 }
    })
    const board = useBoardStore()

    await board.load('SUP', NO_FILTERS)

    expect(board.columns.Open.status).toBe('ready')
    expect(board.columns.Closed.status).toBe('error')
    expect(board.columns.Closed.error?.status).toBe(500)
  })

  it('adds the next page to a column that has more', async () => {
    const page1 = Array.from({ length: 50 }, (_, i) => boardTicket(i + 1, 'Open'))
    vi.spyOn(ticketsApi, 'list').mockImplementation(async (query) =>
      query.status![0] !== 'Open'
        ? { items: [], totalCount: 0, page: 1, pageSize: 50 }
        : query.page === 2
          ? { items: [boardTicket(51, 'Open')], totalCount: 51, page: 2, pageSize: 50 }
          : { items: page1, totalCount: 51, page: 1, pageSize: 50 },
    )
    const board = useBoardStore()
    await board.load('SUP', NO_FILTERS)

    await board.loadMore('Open')

    expect(board.columns.Open.ids).toEqual([...page1.map((t) => t.id), 51])
    expect(board.columns.Open.total).toBe(51)
  })
})

describe('board store: refreshing', () => {
  it('moves a card someone else moved on and removes one they deleted', async () => {
    const board = await loadedBoard({ Open: [boardTicket(1, 'Open'), boardTicket(2, 'Open'), boardTicket(3, 'Open')] })
    const tickets = useTicketsStore()
    // The server now lists only ticket 1: ticket 2 was moved to In progress and ticket 3 was deleted.
    mockColumns({ Open: [boardTicket(1, 'Open')] })
    vi.spyOn(ticketsApi, 'get').mockImplementation(async (id) => {
      if (id === 3) throw new ApiError(404, 'Not found')
      return boardTicket(id, 'InProgress', { version: 2 })
    })

    await board.refreshCards()

    expect(ids(board)).toMatchObject({ Open: [1], InProgress: [2] })
    expect(board.columns.Open.total).toBe(1)
    expect(tickets.byId[3]).toBeUndefined()
  })

  it('keeps a card that the lists missed but that is still in that status', async () => {
    const board = await loadedBoard({ Open: [boardTicket(1, 'Open'), boardTicket(2, 'Open')] })
    mockColumns({ Open: [boardTicket(1, 'Open')] })
    vi.spyOn(ticketsApi, 'get').mockResolvedValue(boardTicket(2, 'Open', { version: 1 }))

    await board.refreshCards()

    expect(ids(board).Open).toEqual([1, 2])
  })
})

describe('board store: the ticket cache', () => {
  it('drops the tickets of the previous project when another board loads', async () => {
    const tickets = useTicketsStore()
    await loadedBoard({ Open: [boardTicket(1, 'Open')] })
    mockColumns({ Open: [boardTicket(9, 'Open', { projectKey: 'BILL' })] })

    await useBoardStore().load('BILL', NO_FILTERS)

    expect(tickets.byId[1]).toBeUndefined()
    expect(tickets.byId[9]).toBeDefined()
  })
})

describe('board store: moving a card', () => {
  it('shows the move at once at the dropped position, then saves it with the version and offers Undo', async () => {
    const board = await loadedBoard({
      Open: [boardTicket(1, 'Open', { version: 4 })],
      Resolved: [boardTicket(2, 'Resolved'), boardTicket(3, 'Resolved')],
    })
    let resolve!: (t: Ticket) => void
    const update = vi.spyOn(ticketsApi, 'update').mockReturnValue(new Promise((r) => (resolve = r)))

    const pending = board.move(1, 'Resolved', 1)

    expect(ids(board)).toMatchObject({ Open: [], Resolved: [2, 1, 3] })
    expect(board.columns.Open.total).toBe(0)
    expect(board.columns.Resolved.total).toBe(3)
    expect(useTicketsStore().isSaving(1)).toBe(true)
    expect(update).toHaveBeenCalledWith(1, { status: 'Resolved' }, 4)

    resolve(boardTicket(1, 'Resolved', { version: 5 }))
    expect((await pending).ok).toBe(true)
    expect(ids(board)).toMatchObject({ Open: [], Resolved: [2, 1, 3] })
    expect(useToastStore().toasts.at(-1)).toMatchObject({ message: 'SUP-1 moved to Resolved', action: { label: 'Undo' } })
  })

  it('Undo moves the card back to where it was', async () => {
    const board = await loadedBoard({ Open: [boardTicket(1, 'Open'), boardTicket(2, 'Open')], Closed: [] })
    const update = vi
      .spyOn(ticketsApi, 'update')
      .mockResolvedValueOnce(boardTicket(2, 'Closed', { version: 2 }))
      .mockResolvedValueOnce(boardTicket(2, 'Open', { version: 3 }))
    await board.move(2, 'Closed')

    const toasts = useToastStore()
    toasts.runAction(toasts.toasts.at(-1)!.id)
    await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(2))

    // Only the Undo says so: the server may cancel the move it takes back, and an ordinary move is always recorded.
    expect(update).toHaveBeenNthCalledWith(1, 2, { status: 'Closed' }, 1)
    expect(update).toHaveBeenLastCalledWith(2, { status: 'Open' }, 2, true)
    await vi.waitFor(() => expect(ids(board)).toMatchObject({ Open: [1, 2], Closed: [] }))
  })

  it('puts the card back in its column and position when the save fails', async () => {
    const board = await loadedBoard({
      Open: [boardTicket(1, 'Open'), boardTicket(2, 'Open'), boardTicket(3, 'Open')],
      InProgress: [boardTicket(4, 'InProgress')],
    })
    vi.spyOn(ticketsApi, 'update').mockRejectedValue(new ApiError(0, 'Network error'))
    vi.spyOn(ticketsApi, 'get').mockResolvedValue(boardTicket(2, 'Open'))

    const result = await board.move(2, 'InProgress')

    expect(result.ok).toBe(false)
    expect(ids(board)).toMatchObject({ Open: [1, 2, 3], InProgress: [4] })
    expect(board.columns.Open.total).toBe(3)
    expect(board.columns.InProgress.total).toBe(1)
    expect(useTicketsStore().byId[2]!.status).toBe('Open')
    expect(useToastStore().toasts.at(-1)).toMatchObject({ kind: 'error', message: expect.stringContaining('undone') })
  })

  it('leaves the card where it was dropped when only the reply was lost', async () => {
    const board = await loadedBoard({ Open: [boardTicket(1, 'Open')] })
    vi.spyOn(ticketsApi, 'update').mockRejectedValue(new ApiError(0, 'Network error'))
    vi.spyOn(ticketsApi, 'get').mockResolvedValue(boardTicket(1, 'Resolved', { version: 2 }))

    const result = await board.move(1, 'Resolved')

    expect(result.ok).toBe(true)
    expect(ids(board)).toMatchObject({ Open: [], Resolved: [1] })
  })

  it('puts the card in the column the server holds when someone else moved it meanwhile', async () => {
    const board = await loadedBoard({ Open: [boardTicket(1, 'Open')] })
    vi.spyOn(ticketsApi, 'update').mockRejectedValue(new ApiError(0, 'Network error'))
    vi.spyOn(ticketsApi, 'get').mockResolvedValue(boardTicket(1, 'Closed', { version: 2 }))

    await board.move(1, 'Resolved')

    expect(ids(board)).toMatchObject({ Open: [], Resolved: [], Closed: [1] })
  })

  it('on a version conflict returns the card and offers to reload the ticket', async () => {
    const board = await loadedBoard({ Open: [boardTicket(1, 'Open')] })
    vi.spyOn(ticketsApi, 'update').mockRejectedValue(new ApiError(409, 'This ticket was changed by someone else', undefined, {}, 'stale_version'))

    await board.move(1, 'Closed')

    expect(ids(board)).toMatchObject({ Open: [1], Closed: [] })
    expect(useToastStore().toasts.at(-1)).toMatchObject({ kind: 'warning', action: { label: 'Reload' } })
  })

  it('a drop in the same column only reorders and sends nothing', async () => {
    const board = await loadedBoard({ Open: [boardTicket(1, 'Open'), boardTicket(2, 'Open'), boardTicket(3, 'Open')] })
    const update = vi.spyOn(ticketsApi, 'update')

    await board.move(1, 'Open', 2)

    expect(board.columns.Open.ids).toEqual([2, 3, 1])
    expect(board.columns.Open.total).toBe(3)
    expect(update).not.toHaveBeenCalled()
    expect(useToastStore().toasts).toHaveLength(0)
  })

  it('refuses a second move while the first is still saving', async () => {
    const board = await loadedBoard({ Open: [boardTicket(1, 'Open')] })
    vi.spyOn(ticketsApi, 'update').mockReturnValue(new Promise(() => {}))
    void board.move(1, 'InProgress')

    const second = await board.move(1, 'Closed')

    expect(second.ok).toBe(false)
    expect(ids(board)).toMatchObject({ InProgress: [1], Closed: [] })
  })
})

describe('board store: staying in step with changes made elsewhere', () => {
  it('moves a card whose status changed on another page', async () => {
    const board = await loadedBoard({ Open: [boardTicket(1, 'Open'), boardTicket(2, 'Open')] })
    const tickets = useTicketsStore()

    tickets.upsert(boardTicket(1, 'Resolved', { version: 2 }))
    tickets.notifyChanged()
    await vi.waitFor(() => expect(ids(board)).toMatchObject({ Open: [2], Resolved: [1] }))

    expect(board.columns.Open.total).toBe(1)
    expect(board.columns.Resolved.total).toBe(1)
  })

  it('drops a deleted card and adds a ticket created elsewhere', async () => {
    const board = await loadedBoard({ Open: [boardTicket(1, 'Open'), boardTicket(2, 'Open')] })
    const tickets = useTicketsStore()

    tickets.forget(2) // deleted
    tickets.upsert(boardTicket(9, 'InProgress')) // created from another page
    tickets.notifyChanged()

    await vi.waitFor(() => expect(ids(board)).toMatchObject({ Open: [1], InProgress: [9] }))
  })

  it('does not add a ticket of another project or one the filters exclude', async () => {
    mockColumns({})
    const board = useBoardStore()
    await board.load('SUP', { search: '', priority: ['High'], type: [], label: null, assignee: null })
    const tickets = useTicketsStore()

    tickets.upsert(boardTicket(1, 'Open', { projectKey: 'BILL', priority: 'High' }))
    tickets.upsert(boardTicket(2, 'Open', { priority: 'Low' }))
    tickets.upsert(boardTicket(3, 'Open', { priority: 'High' }))
    tickets.notifyChanged()

    await vi.waitFor(() => expect(board.columns.Open.ids).toEqual([3]))
  })

  it('hides a card during its delete Undo window', async () => {
    vi.useFakeTimers()
    const board = await loadedBoard({ Open: [boardTicket(1, 'Open'), boardTicket(2, 'Open')] })
    const tickets = useTicketsStore()

    tickets.deleteTicket(1)
    expect(board.cardsIn('Open').map((t) => t.id)).toEqual([2])

    tickets.undoDelete(1)
    expect(board.cardsIn('Open').map((t) => t.id)).toEqual([1, 2])
    vi.useRealTimers()
  })
})

describe('board store: type and label filters', () => {
  it('asks for them and keeps cards that no longer match out of the columns', async () => {
    const list = mockColumns({ Open: [boardTicket(1, 'Open', { type: 'Bug', labels: ['export'] })] })
    const board = useBoardStore()
    await board.load('SUP', { ...NO_FILTERS, type: ['Bug'], label: 'export' })
    const tickets = useTicketsStore()

    expect(list).toHaveBeenCalledWith(expect.objectContaining({ type: ['Bug'], label: 'export' }), expect.anything())

    tickets.upsert(boardTicket(2, 'Open', { type: 'Question', labels: ['export'] }))
    tickets.upsert(boardTicket(3, 'Open', { type: 'Bug', labels: [] }))
    tickets.upsert(boardTicket(4, 'Open', { type: 'Bug', labels: ['export'] }))
    tickets.upsert(boardTicket(1, 'Open', { type: 'Bug', labels: [], version: 2 }))
    tickets.notifyChanged()

    await vi.waitFor(() => expect(board.columns.Open.ids).toEqual([4]))
  })
})
