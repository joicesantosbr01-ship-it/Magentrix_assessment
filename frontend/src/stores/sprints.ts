import { defineStore } from 'pinia'
import { computed, readonly, ref, shallowRef, watch } from 'vue'
import { ApiError, isAbortError } from '@/api/client'
import { sprintsApi } from '@/api/projects'
import { ticketsApi } from '@/api/tickets'
import { useProjectsStore } from '@/stores/projects'
import { toApiError, useTicketsStore, type UpdateResult } from '@/stores/tickets'
import { useToastStore } from '@/stores/toasts'
import type { CompleteSprintResult, Sprint, SprintInput } from '@/types/project'
import type { Ticket } from '@/types/ticket'

/** The list a ticket without a sprint is in. */
export const BACKLOG = 'backlog'
export type ListKey = number | typeof BACKLOG

export const LIST_PAGE_SIZE = 50

export interface TicketList {
  ids: number[]
  total: number
  status: 'idle' | 'loading' | 'ready' | 'error'
  page: number
}

export type SprintResult<T = Sprint> = { ok: true; value: T } | { ok: false; error: ApiError }

function emptyList(): TicketList {
  return { ids: [], total: 0, status: 'idle', page: 0 }
}

function isDone(ticket: Ticket) {
  return ticket.status === 'Resolved' || ticket.status === 'Closed'
}

/**
 * The current project's sprints and, for the Backlog page, the ticket ids in each sprint and in the
 * backlog. Tickets themselves stay in the tickets store (one copy each), so a status change made on
 * the board shows on a backlog row at once.
 *
 * Moving one ticket is optimistic. Starting and completing a sprint are not: they change many tickets
 * at once, so the page waits for the server and then reloads what changed.
 */
