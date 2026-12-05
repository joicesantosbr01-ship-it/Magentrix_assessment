import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { toRouteQuery } from '@/composables/useListQuery'
import { useTicketsStore } from '@/stores/tickets'

/** Back to the dashboard with the filters the manager last used, not a reset list. */
export function useDashboardLink() {
  const tickets = useTicketsStore()
  return computed<RouteLocationRaw>(() => ({ path: '/', query: tickets.lastQuery ? toRouteQuery(tickets.lastQuery) : {} }))
}
