import { computed } from 'vue'
import { useRoute, useRouter, type LocationQuery, type RouteLocationRaw } from 'vue-router'

/** The query parameter that holds the ticket shown in the side panel. */
export const TICKET_PARAM = 'ticket'

/** The id in `?ticket=`, or null when it is missing or not a ticket number. */
export function parseOpenTicket(query: LocationQuery): number | null {
  const raw = query[TICKET_PARAM]
  const value = Array.isArray(raw) ? raw[0] : raw
  return typeof value === 'string' && /^[1-9]\d{0,8}$/.test(value) ? Number(value) : null
}

/**
 * Where a ticket link goes. On a project page the ticket opens in the side panel, over the page the
 * manager is on (`?ticket=12` is added to the URL, so the link can be shared and Back closes it).
 * Anywhere else, or for a ticket of another project, it opens the ticket's own page.
 */
export function useTicketLink() {
  const route = useRoute()

  return function ticketLink(ticket: { id: number; projectKey?: string }, options: { edit?: boolean } = {}): RouteLocationRaw {
    const edit = options.edit ? { edit: '1' } : {}
    const key = route.params.key
    const onItsProject = typeof key === 'string' && (!ticket.projectKey || ticket.projectKey === key)
    if (!onItsProject) return { name: 'ticket-detail', params: { id: ticket.id }, query: edit }

    const { edit: _edit, ...query } = route.query
    return { query: { ...query, [TICKET_PARAM]: String(ticket.id), ...edit } }
  }
}

/** The ticket open in the side panel of the current page, and how to close it. */
export function useOpenTicket() {
  const route = useRoute()
  const router = useRouter()

  const id = computed(() => parseOpenTicket(route.query))

  function close() {
    const { [TICKET_PARAM]: _ticket, edit: _edit, ...query } = route.query
    const target = router.resolve({ query })
    // Opened from this page: go back, so Back does not reopen the panel. Opened from a link: just drop it.
    if (window.history.state?.back === target.fullPath) router.back()
    else void router.replace(target)
  }

  return { id, close }
}
