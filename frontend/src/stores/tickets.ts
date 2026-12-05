import { defineStore } from 'pinia'
import { computed, readonly, ref, shallowRef } from 'vue'
import { ApiError, isAbortError } from '@/api/client'
import { ticketsApi, toSearchParams } from '@/api/tickets'
import { UNDO_WINDOW_MS } from '@/config'
import { useToastStore, type ToastAction } from '@/stores/toasts'
import type { CreateTicketInput, Ticket, TicketListQuery, UpdateTicketInput } from '@/types/ticket'

export type ListStatus = 'idle' | 'loading' | 'ready' | 'error'

export type UpdateResult = { ok: true; ticket: Ticket } | { ok: false; error: ApiError }

export interface UpdateOptions {
  successMessage?: string
  /** A button on the success message, e.g. Undo after a move. */
  action?: ToastAction
  /** Extra values to show while saving that the request itself doesn't carry (e.g. the new sprint's name). */
  optimistic?: Partial<Ticket>
}

/** Title the API gives a 409 caused by an out-of-date version (other 409s are rules, e.g. a completed sprint). */
const STALE_TITLE = 'This ticket was changed by someone else'

export function toApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError(0, 'Something went wrong. Please try again.')
}

interface PendingDelete {
  /** Where the ticket was in the list, so Undo puts it back in place. -1 if it wasn't listed. */
  index: number
  /** The list request it was removed from; if the page or filters changed since, Undo reloads instead. */
  listKey: string
  toastId: number
}

/** Fields that move the dashboard counts, the board columns or the sprint lists when they change. */
function movesCounts(before: Ticket, after: Ticket): boolean {
  return (
    before.status !== after.status ||
    before.sprintId !== after.sprintId ||
    before.priority !== after.priority ||
    before.assignee !== after.assignee ||
    before.isUnreviewed !== after.isUnreviewed ||
    before.responseState !== after.responseState
  )
}

/** `a` is a later copy of the ticket than `b`. */
function isNewer(a: Ticket, b: Ticket): boolean {
  if (a.version !== b.version) return a.version > b.version
  return Date.parse(a.updatedAt) > Date.parse(b.updatedAt)
}

/**
 * Tickets keyed by id, plus the ids of the page the dashboard list is showing.
 * Keeping one copy per ticket means an update from any screen shows everywhere at once.
 */
