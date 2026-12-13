import { defineStore } from 'pinia'
import { computed, readonly, ref, shallowRef, watch } from 'vue'
import { ApiError, isAbortError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import { toApiError, useTicketsStore, type UpdateResult } from '@/stores/tickets'
import { apiProjectKey, isAllProjects } from '@/types/project'
import { useToastStore } from '@/stores/toasts'
import type { PagedResult } from '@/types/ticket'
import { TICKET_STATUSES, type Ticket, type TicketPriority, type TicketStatus, type TicketType } from '@/types/ticket'
import { mergePage, nextPage, putId, takeId } from '@/utils/idList'
import { STATUS_LABELS } from '@/utils/labels'

export const COLUMN_PAGE_SIZE = 50

export interface BoardFilters {
  search: string
  priority: readonly TicketPriority[]
  type: readonly TicketType[]
  /** Only tickets that carry this label. */
  label: string | null
  /** A team member's name, 'none' for unassigned, or null for everyone. */
  assignee: string | null
}

export interface BoardColumn {
  ids: number[]
  /** Tickets of the project in this status that match the filters, loaded or not. */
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
 * The board of a project: the ticket ids in each status column. Tickets themselves live in the
 * tickets store, so the board, the list and the detail page always agree.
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
  const filters = shallowRef<BoardFilters>({ search: '', priority: [], type: [], label: null, assignee: null })

  let controller: AbortController | undefined
  let latestRequest = 0

  const loaded = computed(() => TICKET_STATUSES.every((s) => columns.value[s].status === 'ready' || columns.value[s].status === 'error'))
  const firstLoad = computed(() => TICKET_STATUSES.some((s) => columns.value[s].status === 'loading' && columns.value[s].ids.length === 0))
  const totalCards = computed(() => TICKET_STATUSES.reduce((sum, s) => sum + columns.value[s].total, 0))

  function cardsIn(status: TicketStatus): Ticket[] {
    return columns.value[status].ids.map((id) => tickets.byId[id]).filter((t): t is Ticket => !!t && !tickets.isPendingDelete(t.id))
  }

  // ---------------------------------------------------------------- loading

  function request(status: TicketStatus, page: number, signal?: AbortSignal) {
    return ticketsApi.list(
      {
        project: apiProjectKey(projectKey.value),
        status: [status],
        priority: filters.value.priority,
        type: filters.value.type,
        label: filters.value.label,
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
      if (ticket && columns.value[ticket.status].status === 'ready') put(ticket.status, id)
    }
  }

  /**
   * Loads the four columns in parallel. A newer call cancels an older one, so fast typing in the
   * search box never shows stale cards. One column failing does not hide the others.
   */
  async function load(project: string, next: BoardFilters) {
    controller?.abort()
    const current = new AbortController()
    controller = current
    const requestId = ++latestRequest

    if (projectKey.value !== project) {
      columns.value = emptyColumns()
      if (!isAllProjects(project)) tickets.pruneOtherProjects(project)
    }
    projectKey.value = project
    filters.value = next
    // What follows comes from the server, which counts the tickets created so far.
    tickets.forgetCreated()

    const strays = await Promise.all(TICKET_STATUSES.map((status) => loadColumn(status, requestId, current.signal)))
    if (requestId === latestRequest) placeStrays(strays.flat())
  }

  /** Reloads with the same project and filters (Refresh, Try again). */
  function reload(): Promise<void> {
    return projectKey.value ? load(projectKey.value, filters.value) : Promise.resolve()
  }

  async function retryColumn(status: TicketStatus) {
    const current = (controller ??= new AbortController())
    placeStrays(await loadColumn(status, latestRequest, current.signal))
  }

  /** Puts into a column what a server page holds and the column lacks. Returns how many cards that added. */
  function addPage(status: TicketStatus, page: PagedResult<Ticket>): number {
    page.items.forEach(tickets.upsert)
    const column = columns.value[status]
    const here = page.items.filter((t) => tickets.byId[t.id]?.status === status).map((t) => t.id)
    const merged = mergePage(column.ids, here)
    const added = merged.length - column.ids.length
    column.ids = merged
    return added
  }

  async function loadMore(status: TicketStatus) {
    const column = columns.value[status]
    if (column.status !== 'ready' || column.loadingMore || column.ids.length >= column.total) return
    const requestId = latestRequest
    const next = nextPage(column.ids.length, COLUMN_PAGE_SIZE)
    column.loadingMore = true
    try {
      const page = await request(status, next)
      if (requestId !== latestRequest) return
      let added = addPage(status, page)
      columns.value[status].total = page.totalCount
      columns.value[status].page = Math.max(columns.value[status].page, next)
      // Nothing new there, yet the server has more: a ticket that arrived higher up has shifted its pages.
      for (let number = 1; !added && columns.value[status].ids.length < page.totalCount && number < next; number++) {
        const earlier = await request(status, number)
        if (requestId !== latestRequest) return
        added = addPage(status, earlier)
      }
    } catch {
      toasts.error("Couldn't load more tickets. Try Show more again.")
    } finally {
      column.loadingMore = false
    }
  }

  /** How many cards missing from a refresh are looked up one by one; more than this wait for the next refresh. */
  const MAX_LOOKUPS = 20

  /**
   * Re-reads the cards already on the board without reordering them, so response times and changes
   * made by others show while the board stays open; cards whose status changed then switch column.
   * A card its column no longer lists has moved, been sorted past the loaded pages or been deleted by
   * someone else: it is looked up once, so a deleted one is forgotten and leaves the board.
   */
  async function refreshCards() {
    if (!projectKey.value || !loaded.value) return
    const requestId = latestRequest
    const unlisted: number[] = []
    const totals = new Map<TicketStatus, number>()
    await Promise.all(
      TICKET_STATUSES.map(async (status) => {
        const column = columns.value[status]
        if (column.status !== 'ready') return
        const listed = new Set<number>()
        const pages = Math.max(1, Math.ceil(column.ids.length / COLUMN_PAGE_SIZE))
        for (let page = 1; page <= pages; page++) {
          try {
            const result = await request(status, page)
            if (requestId !== latestRequest) return
            // A ticket someone else created shows up here; a column showing all its cards gets it from reconcile.
            addPage(status, result)
            totals.set(status, result.totalCount)
            result.items.forEach((t) => listed.add(t.id))
          } catch {
            return // the next refresh tries again
          }
        }
        unlisted.push(...column.ids.filter((id) => !listed.has(id)))
      }),
    )
    if (requestId !== latestRequest) return
    await lookUp(unlisted)
    if (requestId !== latestRequest) return
    reconcile()
    // The server's count, so a card below a full column is offered by Show more. Not while a move is on its way:
    // the server counts the card where it was.
    if (TICKET_STATUSES.some((status) => columns.value[status].ids.some((id) => tickets.isSaving(id)))) return
    for (const [status, total] of totals) columns.value[status].total = Math.max(total, columns.value[status].ids.length)
  }

  /** Reads cards the lists did not return. A card that is gone is forgotten; one that moved arrives with its new place. */
  async function lookUp(ids: number[]) {
    const candidates = ids.filter((id) => !tickets.isSaving(id) && !tickets.isPendingDelete(id)).slice(0, MAX_LOOKUPS)
    let forgotten = false
    await Promise.all(
      candidates.map(async (id) => {
        try {
          await tickets.fetchTicket(id)
        } catch (e) {
          if (toApiError(e).isNotFound) {
            tickets.forget(id)
            forgotten = true
          }
        }
      }),
    )
    if (forgotten) tickets.notifyChanged()
  }

  function clear() {
    controller?.abort()
    controller = undefined
    latestRequest++
    columns.value = emptyColumns()
    projectKey.value = null
  }

  // ---------------------------------------------------------------- moving

  const take = (status: TicketStatus, id: number) => takeId(columns.value[status], id)
  const put = (status: TicketStatus, id: number, index?: number) => putId(columns.value[status], id, index)

  /**
   * Turns a position among the cards on screen into one in `ids`, which still holds cards hidden during
   * their delete Undo window; without this a drop lands above the line it was aimed at.
   */
  function idsIndex(status: TicketStatus, index: number | undefined, id: number): number | undefined {
    if (index === undefined) return undefined
    const anchor = cardsIn(status)
      .map((t) => t.id)
      .filter((other) => other !== id)[index]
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

  /** `isUndo`: this move takes back the manager's last one, which the server may then cancel instead of recording. */
  async function moveTo(id: number, to: TicketStatus, index: number | undefined, undoable: boolean, isUndo = false): Promise<UpdateResult> {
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
        undo: isUndo,
      },
    )

    if (!result.ok) {
      take(to, id)
      // A ticket that no longer exists has already been forgotten by the tickets store. One that someone else moved
      // meanwhile goes to the column the server holds it in.
      const stored = tickets.byId[id]?.status
      if (stored) put(stored, id, stored === from ? fromIndex : 0)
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
    await moveTo(id, from, fromIndex, false, true)
  }

  // ---------------------------------------------------------------- staying in step

  /** `knownSearchMatch`: the card was on the board already, so it matched the search when it was loaded. */
  function matchesFilters(ticket: Ticket, knownSearchMatch = false): boolean {
    const f = filters.value
    if (f.search.trim() && !knownSearchMatch) return false // can't judge a text match here; a reload will place it
    if (f.priority.length && !f.priority.includes(ticket.priority)) return false
    if (f.type.length && !f.type.includes(ticket.type)) return false
    if (f.label && !ticket.labels.includes(f.label)) return false
    // The API reads the unassigned keyword in any case (?assignee=None from a typed URL works too).
    if (f.assignee?.toLowerCase() === 'none') return ticket.assignee === null
    return !f.assignee || ticket.assignee === f.assignee
  }

  /**
   * Makes the columns agree with the tickets store after a change made somewhere else (detail page,
   * list, create, delete): cards whose status changed switch column, deleted ones go, and new tickets
   * of the project appear. For the board's own moves this is a no-op.
   * Cards hidden during their delete Undo window keep their place, so Undo can show them again.
   */
  function reconcile() {
    if (!projectKey.value || !loaded.value) return
    const onBoard = (t: Ticket | undefined): t is Ticket => !!t && (isAllProjects(projectKey.value) || t.projectKey === projectKey.value)
    const placed = new Set<number>()
    const moved: Ticket[] = []

    for (const status of TICKET_STATUSES) {
      const column = columns.value[status]
      if (column.status !== 'ready') continue
      const kept = column.ids.filter((id) => {
        const ticket = tickets.byId[id]
        if (!onBoard(ticket) || !matchesFilters(ticket, true)) return false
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
      if (placed.has(ticket.id) || !onBoard(ticket) || tickets.isPendingDelete(ticket.id)) continue
      if (!matchesFilters(ticket)) continue
      const column = columns.value[ticket.status]
      // A column showing only its first page can't tell a new ticket from one further down; leave those to a reload.
      // One the manager has just created is new for certain, and they expect to see it.
      if (column.status === 'ready' && (column.ids.length >= column.total || tickets.takeCreated(ticket.id))) {
        put(ticket.status, ticket.id)
      }
    }
  }

  watch(() => tickets.revision, reconcile)

  return {
    columns: readonly(columns),
    projectKey: readonly(projectKey),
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
