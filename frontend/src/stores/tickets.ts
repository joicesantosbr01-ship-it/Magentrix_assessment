import { defineStore } from 'pinia'
import { computed, readonly, ref, shallowRef } from 'vue'
import { ApiError, isAbortError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import type { Ticket, TicketListQuery } from '@/types/ticket'

export type ListStatus = 'idle' | 'loading' | 'ready' | 'error'

function toApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError(0, 'Something went wrong. Please try again.')
}

/**
 * Tickets keyed by id, plus the ids of the page the dashboard list is showing.
 * Keeping one copy per ticket means an update from any screen shows everywhere at once.
 */
export const useTicketsStore = defineStore('tickets', () => {
  const byId = ref<Record<number, Ticket>>({})
  const listIds = ref<number[]>([])
  const total = shallowRef(0)
  const status = shallowRef<ListStatus>('idle')
  const error = shallowRef<ApiError | null>(null)
  /** The query of the last list request, so Try again and refreshes ask for the same thing. */
  const lastQuery = shallowRef<TicketListQuery | null>(null)

  const list = computed(() => listIds.value.map((id) => byId.value[id]).filter((t): t is Ticket => !!t))
  const loading = computed(() => status.value === 'loading')

  let controller: AbortController | undefined
  let latestRequest = 0

  function upsert(ticket: Ticket) {
    byId.value[ticket.id] = ticket
  }

  function forget(id: number) {
    delete byId.value[id]
    listIds.value = listIds.value.filter((i) => i !== id)
  }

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
      listIds.value = page.items.map((t) => t.id)
      total.value = page.totalCount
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

  return {
    byId: readonly(byId),
    list,
    listIds: readonly(listIds),
    total: readonly(total),
    status: readonly(status),
    loading,
    error: readonly(error),
    lastQuery: readonly(lastQuery),
    fetchList,
    refresh,
    fetchTicket,
    upsert,
    forget,
  }
})
