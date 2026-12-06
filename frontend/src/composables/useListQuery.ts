import { computed, onScopeDispose, readonly, shallowRef, watch } from 'vue'
import { useRoute, useRouter, type LocationQuery, type LocationQueryRaw } from 'vue-router'
import { toSearchParams } from '@/api/tickets'
import {
  TICKET_PRIORITIES,
  TICKET_SORTS,
  TICKET_STATUSES,
  TICKET_TYPES,
  TICKET_VIEWS,
  type SortDirection,
  type TicketListQuery,
  type TicketSort,
} from '@/types/ticket'

export const DEFAULT_PAGE_SIZE = 25
export const MAX_PAGE_SIZE = 100
export const MAX_SEARCH_LENGTH = 200
/** The longest email the API accepts as a customer filter. */
export const MAX_CUSTOMER_LENGTH = 254
export const SEARCH_DEBOUNCE_MS = 300

export const DEFAULT_LIST_QUERY: Readonly<TicketListQuery> = Object.freeze({
  project: null,
  sprint: null,
  status: [],
  priority: [],
  type: [],
  label: null,
  customer: null,
  assignee: null,
  view: null,
  search: '',
  sortBy: 'Urgency',
  sortDir: null,
  page: 1,
  pageSize: DEFAULT_PAGE_SIZE,
})

/** Direction a sort uses when none is given; mirrors TicketListQuery.EffectiveSortDir on the server. */
export function defaultSortDir(sortBy: TicketSort): SortDirection {
  return sortBy === 'Created' || sortBy === 'Updated' || sortBy === 'Priority' ? 'Desc' : 'Asc'
}

function values(raw: LocationQuery[string] | undefined): string[] {
  if (raw == null) return []
  return (Array.isArray(raw) ? raw : [raw]).filter((v): v is string => typeof v === 'string')
}

function first(raw: LocationQuery[string] | undefined): string | undefined {
  return values(raw)[0]
}

function oneOf<T extends string>(allowed: readonly T[], value: string | undefined): T | undefined {
  return allowed.find((a) => a === value)
}

function allOf<T extends string>(allowed: readonly T[], raw: LocationQuery[string] | undefined): T[] {
  const picked = values(raw).filter((v): v is T => (allowed as readonly string[]).includes(v))
  return allowed.filter((a) => picked.includes(a)) // de-duplicated, in a stable order
}

function positiveInt(value: string | undefined, max = Number.MAX_SAFE_INTEGER): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined
  const n = Number(value)
  return n >= 1 && n <= max ? n : undefined
}

/** Reads the list state from the URL. Anything invalid is ignored rather than sent to the API. */
export function parseListQuery(query: LocationQuery): TicketListQuery {
  const assignee = first(query.assignee)?.trim()
  const sprint = first(query.sprint)?.trim().toLowerCase()
  const label = first(query.label)?.trim().toLowerCase()
  // Kept as typed: the API compares emails ignoring case, and a cut-off email would match nobody. A '+' typed
  // unencoded in the address bar reaches us as a space (query strings read '+' as space); an email can't hold a
  // space, so it was a '+' (john+billing@...). Links the app builds encode it as %2B and arrive intact.
  const customer = first(query.customer)?.trim().replace(/ /g, '+')
  return {
    project: null,
    sprint: sprint && /^(active|none|[1-9]\d{0,8})$/.test(sprint) ? sprint : null,
    status: allOf(TICKET_STATUSES, query.status),
    priority: allOf(TICKET_PRIORITIES, query.priority),
    type: allOf(TICKET_TYPES, query.type),
    label: label && /^[\p{L}\p{N}][\p{L}\p{N}-]{0,23}$/u.test(label) ? label : null,
    customer: customer && customer.length <= MAX_CUSTOMER_LENGTH ? customer : null,
    assignee: assignee ? assignee.slice(0, 100) : null,
    view: oneOf(TICKET_VIEWS, first(query.view)) ?? null,
    search: (first(query.search) ?? '').trim().slice(0, MAX_SEARCH_LENGTH),
    sortBy: oneOf(TICKET_SORTS, first(query.sortBy)) ?? 'Urgency',
    sortDir: oneOf(['Asc', 'Desc'] as const, first(query.sortDir)) ?? null,
    page: positiveInt(first(query.page)) ?? 1,
    pageSize: positiveInt(first(query.pageSize), MAX_PAGE_SIZE) ?? DEFAULT_PAGE_SIZE,
  }
}