export const useSprintsStore = defineStore('sprints', () => {
  const tickets = useTicketsStore()
  const projects = useProjectsStore()
  const toasts = useToastStore()

  const projectKey = shallowRef<string | null>(null)
  const sprints = ref<Sprint[]>([])
  const status = shallowRef<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const error = shallowRef<ApiError | null>(null)
  const lists = ref<Record<string, TicketList>>({})

  let controller: AbortController | undefined
  let latestRequest = 0
  let refreshTimer: ReturnType<typeof setTimeout> | undefined

  const active = computed(() => sprints.value.find((s) => s.state === 'Active') ?? null)
  const planned = computed(() => sprints.value.filter((s) => s.state === 'Planned'))
  const completed = computed(() => sprints.value.filter((s) => s.state === 'Completed'))

  function find(id: number | null): Sprint | null {
    return id === null ? null : (sprints.value.find((s) => s.id === id) ?? null)
  }

  function nameOf(key: ListKey | null): string {
    return key === null || key === BACKLOG ? 'Backlog' : (find(key)?.name ?? 'Sprint')
  }

  function listFor(key: ListKey): TicketList {
    return (lists.value[key] ??= emptyList())
  }

  function ticketsIn(key: ListKey): Ticket[] {
    return listFor(key)
      .ids.map((id) => tickets.byId[id])
      .filter((t): t is Ticket => !!t && !tickets.isPendingDelete(t.id))
  }

  // ---------------------------------------------------------------- loading

  async function fetchSprints(key: string, quiet: boolean) {
    controller?.abort()
    const current = new AbortController()
    controller = current
    const requestId = ++latestRequest
    if (!quiet) status.value = 'loading'
    error.value = null
    try {
      const loaded = await sprintsApi.list(key, { signal: current.signal })
      if (requestId !== latestRequest) return
      sprints.value = loaded
      status.value = 'ready'
    } catch (e) {
      if (requestId !== latestRequest || isAbortError(e)) return
      error.value = toApiError(e)
      if (!quiet) status.value = 'error'
    }
  }

  /** Loads a project's sprints. Switching project drops everything held for the previous one. */
  function load(key: string): Promise<void> {
    if (projectKey.value !== key) {
      projectKey.value = key
      sprints.value = []
      lists.value = {}
      status.value = 'idle'
    }
    return fetchSprints(key, status.value === 'ready')
  }

  /** Re-reads sprint names, states and counts without showing a loading state. */
  function refresh(): Promise<void> {
    return projectKey.value ? fetchSprints(projectKey.value, true) : Promise.resolve()
  }

  async function fetchList(key: ListKey, page: number) {
    const project = projectKey.value
    if (!project) return
    const list = listFor(key)
    if (list.ids.length === 0) list.status = 'loading'
    try {
      const result = await ticketsApi.list({
        project,
        sprint: key === BACKLOG ? 'none' : String(key),
        page,
        pageSize: LIST_PAGE_SIZE,
      })
      if (projectKey.value !== project) return
      result.items.forEach(tickets.upsert)
      const ids = result.items.map((t) => t.id)
      const target = listFor(key)
      target.ids = page === 1 ? ids : [...target.ids, ...ids.filter((id) => !target.ids.includes(id))]
      target.total = result.totalCount
      target.page = page
      target.status = 'ready'
    } catch {
      if (projectKey.value === project && listFor(key).ids.length === 0) listFor(key).status = 'error'
    }
  }

  const loadList = (key: ListKey) => fetchList(key, 1)
  const loadMore = (key: ListKey) => fetchList(key, listFor(key).page + 1)

  // ---------------------------------------------------------------- sprint lifecycle

  async function run<T>(action: () => Promise<T>): Promise<SprintResult<T>> {
    try {
      return { ok: true, value: await action() }
    } catch (e) {
      return { ok: false, error: toApiError(e) }
    }
  }

  async function create(input: SprintInput = {}): Promise<SprintResult> {
    const project = projectKey.value
    if (!project) return { ok: false, error: new ApiError(400, 'No project selected') }
    const result = await run(() => sprintsApi.create(project, input))
    if (result.ok) {
      lists.value[result.value.id] = { ids: [], total: 0, status: 'ready', page: 1 }
      await refresh()
    }
    return result
  }

  async function update(id: number, input: SprintInput): Promise<SprintResult> {
    const result = await run(() => sprintsApi.update(id, input))
    if (result.ok) {
      await Promise.all([refresh(), projects.refresh()])
      // Tickets carry their sprint's name; pick up the new one.
      if (lists.value[id]) void loadList(id)
    }
    return result
  }

  async function start(id: number, dates: { startDate: string; endDate: string }): Promise<SprintResult> {
    const result = await run(() => sprintsApi.start(id, dates))
    if (result.ok) {
      await Promise.all([refresh(), projects.refresh()])
      tickets.notifyChanged()
    }
    return result
  }

  /** Unfinished tickets go to `moveOpenTo` (a planned sprint) or, with null, to the backlog. */
  async function complete(id: number, moveOpenTo: number | null): Promise<SprintResult<CompleteSprintResult>> {
    const result = await run(() => sprintsApi.complete(id, moveOpenTo))
    if (result.ok) {
      // The server moved tickets and bumped their versions: reload every list that changed.
      const affected: ListKey[] = [id, moveOpenTo ?? BACKLOG]
      await Promise.all([refresh(), projects.refresh(), ...affected.filter((k) => lists.value[k]).map(loadList)])
      tickets.notifyChanged()
    }
    return result
  }

  async function remove(id: number): Promise<SprintResult<void>> {
    const result = await run(() => sprintsApi.delete(id))
    if (result.ok) {
      delete lists.value[id]
      await Promise.all([refresh(), lists.value[BACKLOG] ? loadList(BACKLOG) : Promise.resolve()])
      tickets.notifyChanged()
    }
    return result
  }

  // ---------------------------------------------------------------- moving one ticket

  function take(key: ListKey, id: number): number {
    const list = lists.value[key]
    if (!list) return -1
    const index = list.ids.indexOf(id)
    if (index >= 0) {
      list.ids.splice(index, 1)
      list.total = Math.max(0, list.total - 1)
    }
    return index
  }

  function put(key: ListKey, id: number, index?: number) {
    const list = lists.value[key]
    if (!list || list.ids.includes(id)) return
    list.ids.splice(index === undefined || index < 0 ? 0 : Math.min(index, list.ids.length), 0, id)
    list.total++
  }

  function adjustCounts(key: ListKey, ticket: Ticket, by: 1 | -1) {
    const sprint = key === BACKLOG ? null : sprints.value.find((s) => s.id === key)
    if (!sprint) return
    sprint.total = Math.max(0, sprint.total + by)
    sprint.totalPoints = Math.max(0, sprint.totalPoints + by * (ticket.storyPoints ?? 0))
    if (isDone(ticket)) {
      sprint.done = Math.max(0, sprint.done + by)
      sprint.donePoints = Math.max(0, sprint.donePoints + by * (ticket.storyPoints ?? 0))
    }
  }

  /** Reorders within one list. The position is not saved; it lasts until the list is reloaded. */
  function reorder(key: ListKey, id: number, index: number) {
    const list = lists.value[key]
    if (!list) return
    const from = list.ids.indexOf(id)
    if (from < 0) return
    list.ids.splice(from, 1)
    list.ids.splice(Math.min(index, list.ids.length), 0, id)
  }

  /**
   * Moves a ticket to another sprint or the backlog: shown at once, saved with the ticket's version,
   * and put back where it was (with the store's message saying why) if the save fails.
   */
  async function moveTicket(id: number, to: ListKey, index?: number, options: { undoable?: boolean } = {}): Promise<UpdateResult> {
    const ticket = tickets.byId[id]
    if (!ticket) return { ok: false, error: new ApiError(404, 'Ticket not found') }
    const from: ListKey = ticket.sprintId ?? BACKLOG
    if (from === to) {
      if (index !== undefined) reorder(to, id, index)
      return { ok: true, ticket }
    }

    const fromIndex = take(from, id)
    put(to, id, index)
    adjustCounts(from, ticket, -1)
    adjustCounts(to, ticket, 1)

    const result = await tickets.updateTicket(
      id,
      { sprintId: to === BACKLOG ? 0 : to },
      {
        successMessage: `${ticket.key} moved to ${nameOf(to)}`,
        optimistic: { sprintName: to === BACKLOG ? null : nameOf(to) },
        action: options.undoable === false ? undefined : { label: 'Undo', run: () => void moveTicket(id, from, fromIndex, { undoable: false }) },
      },
    )

    if (!result.ok) {
      take(to, id)
      if (tickets.byId[id]) put(from, id, fromIndex)
      void refresh() // counts come back from the server rather than from guesswork
    }
    return result
  }

  function addToActive(id: number): Promise<UpdateResult> {
    const sprint = active.value
    if (!sprint) {
      toasts.error('This project has no active sprint.')
      return Promise.resolve({ ok: false, error: new ApiError(409, 'No active sprint') })
    }
    return moveTicket(id, sprint.id)
  }

  // ---------------------------------------------------------------- staying in step

  /**
   * After any confirmed change elsewhere (detail page, board, create, delete): make each loaded list
   * agree with the tickets store. For changes made here this finds nothing to do.
   */
  function reconcile() {
    const project = projectKey.value
    if (!project) return
    const known = Object.values(tickets.byId).filter((t) => t.projectKey === project && !tickets.isPendingDelete(t.id))

    for (const [rawKey, list] of Object.entries(lists.value)) {
      if (list.status !== 'ready') continue
      const key: ListKey = rawKey === BACKLOG ? BACKLOG : Number(rawKey)
      const belongs = (t: Ticket | undefined) => !!t && (t.sprintId ?? BACKLOG) === key

      const kept = list.ids.filter((id) => belongs(tickets.byId[id]))
      const fullyLoaded = list.ids.length >= list.total
      // A list showing only its first page can't tell a new ticket from one further down; leave those to a reload.
      const added = fullyLoaded ? known.filter((t) => belongs(t) && !kept.includes(t.id)).map((t) => t.id) : []

      list.total = Math.max(0, list.total - (list.ids.length - kept.length) + added.length)
      list.ids = [...added, ...kept]
    }
  }

  watch(
    () => tickets.revision,
    () => {
      if (!projectKey.value || status.value !== 'ready') return
      reconcile()
      clearTimeout(refreshTimer)
      refreshTimer = setTimeout(() => void refresh(), 250)
    },
  )

  return {
    projectKey: readonly(projectKey),
    sprints: readonly(sprints),
    status: readonly(status),
    error: readonly(error),
    lists: readonly(lists),
    active,
    planned,
    completed,
    find,
    nameOf,
    listFor,
    ticketsIn,
    load,
    refresh,
    loadList,
    loadMore,
    create,
    update,
    start,
    complete,
    remove,
    moveTicket,
    addToActive,
    reconcile,
  }
})
