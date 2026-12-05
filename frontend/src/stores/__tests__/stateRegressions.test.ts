import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope, nextTick } from 'vue'
import { ApiError } from '@/api/client'
import { dashboardApi } from '@/api/dashboard'
import { ticketsApi } from '@/api/tickets'
import { DEFAULT_LIST_QUERY } from '@/composables/useListQuery'
import { useTicketDetail } from '@/composables/useTicketDetail'
import { UNDO_WINDOW_MS } from '@/config'
import { COLUMN_PAGE_SIZE, useBoardStore, type BoardFilters } from '@/stores/board'
import { useDashboardStore } from '@/stores/dashboard'
import { useProjectsStore } from '@/stores/projects'
import { useTicketsStore } from '@/stores/tickets'
import { useToastStore } from '@/stores/toasts'
import { makeTicket } from '@/test/factories'
import type { DashboardSummary, PagedResult, Ticket, TicketListQuery, TicketStatus } from '@/types/ticket'

const SPRINT = 7
const NO_FILTERS: BoardFilters = { search: '', priority: [], assignee: null }

function sprintTicket(id: number, status: TicketStatus, overrides: Partial<Ticket> = {}) {
  return makeTicket({ id, status, sprintId: SPRINT, sprintName: 'Sprint 1', version: 1, ...overrides })
}

function page(items: Ticket[], totalCount = items.length): PagedResult<Ticket> {
  return { items, totalCount, page: 1, pageSize: 50 }
}

function mockColumns(byStatus: Partial<Record<TicketStatus, Ticket[]>>) {
  return vi.spyOn(ticketsApi, 'list').mockImplementation(async (query: Partial<TicketListQuery>) => page(byStatus[query.status![0]!] ?? []))
}

async function loadedBoard(byStatus: Partial<Record<TicketStatus, Ticket[]>>, filters = NO_FILTERS) {
  mockColumns(byStatus)
  const board = useBoardStore()
  await board.load('SUP', SPRINT, filters)
  return board
}