/** Writes the list state to a route query, leaving defaults out so URLs stay short and shareable. */
export function toRouteQuery(query: TicketListQuery): LocationQueryRaw {
  // The project is part of the path, not the query string.
  const normalized = { ...query, project: null, sortDir: query.sortDir === defaultSortDir(query.sortBy) ? null : query.sortDir }
  const result: Record<string, string | string[]> = {}
  for (const [key, value] of toSearchParams(normalized)) {
    const existing = result[key]
    result[key] = existing === undefined ? value : [...(Array.isArray(existing) ? existing : [existing]), value]
  }
  return result
}

const ASCII = /^[\x00-\x7f]*$/

/**
 * Whether two customer emails are the same to the API, which folds case with .NET's ToLowerInvariant. JS
 * toLowerCase folds a few letters differently (Greek final sigma, Turkish dotted I), so case is only ignored
 * when both are plain ASCII; otherwise only an exact match counts. Never claims a match the API wouldn't make.
 */
export function sameCustomerEmail(a: string, b: string): boolean {
  return a === b || (ASCII.test(a) && ASCII.test(b) && a.toLowerCase() === b.toLowerCase())
}

/** True when anything narrows the list (sort and paging don't count). */
export function hasActiveFilters(query: TicketListQuery): boolean {
  return (
    query.status.length > 0 ||
    query.priority.length > 0 ||
    query.type.length > 0 ||
    !!query.label ||
    !!query.customer ||
    !!query.assignee ||
    !!query.view ||
    !!query.search ||
    !!query.sprint
  )
}

/**
 * The dashboard list state, kept in the URL so views can be bookmarked, shared and restored with Back.
 * Filter, sort and page changes push a history entry; typing in search replaces it after a short pause.
 */
export function useListQuery() {
  const route = useRoute()
  const router = useRouter()

  const query = computed(() => parseListQuery(route.query))
  const filtersActive = computed(() => hasActiveFilters(query.value))

  /** What is in the search box right now; reaches the URL (and the API) after the debounce. */
  const searchText = shallowRef(query.value.search)
  let searchTimer: ReturnType<typeof setTimeout> | undefined

  function navigate(next: TicketListQuery, replace = false) {
    // An open ticket panel (?ticket=, ?edit=) isn't list state, but a search that lands after the
    // manager opened a ticket must not close it.
    const { ticket, edit } = route.query
    const location = { query: { ...toRouteQuery(next), ...(ticket != null ? { ticket } : {}), ...(edit != null ? { edit } : {}) } }
    return replace ? router.replace(location) : router.push(location)
  }

  /** Applies changes; any change other than paging goes back to page 1. */
  function update(changes: Partial<TicketListQuery>, options: { replace?: boolean } = {}) {
    const next = { ...query.value, ...changes }
    if (!('page' in changes)) next.page = 1
    return navigate(next, options.replace)
  }

  function commitSearch() {
    clearTimeout(searchTimer)
    searchTimer = undefined
    const search = searchText.value.trim().slice(0, MAX_SEARCH_LENGTH)
    if (search === query.value.search) return
    return navigate({ ...query.value, search, page: 1 }, true)
  }

  function setSearch(text: string) {
    searchText.value = text
    clearTimeout(searchTimer)
    searchTimer = setTimeout(commitSearch, SEARCH_DEBOUNCE_MS)
  }

  function clearAll() {
    clearTimeout(searchTimer)
    searchText.value = ''
    return navigate({ ...DEFAULT_LIST_QUERY, sortBy: query.value.sortBy, sortDir: query.value.sortDir })
  }

  // Back/forward or a pasted URL changed the search: show it in the box and drop any pending typing.
  watch(
    () => query.value.search,
    (search) => {
      if (search === searchText.value.trim()) return
      clearTimeout(searchTimer)
      searchText.value = search
    },
  )

  onScopeDispose(() => clearTimeout(searchTimer))

  return {
    query,
    filtersActive,
    searchText: readonly(searchText),
    setSearch,
    commitSearch,
    update,
    clearAll,
  }
}