export const useTicketsStore = defineStore('tickets', () => {
  const toasts = useToastStore()

  const byId = ref<Record<number, Ticket>>({})
  const listIds = ref<number[]>([])
  const total = shallowRef(0)
  const status = shallowRef<ListStatus>('idle')
  const error = shallowRef<ApiError | null>(null)
  /** The query of the last list request, so Try again and refreshes ask for the same thing. */
  const lastQuery = shallowRef<TicketListQuery | null>(null)
  /** Ids with an update on its way to the server; their controls are disabled until it settles. */
  const savingIds = ref(new Set<number>())
  /** Goes up after every change the server confirmed, so dependent data (dashboard counts) can reload. */
  const revision = shallowRef(0)

  const list = computed(() => listIds.value.map((id) => byId.value[id]).filter((t): t is Ticket => !!t))
  const loading = computed(() => status.value === 'loading')

  let controller: AbortController | undefined
  let latestRequest = 0
  const pendingDeletes = new Map<number, PendingDelete>()
  /** The same ids, reactive, so the board and backlog hide a ticket during its Undo window too. */
  const pendingDeleteIds = ref(new Set<number>())

  /** "BILL-12" when the ticket is known, for messages. */
  function label(id: number): string {
    return byId.value[id]?.key ?? `Ticket #${id}`
  }

  /**
   * Stores a copy the server sent. A response read before a save landed (a list or board load still in
   * flight) carries an older version: it is ignored, or the next save would be refused as a conflict.
   * Comments and attachments don't bump the version but do move updatedAt, so for equal versions the
   * later updatedAt wins. While a save is on its way, its own result decides what the ticket looks like.
   */
  function upsert(ticket: Ticket): boolean {
    const current = byId.value[ticket.id]
    if (current && (isNewer(current, ticket) || savingIds.value.has(ticket.id))) return false
    byId.value[ticket.id] = ticket
    return true
  }

  /** Replaces the copy whatever its version (updateTicket's own optimistic copy, result and rollback). */
  function replace(ticket: Ticket) {
    byId.value[ticket.id] = ticket
  }

  function listKey(): string {
    return lastQuery.value ? toSearchParams(lastQuery.value).toString() : ''
  }

  function removeFromList(id: number): number {
    const index = listIds.value.indexOf(id)
    if (index >= 0) {
      listIds.value = listIds.value.filter((i) => i !== id)
      total.value = Math.max(0, total.value - 1)
    }
    return index
  }

  function forget(id: number) {
    removeFromList(id)
    delete byId.value[id]
  }

  // ---------------------------------------------------------------- reading

  /**
   * Loads a page of tickets. A newer call cancels an older one still in flight, and a response that
   * arrives after a newer request started is dropped, so typing fast never shows stale results.
   */
  async function fetchList(query: TicketListQuery, options: { quiet?: boolean } = {}) {
    controller?.abort()
    const current = new AbortController()
    controller = current
    const requestId = ++latestRequest
    // A quiet reload (after an edit, or as time passes) keeps the rows on screen without a busy state.
    const quiet = options.quiet && status.value === 'ready'

    lastQuery.value = query
    if (!quiet) status.value = 'loading'
    error.value = null

    try {
      const page = await ticketsApi.list(query, { signal: current.signal })
      if (requestId !== latestRequest) return
      page.items.forEach(upsert)
      // Tickets waiting out their Undo window stay hidden even though the server still has them.
      const visible = page.items.filter((t) => !pendingDeletes.has(t.id))
      listIds.value = visible.map((t) => t.id)
      total.value = page.totalCount - (page.items.length - visible.length)
      status.value = 'ready'
    } catch (e) {
      if (requestId !== latestRequest || isAbortError(e) || quiet) return
      error.value = toApiError(e)
      listIds.value = []
      total.value = 0
      status.value = 'error'
    } finally {
      if (controller === current) controller = undefined
    }
  }

  /** Empties the list when the project changes, so the previous project's rows never show under the new name. */
  function resetList() {
    controller?.abort()
    controller = undefined
    latestRequest++
    listIds.value = []
    total.value = 0
    status.value = 'idle'
    error.value = null
    lastQuery.value = null
  }

  /** Reloads the current page, e.g. after Try again or after a ticket was created or deleted. */
  function refresh(options: { quiet?: boolean } = {}) {
    return lastQuery.value ? fetchList(lastQuery.value, options) : Promise.resolve()
  }

  /**
   * Loads one ticket into the store (detail page, Reload after a conflict). If someone else changed
   * something the counts or the board depend on, dependent views are told, as after a local change.
   */
  async function fetchTicket(id: number, signal?: AbortSignal) {
    const ticket = await ticketsApi.get(id, { signal })
    const before = byId.value[id]
    if (upsert(ticket) && before && movesCounts(before, ticket)) revision.value++
    return ticket
  }

  // ---------------------------------------------------------------- creating

  /**
   * Saves a new ticket. The revision bump reloads whatever shows it (the list page reloads itself, so it
   * appears where the current sort puts it; a second reload here would only repeat that request).
   */
  async function createTicket(input: CreateTicketInput): Promise<UpdateResult> {
    try {
      const ticket = await ticketsApi.create(input)
      upsert(ticket)
      revision.value++
      return { ok: true, ticket }
    } catch (e) {
      return { ok: false, error: toApiError(e) }
    }
  }

  // ---------------------------------------------------------------- updating

  function reloadTicket(id: number) {
    const name = label(id)
    fetchTicket(id).catch((e) => {
      const err = toApiError(e)
      if (err.isNotFound) forget(id)
      toasts.error(err.isNotFound ? `${name} no longer exists.` : `Couldn't reload ${name}.`)
    })
  }

  /**
   * Shows the change at once, then saves it with the version the client last saw.
   * Success: the server copy (new version and timestamps) replaces the optimistic one.
   * Failure: the previous values come back and a toast says why; a 409 offers to reload.
   */
  async function updateTicket(
    id: number,
    changes: UpdateTicketInput,
    options: UpdateOptions = {},
  ): Promise<UpdateResult> {
    const before = byId.value[id]
    if (!before) return { ok: false, error: new ApiError(404, 'Ticket not found') }
    // One save per ticket at a time: a second change would carry a stale version and be refused.
    if (savingIds.value.has(id)) return { ok: false, error: new ApiError(409, 'A change to this ticket is still saving.') }

    const optimistic: Ticket = {
      ...before,
      ...changes,
      assignee: changes.assignee === undefined ? before.assignee : changes.assignee || null,
      type: changes.type ?? before.type,
      labels: changes.labels ?? before.labels,
      storyPoints: changes.storyPoints === undefined ? before.storyPoints : changes.storyPoints || null,
      sprintId: changes.sprintId === undefined ? before.sprintId : changes.sprintId || null,
      ...options.optimistic,
    }
    replace(optimistic)
    savingIds.value.add(id)

    try {
      const saved = await ticketsApi.update(id, changes, before.version)
      replace(saved)
      revision.value++
      toasts.success(options.successMessage ?? `${saved.key} updated`, { action: options.action })
      return { ok: true, ticket: saved }
    } catch (e) {
      const err = toApiError(e)
      if (err.isNotFound) {
        forget(id)
        toasts.error(`${before.key} no longer exists.`)
      } else {
        replace(before)
        if (err.isConflict && err.title === STALE_TITLE) {
          toasts.warning(`${before.key} was changed by someone else, so your change wasn't saved.`, {
            action: { label: 'Reload', run: () => reloadTicket(id) },
            timeout: 10_000,
          })
        } else if (err.isConflict || err.status === 400) {
          // A rule refused it (e.g. the sprint was completed meanwhile); the server's sentence says why.
          toasts.error(`Couldn't save ${before.key}: ${err.message}`)
        } else {
          toasts.error(`Couldn't update ${before.key}. Your change was undone.`)
        }
      }
      return { ok: false, error: err }
    } finally {
      savingIds.value.delete(id)
    }
  }

  // ---------------------------------------------------------------- deleting

  /** Puts an undeleted ticket back in the list: in place if the list still shows the same request, else by reloading it. */
  function restore(id: number, pending: PendingDelete) {
    if (pending.index < 0 || !byId.value[id] || listIds.value.includes(id)) return
    if (pending.listKey !== listKey()) {
      void refresh({ quiet: true })
      return
    }
    const ids = [...listIds.value]
    ids.splice(Math.min(pending.index, ids.length), 0, id)
    listIds.value = ids
    total.value++
  }

  async function sendDelete(id: number, keepalive = false) {
    const pending = pendingDeletes.get(id)
    if (!pending) return
    pendingDeletes.delete(id)
    toasts.dismiss(pending.toastId)

    // The ticket stays hidden (pendingDeleteIds) until the server answers, so it doesn't flash back meanwhile.
    try {
      // Started before the first await, so on pagehide the keepalive request is out before the page goes.
      await ticketsApi.delete(id, { keepalive })
    } catch (e) {
      const err = toApiError(e)
      if (!err.isNotFound) {
        pendingDeleteIds.value.delete(id)
        restore(id, pending)
        toasts.error(`Couldn't delete ${label(id)}. It has been restored.`)
        return
      }
      // Already gone on the server: that is the outcome we wanted.
    }
    delete byId.value[id]
    pendingDeleteIds.value.delete(id)
    // The list page reloads on the bump, pulling the next ticket up into the page.
    revision.value++
  }

  /**
   * Hides the ticket and offers Undo while its message is on screen (the countdown pauses while the
   * pointer or focus is on it). The DELETE is sent when the message goes, or at once when the manager
   * leaves the page or closes the tab (see flushPendingDeletes and main.ts).
   */
  function deleteTicket(id: number) {
    if (pendingDeletes.has(id)) return
    const name = label(id)
    const key = listKey()
    const index = removeFromList(id)
    const toastId = toasts.success(`${name} deleted`, {
      action: { label: 'Undo', run: () => undoDelete(id) },
      timeout: UNDO_WINDOW_MS,
      onClose: () => void sendDelete(id),
    })
    pendingDeletes.set(id, { index, listKey: key, toastId })
    pendingDeleteIds.value.add(id)
  }

  function undoDelete(id: number) {
    const pending = pendingDeletes.get(id)
    if (!pending) return
    pendingDeletes.delete(id)
    pendingDeleteIds.value.delete(id)
    toasts.dismiss(pending.toastId)
    restore(id, pending)
    toasts.success(`${label(id)} restored`)
  }

  /** Sends every delete still waiting for its Undo window (keepalive lets it finish during navigation). */
  function flushPendingDeletes() {
    return Promise.all([...pendingDeletes.keys()].map((id) => sendDelete(id, true)))
  }

  return {
    byId: readonly(byId),
    list,
    listIds: readonly(listIds),
    total: readonly(total),
    status: readonly(status),
    loading,
    error: readonly(error),
    lastQuery: readonly(lastQuery),
    revision: readonly(revision),
    isSaving: (id: number) => savingIds.value.has(id),
    isPendingDelete: (id: number) => pendingDeleteIds.value.has(id),
    /** For changes made outside updateTicket (e.g. a comment) that move counts. */
    notifyChanged: () => void revision.value++,
    fetchList,
    resetList,
    refresh,
    fetchTicket,
    upsert,
    forget,
    createTicket,
    updateTicket,
    deleteTicket,
    undoDelete,
    flushPendingDeletes,
  }
})