function visible(board: ReturnType<typeof useBoardStore>, status: TicketStatus) {
  return board.cardsIn(status).map((t) => t.id)
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('pending deletes survive leaving the page', () => {
  it('flushing sends the DELETE with keepalive before yielding, so a pagehide handler gets it out', () => {
    const store = useTicketsStore()
    store.upsert(makeTicket({ id: 4 }))
    const del = vi.spyOn(ticketsApi, 'delete').mockResolvedValue(undefined)

    store.deleteTicket(4)
    void store.flushPendingDeletes()

    // No await: the page may be gone by the next tick.
    expect(del).toHaveBeenCalledWith(4, { keepalive: true })
  })
})

describe('Undo of a delete after the list changed', () => {
  it('reloads the list instead of splicing the ticket into an unrelated page', async () => {
    vi.useFakeTimers()
    const list = vi.spyOn(ticketsApi, 'list').mockResolvedValue({ items: [makeTicket({ id: 26 })], totalCount: 26, page: 2, pageSize: 25 })
    const store = useTicketsStore()
    await store.fetchList({ ...DEFAULT_LIST_QUERY, page: 2 })

    store.deleteTicket(26)
    const firstPage = Array.from({ length: 25 }, (_, i) => makeTicket({ id: i + 1 }))
    list.mockResolvedValue({ items: firstPage, totalCount: 26, page: 1, pageSize: 25 })
    await store.fetchList({ ...DEFAULT_LIST_QUERY, page: 1 })

    store.undoDelete(26)
    await vi.advanceTimersByTimeAsync(0)

    expect(store.listIds).not.toContain(26)
    expect(store.listIds).toHaveLength(25)
    expect(store.total).toBe(26)
  })
})

describe('board: Undo of a delete', () => {
  it('brings the card back even if another change was confirmed during the Undo window', async () => {
    vi.useFakeTimers()
    const board = await loadedBoard({ Open: [sprintTicket(1, 'Open'), sprintTicket(2, 'Open'), sprintTicket(3, 'Open')] })
    const tickets = useTicketsStore()
    vi.spyOn(ticketsApi, 'delete').mockResolvedValue(undefined)

    tickets.deleteTicket(1)
    await vi.advanceTimersByTimeAsync(2000)
    tickets.deleteTicket(2)
    await vi.advanceTimersByTimeAsync(3100) // ticket 1's DELETE goes out and bumps the revision
    await nextTick()
    tickets.undoDelete(2)

    expect(visible(board, 'Open')).toEqual([2, 3])
    expect(board.columns.Open.total).toBe(2)
  })
})

describe('board: keeping columns in step', () => {
  it('moves a card whose status changed in the side panel while a search is active', async () => {
    const board = await loadedBoard({ Open: [sprintTicket(1, 'Open'), sprintTicket(2, 'Open')] }, { ...NO_FILTERS, search: 'login' })
    vi.spyOn(ticketsApi, 'update').mockResolvedValue(sprintTicket(1, 'Resolved', { version: 2 }))

    await useTicketsStore().updateTicket(1, { status: 'Resolved' })
    await nextTick()

    expect(visible(board, 'Open')).toEqual([2])
    expect(visible(board, 'Resolved')).toEqual([1])
    expect(board.totalCards).toBe(2)
  })

  it('moves the card after Reload finds it changed by someone else, and a later move leaves no copy behind', async () => {
    const board = await loadedBoard({ Open: [sprintTicket(1, 'Open')] })
    const tickets = useTicketsStore()
    vi.spyOn(ticketsApi, 'get').mockResolvedValue(sprintTicket(1, 'Closed', { version: 2 }))

    await tickets.fetchTicket(1)
    await nextTick()
    expect(visible(board, 'Open')).toEqual([])
    expect(visible(board, 'Closed')).toEqual([1])

    vi.spyOn(ticketsApi, 'update').mockRejectedValue(new ApiError(500, 'Server error'))
    await board.move(1, 'Resolved')
    expect(visible(board, 'Closed')).toEqual([1])
    expect(visible(board, 'Resolved')).toEqual([])
  })

  it('a move uses the column the card is shown in, even when the store copy says otherwise', async () => {
    const board = await loadedBoard({ Open: [sprintTicket(1, 'Open')] })
    const tickets = useTicketsStore()
    tickets.upsert(sprintTicket(1, 'Closed', { version: 2 })) // no revision bump: the column lags
    vi.spyOn(ticketsApi, 'update').mockResolvedValue(sprintTicket(1, 'Resolved', { version: 3 }))

    await board.move(1, 'Resolved')

    expect(board.columns.Open.ids).toEqual([])
    expect(board.columns.Closed.ids).toEqual([])
    expect(board.columns.Resolved.ids).toEqual([1])
  })

  it('does not count a cached ticket again when its column shows only the first page', async () => {
    const first = Array.from({ length: COLUMN_PAGE_SIZE }, (_, i) => sprintTicket(i + 1, 'Open'))
    vi.spyOn(ticketsApi, 'list').mockImplementation(async (query) => (query.status![0] === 'Open' ? page(first, 60) : page([])))
    const tickets = useTicketsStore()
    tickets.upsert(sprintTicket(55, 'Open')) // known from another page
    const board = useBoardStore()
    await board.load('SUP', SPRINT, NO_FILTERS)

    tickets.notifyChanged()
    await nextTick()

    expect(board.columns.Open.total).toBe(60)
    expect(board.columns.Open.ids[0]).toBe(1)
  })

  it('a drop lands where it was aimed when the column holds a card hidden during its Undo window', async () => {
    const board = await loadedBoard({ Closed: [sprintTicket(1, 'Closed'), sprintTicket(2, 'Closed'), sprintTicket(3, 'Closed')], Open: [sprintTicket(9, 'Open')] })
    useTicketsStore().deleteTicket(1)
    vi.spyOn(ticketsApi, 'update').mockResolvedValue(sprintTicket(9, 'Closed', { version: 2 }))

    await board.move(9, 'Closed', 1)

    expect(visible(board, 'Closed')).toEqual([2, 9, 3])
  })
})

describe('board: stale responses', () => {
  it('a list response read before a move was saved does not put the old copy back', async () => {
    const board = await loadedBoard({ Open: [sprintTicket(1, 'Open', { version: 4 })] })
    const tickets = useTicketsStore()
    const held = deferred<void>()
    vi.spyOn(ticketsApi, 'list').mockImplementation(async (query) => {
      await held.promise
      return page(query.status![0] === 'Open' ? [sprintTicket(1, 'Open', { version: 4 })] : [])
    })

    const reloading = board.reload()
    vi.spyOn(ticketsApi, 'update').mockResolvedValue(sprintTicket(1, 'InProgress', { version: 5 }))
    await board.move(1, 'InProgress')
    held.resolve()
    await reloading

    expect(tickets.byId[1]).toMatchObject({ version: 5, status: 'InProgress' })
    expect(visible(board, 'InProgress')).toEqual([1])
    expect(visible(board, 'Open')).toEqual([])
  })
})

describe('board: Show more', () => {
  it('asks for the page after what the column holds, so a card moved out does not make it skip one', async () => {
    const all = Array.from({ length: 52 }, (_, i) => sprintTicket(i + 1, 'Open'))
    const list = vi.spyOn(ticketsApi, 'list').mockImplementation(async (query) => {
      if (query.status![0] !== 'Open') return page([])
      const open = all.filter((t) => useTicketsStore().byId[t.id]?.status !== 'InProgress')
      const start = ((query.page ?? 1) - 1) * COLUMN_PAGE_SIZE
      return page(open.slice(start, start + COLUMN_PAGE_SIZE), open.length)
    })
    const board = useBoardStore()
    await board.load('SUP', SPRINT, NO_FILTERS)
    vi.spyOn(ticketsApi, 'update').mockResolvedValue(sprintTicket(1, 'InProgress', { version: 2 }))
    await board.move(1, 'InProgress')

    await board.loadMore('Open')
    await board.loadMore('Open')

    expect(board.columns.Open.ids).toHaveLength(51)
    expect(board.columns.Open.ids).toContain(51)
    expect(board.columns.Open.ids).toContain(52)
    expect(list).toHaveBeenCalled()
  })

  it('a second click while a page is loading does nothing', async () => {
    const first = Array.from({ length: COLUMN_PAGE_SIZE }, (_, i) => sprintTicket(i + 1, 'Open'))
    const list = vi.spyOn(ticketsApi, 'list').mockImplementation(async (query) =>
      query.status![0] !== 'Open' ? page([]) : query.page === 2 ? page([sprintTicket(51, 'Open')], 51) : page(first, 51),
    )
    const board = useBoardStore()
    await board.load('SUP', SPRINT, NO_FILTERS)
    list.mockClear()

    await Promise.all([board.loadMore('Open'), board.loadMore('Open')])

    expect(list).toHaveBeenCalledTimes(1)
  })
})

describe('board: Undo of a move', () => {
  it('says why when the ticket is still saving, and offers Undo again', async () => {
    const board = await loadedBoard({ Open: [sprintTicket(1, 'Open')] })
    const toasts = useToastStore()
    vi.spyOn(ticketsApi, 'update').mockResolvedValueOnce(sprintTicket(1, 'InProgress', { version: 2 }))
    await board.move(1, 'InProgress')
    const undo = toasts.toasts.find((t) => t.action?.label === 'Undo')!

    vi.spyOn(ticketsApi, 'update').mockReturnValue(new Promise(() => {}))
    void board.move(1, 'Resolved')
    toasts.runAction(undo.id)

    expect(toasts.toasts.at(-1)).toMatchObject({ kind: 'warning', message: expect.stringContaining('still saving'), action: { label: 'Undo' } })
  })

  it('does not throw away a later change', async () => {
    const board = await loadedBoard({ Open: [sprintTicket(1, 'Open')] })
    const toasts = useToastStore()
    const tickets = useTicketsStore()
    const update = vi.spyOn(ticketsApi, 'update').mockResolvedValueOnce(sprintTicket(1, 'InProgress', { version: 2 }))
    await board.move(1, 'InProgress')
    const undo = toasts.toasts.find((t) => t.action?.label === 'Undo')!
    update.mockResolvedValueOnce(sprintTicket(1, 'Closed', { version: 3 }))
    await tickets.updateTicket(1, { status: 'Closed' })
    update.mockClear()

    toasts.runAction(undo.id)
    await Promise.resolve()

    expect(update).not.toHaveBeenCalled()
    expect(toasts.toasts.at(-1)).toMatchObject({ kind: 'warning', message: expect.stringContaining('changed since') })
  })
})

describe('tickets store: copies from the server', () => {
  it('ignores an older copy than the one it holds', () => {
    const store = useTicketsStore()
    store.upsert(makeTicket({ id: 1, version: 5, status: 'InProgress' }))
    store.upsert(makeTicket({ id: 1, version: 4, status: 'Open' }))
    expect(store.byId[1]).toMatchObject({ version: 5, status: 'InProgress' })
  })

  it('a reloaded ticket that lost its Unreviewed tag (e.g. after a file was attached) tells the counts', async () => {
    const store = useTicketsStore()
    store.upsert(makeTicket({ id: 1, version: 1, isUnreviewed: true }))
    vi.spyOn(ticketsApi, 'get').mockResolvedValue(makeTicket({ id: 1, version: 1, isUnreviewed: false }))

    await store.fetchTicket(1)

    expect(store.revision).toBe(1)
  })

  it('a reload that changes nothing the counts depend on does not', async () => {
    const store = useTicketsStore()
    store.upsert(makeTicket({ id: 1, version: 1 }))
    vi.spyOn(ticketsApi, 'get').mockResolvedValue(makeTicket({ id: 1, version: 1, attachmentCount: 1 }))

    await store.fetchTicket(1)

    expect(store.revision).toBe(0)
  })
})

describe('toasts with Undo', () => {
  it('pause while hovered or focused, and the pending delete waits with them', async () => {
    vi.useFakeTimers()
    const store = useTicketsStore()
    const toasts = useToastStore()
    store.upsert(makeTicket({ id: 3 }))
    const del = vi.spyOn(ticketsApi, 'delete').mockResolvedValue(undefined)

    store.deleteTicket(3)
    const id = toasts.toasts.at(-1)!.id
    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS - 1000)
    toasts.pause(id) // pointer
    toasts.pause(id) // focus
    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS * 3)
    toasts.resume(id)
    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS)
    expect(del).not.toHaveBeenCalled()
    expect(toasts.toasts.map((t) => t.id)).toContain(id)

    toasts.resume(id)
    await vi.advanceTimersByTimeAsync(1000)
    expect(del).toHaveBeenCalledWith(3, { keepalive: false })
    expect(toasts.toasts.map((t) => t.id)).not.toContain(id)
  })

  it('dismissing the message ends the Undo window and sends the delete', async () => {
    const store = useTicketsStore()
    const toasts = useToastStore()
    store.upsert(makeTicket({ id: 3 }))
    const del = vi.spyOn(ticketsApi, 'delete').mockResolvedValue(undefined)

    store.deleteTicket(3)
    toasts.dismiss(toasts.toasts.at(-1)!.id)

    expect(del).toHaveBeenCalledOnce()
    // Still hidden while the DELETE is on its way, so it doesn't flash back on the board meanwhile.
    expect(store.isPendingDelete(3)).toBe(true)
    await vi.waitFor(() => expect(store.isPendingDelete(3)).toBe(false))
    expect(store.byId[3]).toBeUndefined()
  })
})

