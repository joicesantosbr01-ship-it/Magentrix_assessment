import { defineStore } from 'pinia'
import { computed, readonly, ref, shallowRef, watch } from 'vue'
import { ApiError, isAbortError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import { toApiError, useTicketsStore, type UpdateResult } from '@/stores/tickets'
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
}

function emptyColumn(): BoardColumn {
  return { ids: [], total: 0, status: 'idle', page: 0, error: null }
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

  async function loadColumn(status: TicketStatus, requestId: number, signal: AbortSignal) {
    const column = columns.value[status]
    if (column.ids.length === 0) column.status = 'loading'
    column.error = null
    try {
      const page = await request(status, 1, signal)
      if (requestId !== latestRequest) return
      page.items.forEach(tickets.upsert)
      columns.value[status] = { ids: page.items.map((t) => t.id), total: page.totalCount, status: 'ready', page: 1, error: null }
    } catch (e) {
      if (requestId !== latestRequest || isAbortError(e)) return
      columns.value[status] = { ...emptyColumn(), status: 'error', error: toApiError(e) }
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

    await Promise.all(TICKET_STATUSES.map((status) => loadColumn(status, requestId, current.signal)))
  }

  /** Reloads with the same project, sprint and filters (Refresh, Try again). */
  function reload(): Promise<void> {
    return projectKey.value && sprintId.value !== null ? load(projectKey.value, sprintId.value, filters.value) : Promise.resolve()
  }

  async function retryColumn(status: TicketStatus) {
    const current = (controller ??= new AbortController())
    await loadColumn(status, latestRequest, current.signal)
  }

  async function loadMore(status: TicketStatus) {
    const column = columns.value[status]
    if (column.status !== 'ready' || column.ids.length >= column.total) return
    const requestId = latestRequest
    try {
      const page = await request(status, column.page + 1)
      if (requestId !== latestRequest) return
      page.items.forEach(tickets.upsert)
      const target = columns.value[status]
      target.ids = [...target.ids, ...page.items.map((t) => t.id).filter((id) => !target.ids.includes(id))]
      target.total = page.totalCount
      target.page += 1
    } catch {
      // The column keeps what it has; Show more stays available to try again.
    }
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
   * Moves a card to `to` at `index` (top when left out). Dropping in the same column only reorders:
   * nothing is sent, because card order is not saved.
   */
  async function move(id: number, to: TicketStatus, index?: number, options: { undoable?: boolean } = {}): Promise<UpdateResult> {
    const ticket = tickets.byId[id]
    if (!ticket) return { ok: false, error: new ApiError(404, 'Ticket not found') }
    if (tickets.isSaving(id)) return { ok: false, error: new ApiError(409, 'A change to this ticket is still saving.') }

    const from = ticket.status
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
        action: options.undoable === false ? undefined : { label: 'Undo', run: () => void move(id, from, fromIndex, { undoable: false }) },
      },
    )

    if (!result.ok) {
      take(to, id)
      // A ticket that no longer exists has already been forgotten by the tickets store.
      if (tickets.byId[id]) put(from, id, fromIndex)
    }
    return result
  }

  // ---------------------------------------------------------------- staying in step

  function matchesFilters(ticket: Ticket): boolean {
    const f = filters.value
    if (f.search.trim()) return false // can't judge a text match here; a reload will place it
    if (f.priority.length && !f.priority.includes(ticket.priority)) return false
    if (f.assignee === 'none') return ticket.assignee === null
    return !f.assignee || ticket.assignee === f.assignee
  }

  /**
   * Makes the columns agree with the tickets store after a change made somewhere else (detail page,
   * backlog, create, delete): cards whose status changed switch column, cards that left the sprint or
   * were deleted go, and tickets newly in the sprint appear. For the board's own moves this is a no-op.
   */
  function reconcile() {
    if (!projectKey.value || sprintId.value === null || !loaded.value) return
    const onBoard = (t: Ticket | undefined): t is Ticket => !!t && t.sprintId === sprintId.value && !tickets.isPendingDelete(t.id)
    const placed = new Set<number>()

    for (const status of TICKET_STATUSES) {
      const column = columns.value[status]
      if (column.status !== 'ready') continue
      const kept = column.ids.filter((id) => onBoard(tickets.byId[id]) && tickets.byId[id]!.status === status)
      column.total = Math.max(0, column.total - (column.ids.length - kept.length))
      column.ids = kept
      kept.forEach((id) => placed.add(id))
    }

    for (const ticket of Object.values(tickets.byId)) {
      if (placed.has(ticket.id) || !onBoard(ticket) || ticket.projectKey !== projectKey.value || !matchesFilters(ticket)) continue
      if (columns.value[ticket.status].status === 'ready') put(ticket.status, ticket.id)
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
    clear,
    move,
    reconcile,
  }
})
