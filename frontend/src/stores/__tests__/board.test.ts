import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ApiError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import { useBoardStore } from '@/stores/board'
import { useTicketsStore } from '@/stores/tickets'
import { useToastStore } from '@/stores/toasts'
import { makeTicket } from '@/test/factories'
import type { Ticket, TicketListQuery, TicketStatus } from '@/types/ticket'

const SPRINT = 7
const NO_FILTERS = { search: '', priority: [], assignee: null }

function sprintTicket(id: number, status: TicketStatus, overrides: Partial<Ticket> = {}) {
  return makeTicket({ id, status, sprintId: SPRINT, sprintName: 'Sprint 1', version: 1, ...overrides })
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
  await board.load('SUP', SPRINT, NO_FILTERS)
  return board
}

function ids(board: ReturnType<typeof useBoardStore>) {
  return Object.fromEntries(Object.entries(board.columns).map(([status, column]) => [status, [...column.ids]]))
}

beforeEach(() => setActivePinia(createPinia()))

describe('board store: loading', () => {
  it('asks for each status of the active sprint with the filters, and fills four columns', async () => {
    const list = mockColumns({ Open: [sprintTicket(1, 'Open'), sprintTicket(2, 'Open')], Closed: [sprintTicket(3, 'Closed')] })
    const board = useBoardStore()

    await board.load('SUP', SPRINT, { search: 'refund', priority: ['High'], assignee: 'Dana Lee' })

    expect(list).toHaveBeenCalledTimes(4)
    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({ project: 'SUP', sprint: 'active', status: ['Open'], search: 'refund', priority: ['High'], assignee: 'Dana Lee', pageSize: 50 }),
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
      return { items: [sprintTicket(query.status![0] === 'Open' ? 1 : 2, query.status![0]!)], totalCount: 1, page: 1, pageSize: 50 }
    })
    const board = useBoardStore()

    await board.load('SUP', SPRINT, NO_FILTERS)

    expect(board.columns.Open.status).toBe('ready')
    expect(board.columns.Closed.status).toBe('error')
    expect(board.columns.Closed.error?.status).toBe(500)
  })

  it('adds the next page to a column that has more', async () => {
    const page1 = Array.from({ length: 50 }, (_, i) => sprintTicket(i + 1, 'Open'))
    vi.spyOn(ticketsApi, 'list').mockImplementation(async (query) =>
      query.status![0] !== 'Open'
        ? { items: [], totalCount: 0, page: 1, pageSize: 50 }
        : query.page === 2
          ? { items: [sprintTicket(51, 'Open')], totalCount: 51, page: 2, pageSize: 50 }
          : { items: page1, totalCount: 51, page: 1, pageSize: 50 },
    )
    const board = useBoardStore()
    await board.load('SUP', SPRINT, NO_FILTERS)

    await board.loadMore('Open')

    expect(board.columns.Open.ids).toEqual([...page1.map((t) => t.id), 51])
    expect(board.columns.Open.total).toBe(51)
  })
})

