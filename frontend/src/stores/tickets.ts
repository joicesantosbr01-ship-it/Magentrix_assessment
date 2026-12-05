import { defineStore } from 'pinia'
import { computed, readonly, ref, shallowRef } from 'vue'
import { ApiError, isAbortError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import { UNDO_WINDOW_MS } from '@/config'
import { useToastStore } from '@/stores/toasts'
import type { CreateTicketInput, Ticket, TicketListQuery, UpdateTicketInput } from '@/types/ticket'

export type ListStatus = 'idle' | 'loading' | 'ready' | 'error'

export type UpdateResult = { ok: true; ticket: Ticket } | { ok: false; error: ApiError }

export function toApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError(0, 'Something went wrong. Please try again.')
}

interface PendingDelete {
  timer: ReturnType<typeof setTimeout>
  /** Where the ticket was in the list, so Undo puts it back in place. -1 if it wasn't listed. */
  index: number
  toastId: number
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

  function upsert(ticket: Ticket) {
    byId.value[ticket.id] = ticket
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
  async function fetchList(query: TicketListQuery) {
    controller?.abort()
    const current = new AbortController()
    controller = current
    const requestId = ++latestRequest

    lastQuery.value = query
    status.value = 'loading'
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
      if (requestId !== latestRequest || isAbortError(e)) return
      error.value = toApiError(e)
      listIds.value = []
      total.value = 0
      status.value = 'error'
    } finally {
      if (controller === current) controller = undefined
    }
  }

  /** Reloads the current page, e.g. after Try again or after a ticket was created or deleted. */
  function refresh() {
    return lastQuery.value ? fetchList(lastQuery.value) : Promise.resolve()
  }

  /** Loads one ticket into the store (detail page). Throws ApiError, e.g. 404. */
  async function fetchTicket(id: number, signal?: AbortSignal) {
    const ticket = await ticketsApi.get(id, { signal })
    upsert(ticket)
    return ticket
  }

  // ---------------------------------------------------------------- creating

  /** Saves a new ticket, then reloads the list so it appears where the current sort puts it. */
  async function createTicket(input: CreateTicketInput): Promise<UpdateResult> {
    try {
      const ticket = await ticketsApi.create(input)
      upsert(ticket)
      revision.value++
      void refresh()
      return { ok: true, ticket }
    } catch (e) {
      return { ok: false, error: toApiError(e) }
    }
  }

  // ---------------------------------------------------------------- updating

  function reloadTicket(id: number) {
    fetchTicket(id).catch((e) => {
      const err = toApiError(e)
      if (err.isNotFound) forget(id)
      toasts.error(err.isNotFound ? `Ticket #${id} no longer exists.` : `Couldn't reload ticket #${id}.`)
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
    options: { successMessage?: string } = {},
  ): Promise<UpdateResult> {
    const before = byId.value[id]
    if (!before) return { ok: false, error: new ApiError(404, 'Ticket not found') }
    // One save per ticket at a time: a second change would carry a stale version and be refused.
    if (savingIds.value.has(id)) return { ok: false, error: new ApiError(409, 'A change to this ticket is still saving.') }

    const optimistic: Ticket = {
      ...before,
      ...changes,
      assignee: changes.assignee === undefined ? before.assignee : changes.assignee || null,
    }
    upsert(optimistic)
    savingIds.value.add(id)

    try {
      const saved = await ticketsApi.update(id, changes, before.version)
      upsert(saved)
      revision.value++
      toasts.success(options.successMessage ?? `Ticket #${id} updated`)
      return { ok: true, ticket: saved }
    } catch (e) {
      const err = toApiError(e)
      if (err.isNotFound) {
        forget(id)
        toasts.error(`Ticket #${id} no longer exists.`)
      } else {
        upsert(before)
        if (err.isConflict) {
          toasts.warning(`Ticket #${id} was changed by someone else, so your change wasn't saved.`, {
            action: { label: 'Reload', run: () => reloadTicket(id) },
            timeout: 10_000,
          })
        } else if (err.status === 400) {
          toasts.error(`Couldn't save ticket #${id}: ${err.message}`)
        } else {
          toasts.error(`Couldn't update ticket #${id}. Your change was undone.`)
        }
      }
      return { ok: false, error: err }
    } finally {
      savingIds.value.delete(id)
    }
  }

  // ---------------------------------------------------------------- deleting

  function restore(id: number, index: number) {
    if (index < 0 || !byId.value[id] || listIds.value.includes(id)) return
    const ids = [...listIds.value]
    ids.splice(Math.min(index, ids.length), 0, id)
    listIds.value = ids
    total.value++
  }

  async function sendDelete(id: number, keepalive = false) {
    const pending = pendingDeletes.get(id)
    if (!pending) return
    clearTimeout(pending.timer)
    pendingDeletes.delete(id)
    toasts.dismiss(pending.toastId)

    try {
      await ticketsApi.delete(id, { keepalive })
    } catch (e) {
      const err = toApiError(e)
      if (!err.isNotFound) {
        restore(id, pending.index)
        toasts.error(`Couldn't delete ticket #${id}. It has been restored.`)
        return
      }
      // Already gone on the server: that is the outcome we wanted.
    }
    delete byId.value[id]
    revision.value++
    if (pending.index >= 0) void refresh() // pull the next ticket up into the page
  }

  /**
   * Hides the ticket and offers Undo for a few seconds; the DELETE is sent only when that window
   * ends (or right away if the manager leaves the page, see flushPendingDeletes).
   */
  function deleteTicket(id: number) {
    if (pendingDeletes.has(id)) return
    const index = removeFromList(id)
    const toastId = toasts.success(`Ticket #${id} deleted`, {
      action: { label: 'Undo', run: () => undoDelete(id) },
      timeout: UNDO_WINDOW_MS,
    })
    const timer = setTimeout(() => sendDelete(id), UNDO_WINDOW_MS)
    pendingDeletes.set(id, { timer, index, toastId })
  }

  function undoDelete(id: number) {
    const pending = pendingDeletes.get(id)
    if (!pending) return
    clearTimeout(pending.timer)
    pendingDeletes.delete(id)
    toasts.dismiss(pending.toastId)
    restore(id, pending.index)
    toasts.success(`Ticket #${id} restored`)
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
    isPendingDelete: (id: number) => pendingDeletes.has(id),
    /** For changes made outside updateTicket (e.g. a comment) that move counts. */
    notifyChanged: () => void revision.value++,
    fetchList,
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
