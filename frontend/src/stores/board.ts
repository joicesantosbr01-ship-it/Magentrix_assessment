import { defineStore } from 'pinia'
import { computed, readonly, ref, shallowRef, watch } from 'vue'
import { ApiError, isAbortError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import { toApiError, useTicketsStore, type UpdateResult } from '@/stores/tickets'
import { useToastStore } from '@/stores/toasts'
import { TICKET_STATUSES, type Ticket, type TicketPriority, type TicketStatus } from '@/types/ticket'
import { STATUS_LABELS } from '@/utils/labels'

export const COLUMN_PAGE_SIZE = 50

export interface BoardFilters {
  search: string
  priority: readonly TicketPriority[]
  /** A team member's name, 'none' for unassigned, or null for everyone. */
  assignee: string | null
}

export interface BoardColumn {
  ids: number[]
  /** Tickets of the active sprint in this status that match the filters, loaded or not. */
  total: number
  status: 'idle' | 'loading' | 'ready' | 'error'
  page: number
  error: ApiError | null
  /** A Show more request is on its way; a second click waits for it. */
  loadingMore: boolean
}

function emptyColumn(): BoardColumn {
  return { ids: [], total: 0, status: 'idle', page: 0, error: null, loadingMore: false }
}

function emptyColumns(): Record<TicketStatus, BoardColumn> {
  return { Open: emptyColumn(), InProgress: emptyColumn(), Resolved: emptyColumn(), Closed: emptyColumn() }
}

/**
 * The board of a project's active sprint: the ticket ids in each status column. Tickets themselves
 * live in the tickets store, so the board, the backlog and the detail page always agree.
 *
 * A move is shown at once and saved through `tickets.updateTicket`, which carries the ticket's
 * version, restores the fields and tells the manager why if the save fails; this store then puts the
 * card back in its column and position.
 */
export const useBoardStore = defineStore('board', () => {
  const tickets = useTicketsStore()
  const toasts = useToastStore()

  const columns = ref<Record<TicketStatus, BoardColumn>>(emptyColumns())
  const projectKey = shallowRef<string | null>(null)
  const sprintId = shallowRef<number | null>(null)
  const filters = shallowRef<BoardFilters>({ search: '', priority: [], assignee: null })

  let controller: AbortController | undefined
  let latestRequest = 0

  const loaded = computed(() => TICKET_STATUSES.every((s) => columns.value[s].status === 'ready' || columns.value[s].status === 'error'))
  const firstLoad = computed(() => TICKET_STATUSES.some((s) => columns.value[s].status === 'loading' && columns.value[s].ids.length === 0))
  const totalCards = computed(() => TICKET_STATUSES.reduce((sum, s) => sum + columns.value[s].total, 0))

  function cardsIn(status: TicketStatus): Ticket[] {
    return columns.value[status]
      .ids.map((id) => tickets.byId[id])
      .filter((t): t is Ticket => !!t && !tickets.isPendingDelete(t.id))
  }

  // ---------------------------------------------------------------- loading

  function request(status: TicketStatus, page: number, signal?: AbortSignal) {
    return ticketsApi.list(
      {
        project: projectKey.value,
        sprint: 'active',
        status: [status],
        priority: filters.value.priority,
        assignee: filters.value.assignee,
        search: filters.value.search,
        sortBy: 'Urgency',
        page,
        pageSize: COLUMN_PAGE_SIZE,
      },
      { signal },
    )
  }

  /**
   * Loads a column's first page. Returns the cards the server listed here whose newer copy in the store
   * (a move saved after this page was read) has another status, so the caller can place them by that.
   */
  async function loadColumn(status: TicketStatus, requestId: number, signal: AbortSignal): Promise<number[]> {
    const column = columns.value[status]
    if (column.ids.length === 0) column.status = 'loading'
    column.error = null
    try {
      const page = await request(status, 1, signal)
      if (requestId !== latestRequest) return []
      page.items.forEach(tickets.upsert)
      const here = page.items.filter((t) => tickets.byId[t.id]?.status === status).map((t) => t.id)
      const strays = page.items.map((t) => t.id).filter((id) => !here.includes(id))
      columns.value[status] = { ...emptyColumn(), ids: here, total: page.totalCount - strays.length, status: 'ready', page: 1 }
      return strays
    } catch (e) {
      if (requestId !== latestRequest || isAbortError(e)) return []
      columns.value[status] = { ...emptyColumn(), status: 'error', error: toApiError(e) }
      return []
    }
  }

  function placeStrays(ids: number[]) {
    for (const id of ids) {
      const ticket = tickets.byId[id]
      if (ticket && ticket.sprintId === sprintId.value && columns.value[ticket.status].status === 'ready') put(ticket.status, id)
    }
  }

  /**
   * Loads the four columns in parallel. A newer call cancels an older one, so fast typing in the
   * search box never shows stale cards. One column failing does not hide the others.
   */
  async function load(project: string, sprint: number, next: BoardFilters) {
    controller?.abort()
    const current = new AbortController()
    controller = current
    const requestId = ++latestRequest

    if (projectKey.value !== project || sprintId.value !== sprint) columns.value = emptyColumns()
    projectKey.value = project
    sprintId.value = sprint
    filters.value = next

    const strays = await Promise.all(TICKET_STATUSES.map((status) => loadColumn(status, requestId, current.signal)))
    if (requestId === latestRequest) placeStrays(strays.flat())
  }

  /** Reloads with the same project, sprint and filters (Refresh, Try again). */
  function reload(): Promise<void> {
    return projectKey.value && sprintId.value !== null ? load(projectKey.value, sprintId.value, filters.value) : Promise.resolve()
  }

  async function retryColumn(status: TicketStatus) {
    const current = (controller ??= new AbortController())
    placeStrays(await loadColumn(status, latestRequest, current.signal))
  }

  async function loadMore(status: TicketStatus) {
    const column = columns.value[status]
    if (column.status !== 'ready' || column.loadingMore || column.ids.length >= column.total) return
    const requestId = latestRequest
    // The page holding the first card not yet shown, counted from what the column holds: a card moved
    // out since the last page shifts the server's pages by one, and a page counter would skip a ticket.
    const pageNumber = Math.floor(column.ids.length / COLUMN_PAGE_SIZE) + 1
    column.loadingMore = true
    try {
      const page = await request(status, pageNumber)
      if (requestId !== latestRequest) return
      page.items.forEach(tickets.upsert)
      const target = columns.value[status]
      const fresh = page.items.filter((t) => !target.ids.includes(t.id) && tickets.byId[t.id]?.status === status).map((t) => t.id)
      target.ids = [...target.ids, ...fresh]
      target.total = page.totalCount
      target.page = Math.max(target.page, pageNumber)
    } catch {
      // The column keeps what it has; Show more stays available to try again.
    } finally {
      column.loadingMore = false
    }
  }

  /**
   * Re-reads the cards already on the board without reordering them, so response times and changes
   * made by others show while the board stays open; cards whose status changed then switch column.
   */
  async function refreshCards() {
    if (!projectKey.value || sprintId.value === null || !loaded.value) return
    const requestId = latestRequest
    await Promise.all(
      TICKET_STATUSES.map(async (status) => {
        const column = columns.value[status]
        if (column.status !== 'ready') return
        const pages = Math.max(1, Math.ceil(column.ids.length / COLUMN_PAGE_SIZE))
        for (let page = 1; page <= pages; page++) {
          try {
            const result = await request(status, page)
            if (requestId !== latestRequest) return
            result.items.forEach(tickets.upsert)
          } catch {
            return // the next refresh tries again
          }
        }
      }),
    )
    if (requestId === latestRequest) reconcile()
  }

  function clear() {
    controller?.abort()
    controller = undefined
    latestRequest++
    columns.value = emptyColumns()
    projectKey.value = null
    sprintId.value = null
  }

  // ---------------------------------------------------------------- moving

  function take(status: TicketStatus, id: number): number {
    const column = columns.value[status]
    const index = column.ids.indexOf(id)
    if (index >= 0) {
      column.ids.splice(index, 1)
      column.total = Math.max(0, column.total - 1)
    }
    return index
  }

  function put(status: TicketStatus, id: number, index?: number) {
    const column = columns.value[status]
    if (column.ids.includes(id)) return
    column.ids.splice(index === undefined || index < 0 ? 0 : Math.min(index, column.ids.length), 0, id)
    column.total++
  }

  /**
   * Turns a position among the cards on screen into one in `ids`, which still holds cards hidden during
   * their delete Undo window; without this a drop lands above the line it was aimed at.
   */
  function idsIndex(status: TicketStatus, index: number | undefined, id: number): number | undefined {
    if (index === undefined) return undefined
    const anchor = cardsIn(status).map((t) => t.id).filter((other) => other !== id)[index]
    const ids = columns.value[status].ids.filter((other) => other !== id)
    return anchor === undefined ? ids.length : ids.indexOf(anchor)
  }

  /**
   * Moves a card to `to` at `index` among the cards shown (top when left out). Dropping in the same
   * column only reorders: nothing is sent, because card order is not saved.
   */
  function move(id: number, to: TicketStatus, index?: number, options: { undoable?: boolean } = {}): Promise<UpdateResult> {
    return moveTo(id, to, idsIndex(to, index, id), options.undoable !== false)
  }

  async function moveTo(id: number, to: TicketStatus, index: number | undefined, undoable: boolean): Promise<UpdateResult> {
    const ticket = tickets.byId[id]
    if (!ticket) return { ok: false, error: new ApiError(404, 'Ticket not found') }
    if (tickets.isSaving(id)) return { ok: false, error: new ApiError(409, 'A change to this ticket is still saving.') }

    // The column the card is in, which can lag behind the ticket after a reload that found it changed.
    const from = TICKET_STATUSES.find((s) => columns.value[s].ids.includes(id)) ?? ticket.status
    if (from === to) {
      const column = columns.value[to]
      const at = column.ids.indexOf(id)
      if (at >= 0 && index !== undefined) {
        column.ids.splice(at, 1)
        column.ids.splice(Math.min(index, column.ids.length), 0, id)
      }
      return { ok: true, ticket }
    }

    const fromIndex = take(from, id)
    put(to, id, index)

    const result = await tickets.updateTicket(
      id,
      { status: to },
      {
        successMessage: `${ticket.key} moved to ${STATUS_LABELS[to]}`,
        action: undoable ? { label: 'Undo', run: () => void undoMove(id, ticket.key, to, from, fromIndex) } : undefined,
      },
    )

    if (!result.ok) {
      take(to, id)
      // A ticket that no longer exists has already been forgotten by the tickets store.
      if (tickets.byId[id]) put(from, id, fromIndex)
    }
    return result
  }

  /** Undo of a move: says why when it can't happen, instead of doing nothing. */
  async function undoMove(id: number, key: string, to: TicketStatus, from: TicketStatus, fromIndex: number) {
    const ticket = tickets.byId[id]
    if (!ticket) return
    if (tickets.isSaving(id)) {
      toasts.warning(`${key} is still saving, so the move wasn't undone yet.`, {
        action: { label: 'Undo', run: () => void undoMove(id, key, to, from, fromIndex) },
      })
      return
    }
    // Undoing now would throw away the later change.
    if (ticket.status !== to) {
      toasts.warning(`${key} has changed since, so the move wasn't undone.`)
      return
    }
    await moveTo(id, from, fromIndex, false)
  }

  // ---------------------------------------------------------------- staying in step

  /** `knownSearchMatch`: the card was on the board already, so it matched the search when it was loaded. */
  function matchesFilters(ticket: Ticket, knownSearchMatch = false): boolean {
    const f = filters.value
    if (f.search.trim() && !knownSearchMatch) return false // can't judge a text match here; a reload will place it
    if (f.priority.length && !f.priority.includes(ticket.priority)) return false
    // The API reads the unassigned keyword in any case (?assignee=None from a typed URL works too).
    if (f.assignee?.toLowerCase() === 'none') return ticket.assignee === null
    return !f.assignee || ticket.assignee === f.assignee
  }

  /**
   * Makes the columns agree with the tickets store after a change made somewhere else (detail page,
   * backlog, create, delete): cards whose status changed switch column, cards that left the sprint or
   * were deleted go, and tickets newly in the sprint appear. For the board's own moves this is a no-op.
   * Cards hidden during their delete Undo window keep their place, so Undo can show them again.
   */
  function reconcile() {
    if (!projectKey.value || sprintId.value === null || !loaded.value) return
    const inSprint = (t: Ticket | undefined): t is Ticket => !!t && t.sprintId === sprintId.value
    const placed = new Set<number>()
    const moved: Ticket[] = []

    for (const status of TICKET_STATUSES) {
      const column = columns.value[status]
      if (column.status !== 'ready') continue
      const kept = column.ids.filter((id) => {
        const ticket = tickets.byId[id]
        if (!inSprint(ticket) || !matchesFilters(ticket, true)) return false
        if (ticket.status !== status) moved.push(ticket)
        return ticket.status === status
      })
      column.total = Math.max(0, column.total - (column.ids.length - kept.length))
      column.ids = kept
      kept.forEach((id) => placed.add(id))
    }

    for (const ticket of moved) {
      if (placed.has(ticket.id) || columns.value[ticket.status].status !== 'ready') continue
      put(ticket.status, ticket.id)
      placed.add(ticket.id)
    }

    for (const ticket of Object.values(tickets.byId)) {
      if (placed.has(ticket.id) || !inSprint(ticket) || tickets.isPendingDelete(ticket.id)) continue
      if (ticket.projectKey !== projectKey.value || !matchesFilters(ticket)) continue
      const column = columns.value[ticket.status]
      // A column showing only its first page can't tell a new ticket from one further down; leave those to a reload.
      if (column.status === 'ready' && column.ids.length >= column.total) put(ticket.status, ticket.id)
    }
  }

  watch(() => tickets.revision, reconcile)

  return {
    columns: readonly(columns),
    projectKey: readonly(projectKey),
    sprintId: readonly(sprintId),
    filters: readonly(filters),
    loaded,
    firstLoad,
    totalCards,
    cardsIn,
    load,
    reload,
    retryColumn,
    loadMore,
    refreshCards,
    clear,
    move,
    reconcile,
  }
})