describe('board store: moving a card', () => {
  it('shows the move at once at the dropped position, then saves it with the version and offers Undo', async () => {
    const board = await loadedBoard({ Open: [sprintTicket(1, 'Open', { version: 4 })], Resolved: [sprintTicket(2, 'Resolved'), sprintTicket(3, 'Resolved')] })
    let resolve!: (t: Ticket) => void
    const update = vi.spyOn(ticketsApi, 'update').mockReturnValue(new Promise((r) => (resolve = r)))

    const pending = board.move(1, 'Resolved', 1)

    expect(ids(board)).toMatchObject({ Open: [], Resolved: [2, 1, 3] })
    expect(board.columns.Open.total).toBe(0)
    expect(board.columns.Resolved.total).toBe(3)
    expect(useTicketsStore().isSaving(1)).toBe(true)
    expect(update).toHaveBeenCalledWith(1, { status: 'Resolved' }, 4)

    resolve(sprintTicket(1, 'Resolved', { version: 5 }))
    expect((await pending).ok).toBe(true)
    expect(ids(board)).toMatchObject({ Open: [], Resolved: [2, 1, 3] })
    expect(useToastStore().toasts.at(-1)).toMatchObject({ message: 'SUP-1 moved to Resolved', action: { label: 'Undo' } })
  })

  it('Undo moves the card back to where it was', async () => {
    const board = await loadedBoard({ Open: [sprintTicket(1, 'Open'), sprintTicket(2, 'Open')], Closed: [] })
    const update = vi
      .spyOn(ticketsApi, 'update')
      .mockResolvedValueOnce(sprintTicket(2, 'Closed', { version: 2 }))
      .mockResolvedValueOnce(sprintTicket(2, 'Open', { version: 3 }))
    await board.move(2, 'Closed')

    const toasts = useToastStore()
    toasts.runAction(toasts.toasts.at(-1)!.id)
    await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(2))

    expect(update).toHaveBeenLastCalledWith(2, { status: 'Open' }, 2)
    await vi.waitFor(() => expect(ids(board)).toMatchObject({ Open: [1, 2], Closed: [] }))
  })

  it('puts the card back in its column and position when the save fails', async () => {
    const board = await loadedBoard({ Open: [sprintTicket(1, 'Open'), sprintTicket(2, 'Open'), sprintTicket(3, 'Open')], InProgress: [sprintTicket(4, 'InProgress')] })
    vi.spyOn(ticketsApi, 'update').mockRejectedValue(new ApiError(0, 'Network error'))

    const result = await board.move(2, 'InProgress')

    expect(result.ok).toBe(false)
    expect(ids(board)).toMatchObject({ Open: [1, 2, 3], InProgress: [4] })
    expect(board.columns.Open.total).toBe(3)
    expect(board.columns.InProgress.total).toBe(1)
    expect(useTicketsStore().byId[2]!.status).toBe('Open')
    expect(useToastStore().toasts.at(-1)).toMatchObject({ kind: 'error', message: expect.stringContaining('undone') })
  })

  it('on a version conflict returns the card and offers to reload the ticket', async () => {
    const board = await loadedBoard({ Open: [sprintTicket(1, 'Open')] })
    vi.spyOn(ticketsApi, 'update').mockRejectedValue(new ApiError(409, 'This ticket was changed by someone else'))

    await board.move(1, 'Closed')

    expect(ids(board)).toMatchObject({ Open: [1], Closed: [] })
    expect(useToastStore().toasts.at(-1)).toMatchObject({ kind: 'warning', action: { label: 'Reload' } })
  })

  it('a drop in the same column only reorders and sends nothing', async () => {
    const board = await loadedBoard({ Open: [sprintTicket(1, 'Open'), sprintTicket(2, 'Open'), sprintTicket(3, 'Open')] })
    const update = vi.spyOn(ticketsApi, 'update')

    await board.move(1, 'Open', 2)

    expect(board.columns.Open.ids).toEqual([2, 3, 1])
    expect(board.columns.Open.total).toBe(3)
    expect(update).not.toHaveBeenCalled()
    expect(useToastStore().toasts).toHaveLength(0)
  })

  it('refuses a second move while the first is still saving', async () => {
    const board = await loadedBoard({ Open: [sprintTicket(1, 'Open')] })
    vi.spyOn(ticketsApi, 'update').mockReturnValue(new Promise(() => {}))
    void board.move(1, 'InProgress')

    const second = await board.move(1, 'Closed')

    expect(second.ok).toBe(false)
    expect(ids(board)).toMatchObject({ InProgress: [1], Closed: [] })
  })
})

describe('board store: staying in step with changes made elsewhere', () => {
  it('moves a card whose status changed on another page', async () => {
    const board = await loadedBoard({ Open: [sprintTicket(1, 'Open'), sprintTicket(2, 'Open')] })
    const tickets = useTicketsStore()

    tickets.upsert(sprintTicket(1, 'Resolved', { version: 2 }))
    tickets.notifyChanged()
    await vi.waitFor(() => expect(ids(board)).toMatchObject({ Open: [2], Resolved: [1] }))

    expect(board.columns.Open.total).toBe(1)
    expect(board.columns.Resolved.total).toBe(1)
  })

  it('drops a card that left the sprint or was deleted, and adds a ticket that joined it', async () => {
    const board = await loadedBoard({ Open: [sprintTicket(1, 'Open'), sprintTicket(2, 'Open')] })
    const tickets = useTicketsStore()

    tickets.upsert(sprintTicket(1, 'Open', { sprintId: null, sprintName: null })) // moved to the backlog
    tickets.forget(2) // deleted
    tickets.upsert(sprintTicket(9, 'InProgress')) // created in, or added to, the sprint
    tickets.notifyChanged()

    await vi.waitFor(() => expect(ids(board)).toMatchObject({ Open: [], InProgress: [9] }))
  })

  it('does not add a ticket of another sprint or one the filters exclude', async () => {
    mockColumns({})
    const board = useBoardStore()
    await board.load('SUP', SPRINT, { search: '', priority: ['High'], assignee: null })
    const tickets = useTicketsStore()

    tickets.upsert(sprintTicket(1, 'Open', { sprintId: 99 }))
    tickets.upsert(sprintTicket(2, 'Open', { priority: 'Low' }))
    tickets.upsert(sprintTicket(3, 'Open', { priority: 'High' }))
    tickets.notifyChanged()

    await vi.waitFor(() => expect(board.columns.Open.ids).toEqual([3]))
  })

  it('hides a card during its delete Undo window', async () => {
    vi.useFakeTimers()
    const board = await loadedBoard({ Open: [sprintTicket(1, 'Open'), sprintTicket(2, 'Open')] })
    const tickets = useTicketsStore()

    tickets.deleteTicket(1)
    expect(board.cardsIn('Open').map((t) => t.id)).toEqual([2])

    tickets.undoDelete(1)
    expect(board.cardsIn('Open').map((t) => t.id)).toEqual([1, 2])
    vi.useRealTimers()
  })
})