describe('dashboard figures', () => {
  it('reload when the page asks again and they are no longer fresh', async () => {
    vi.useFakeTimers()
    const summary = { byStatus: { open: 1, inProgress: 0, resolved: 0, closed: 0 }, total: 1, unreviewed: 0, overdue: 0, highOpen: 0, unassignedOpen: 0, workload: [] } as DashboardSummary
    const api = vi.spyOn(dashboardApi, 'summary').mockResolvedValue(summary)
    const dashboard = useDashboardStore()
    useProjectsStore().setCurrent('SUP')
    await vi.advanceTimersByTimeAsync(0)
    expect(api).toHaveBeenCalledTimes(1)

    dashboard.ensureLoaded()
    expect(api).toHaveBeenCalledTimes(1) // just loaded

    await vi.advanceTimersByTimeAsync(60_000)
    dashboard.ensureLoaded()
    expect(api).toHaveBeenCalledTimes(2)
  })
})

describe('ticket detail', () => {
  it('says the ticket is gone, instead of an empty panel, when its delete goes through while it is shown', async () => {
    const tickets = useTicketsStore()
    tickets.upsert(makeTicket({ id: 8 }))
    vi.spyOn(ticketsApi, 'get').mockResolvedValue(makeTicket({ id: 8 }))
    vi.spyOn(ticketsApi, 'activity').mockResolvedValue([])
    const scope = effectScope()
    const detail = scope.run(() => useTicketDetail(() => 8))!
    await vi.waitFor(() => expect(detail.state.value).toBe('ready'))

    tickets.forget(8)
    await nextTick()

    expect(detail.state.value).toBe('not-found')
    scope.stop()
  })

  it('treats a ticket waiting out its delete Undo window as gone', () => {
    const tickets = useTicketsStore()
    tickets.upsert(makeTicket({ id: 8 }))
    tickets.deleteTicket(8)
    const get = vi.spyOn(ticketsApi, 'get')
    vi.spyOn(ticketsApi, 'activity').mockResolvedValue([])
    const scope = effectScope()
    const detail = scope.run(() => useTicketDetail(() => 8))!

    expect(detail.state.value).toBe('not-found')
    expect(get).not.toHaveBeenCalled()
    scope.stop()
  })
})

