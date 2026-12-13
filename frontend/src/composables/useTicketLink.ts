import { computed } from 'vue'
import { useRoute, useRouter, type LocationQuery, type RouteLocationRaw, type Router } from 'vue-router'
import { isAllProjects } from '@/types/project'

/** The query parameter that holds the ticket shown in the side panel. */
export const TICKET_PARAM = 'ticket'

/** The id in `?ticket=`, or null when it is missing or not a ticket number. */
export function parseOpenTicket(query: LocationQuery): number | null {
  const raw = query[TICKET_PARAM]
  const value = Array.isArray(raw) ? raw[0] : raw
  return typeof value === 'string' && /^[1-9]\d{0,8}$/.test(value) ? Number(value) : null
}

/** The project's Tickets page showing one customer's tickets. */
export function customerTicketsLink(ticket: { projectKey: string; customerEmail: string }): RouteLocationRaw {
  return { name: 'tickets', params: { key: ticket.projectKey }, query: { customer: ticket.customerEmail } }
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
    const onItsProject = typeof key === 'string' && (!ticket.projectKey || ticket.projectKey === key || isAllProjects(key))
    if (!onItsProject) return { name: 'ticket-detail', params: { id: ticket.id }, query: edit }

    const { edit: _edit, ...query } = route.query
    return { query: { ...query, [TICKET_PARAM]: String(ticket.id), ...edit } }
  }
}

/** Closes a panel that is held open by the URL, by taking its parameters out of it. */
export function dropFromQuery(router: Router, current: LocationQuery, ...keys: string[]) {
  const query = Object.fromEntries(Object.entries(current).filter(([key]) => !keys.includes(key)))
  const target = router.resolve({ query })
  // Opened from this page: go back, so Back does not reopen the panel. Opened from a link: just drop it.
  if (window.history.state?.back === target.fullPath) router.back()
  else void router.replace(target)
}

/** The ticket open in the side panel of the current page, how to move to another one and how to close it. */
export function useOpenTicket() {
  const route = useRoute()
  const router = useRouter()

  const id = computed(() => parseOpenTicket(route.query))

  const close = () => dropFromQuery(router, route.query, TICKET_PARAM, 'edit')

  /** Replaces the history entry, so one Back still closes the panel however many tickets were looked at. */
  function show(ticketId: number) {
    const { edit: _edit, ...query } = route.query
    void router.replace({ query: { ...query, [TICKET_PARAM]: String(ticketId) } })
  }

  return { id, show, close }
}