describe('second review round', () => {
  it('keeps a copy with a later updatedAt over one of the same version (comments and files keep the version)', () => {
    const tickets = useTicketsStore()
    tickets.upsert(makeTicket({ id: 9, version: 3, updatedAt: '2026-12-05T10:05:00Z', isUnreviewed: false, attachmentCount: 1 }))

    // A list or board response read before the comment or upload landed.
    expect(tickets.upsert(makeTicket({ id: 9, version: 3, updatedAt: '2026-12-05T10:00:00Z', isUnreviewed: true }))).toBe(false)
    expect(tickets.byId[9]).toMatchObject({ isUnreviewed: false, attachmentCount: 1 })

    expect(tickets.upsert(makeTicket({ id: 9, version: 3, updatedAt: '2026-12-05T10:06:00Z', attachmentCount: 2 }))).toBe(true)
    expect(tickets.byId[9]!.attachmentCount).toBe(2)
  })

  it('board: ?assignee=None keeps the unassigned cards when the columns reconcile', async () => {
    const board = await loadedBoard({ Open: [sprintTicket(1, 'Open'), sprintTicket(2, 'Open')] }, { ...NO_FILTERS, assignee: 'None' })
    expect(visible(board, 'Open')).toEqual([1, 2])

    useTicketsStore().notifyChanged()
    await nextTick()

    expect(visible(board, 'Open')).toEqual([1, 2])
    expect(board.columns.Open.total).toBe(2)
  })

  it('a first comment tells the dependent views once, not twice', async () => {
    const tickets = useTicketsStore()
    tickets.upsert(makeTicket({ id: 8 }))
    vi.spyOn(ticketsApi, 'get').mockResolvedValue(makeTicket({ id: 8 }))
    vi.spyOn(ticketsApi, 'activity').mockResolvedValue([])
    const scope = effectScope()
    const detail = scope.run(() => useTicketDetail(() => 8))!
    await vi.waitFor(() => expect(detail.state.value).toBe('ready'))
    const before = tickets.revision

    vi.spyOn(ticketsApi, 'addComment').mockResolvedValue({ id: 1, author: 'Support', text: 'Hi', createdAt: '2026-12-05T10:00:00Z' } as never)
    vi.mocked(ticketsApi.get).mockResolvedValue(
      makeTicket({ id: 8, isUnreviewed: false, firstResponseAt: '2026-12-05T10:00:00Z', updatedAt: '2026-12-05T10:00:00Z' }),
    )
    await detail.addComment('Hi')
    await vi.waitFor(() => expect(tickets.byId[8]!.isUnreviewed).toBe(false))

    expect(tickets.revision).toBe(before + 1)
    scope.stop()
  })

  it('ticket detail: Undo of the delete brings back a ticket opened during its Undo window', async () => {
    const tickets = useTicketsStore()
    tickets.upsert(makeTicket({ id: 8 }))
    tickets.deleteTicket(8)
    const get = vi.spyOn(ticketsApi, 'get').mockResolvedValue(makeTicket({ id: 8 }))
    vi.spyOn(ticketsApi, 'activity').mockResolvedValue([])
    const scope = effectScope()
    const detail = scope.run(() => useTicketDetail(() => 8))!
    expect(detail.state.value).toBe('not-found')

    tickets.undoDelete(8)
    await vi.waitFor(() => expect(detail.state.value).toBe('ready'))
    expect(get).toHaveBeenCalledOnce()
    scope.stop()
  })

  it('ticket detail: a delete that goes through stays not found, without asking the server again', async () => {
    const tickets = useTicketsStore()
    tickets.upsert(makeTicket({ id: 8 }))
    tickets.deleteTicket(8)
    const get = vi.spyOn(ticketsApi, 'get')
    vi.spyOn(ticketsApi, 'activity').mockResolvedValue([])
    vi.spyOn(ticketsApi, 'delete').mockResolvedValue(undefined)
    const scope = effectScope()
    const detail = scope.run(() => useTicketDetail(() => 8))!

    await tickets.flushPendingDeletes()
    await nextTick()

    expect(detail.state.value).toBe('not-found')
    expect(get).not.toHaveBeenCalled()
    scope.stop()
  })
})
