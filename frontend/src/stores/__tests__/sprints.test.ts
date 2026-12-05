import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ApiError } from '@/api/client'
import { projectsApi, sprintsApi } from '@/api/projects'
import { ticketsApi } from '@/api/tickets'
import { BACKLOG, useSprintsStore } from '@/stores/sprints'
import { useTicketsStore } from '@/stores/tickets'
import { useToastStore } from '@/stores/toasts'
import { makeTicket } from '@/test/factories'
import type { Sprint } from '@/types/project'
import type { Ticket, TicketListQuery } from '@/types/ticket'

function makeSprint(overrides: Partial<Sprint> = {}): Sprint {
  return {
    id: 1,
    projectKey: 'SUP',
    name: 'Sprint 1',
    goal: null,
    startDate: null,
    endDate: null,
    state: 'Planned',
    total: 0,
    totalPoints: 0,
    donePoints: 0,
    done: 0,
    createdAt: '2026-12-01T09:00:00Z',
    completedAt: null,
    ...overrides,
  }
}

function inSprint(id: number, sprintId: number | null, overrides: Partial<Ticket> = {}) {
  return makeTicket({ id, sprintId, sprintName: sprintId ? `Sprint ${sprintId}` : null, ...overrides })
}

/** Sprints and their tickets as the API would return them; tests change `data` to simulate the server. */
function mockApi(data: { sprints: Sprint[]; tickets: Ticket[] }) {
  vi.spyOn(projectsApi, 'list').mockResolvedValue([])
  vi.spyOn(sprintsApi, 'list').mockImplementation(async () => data.sprints.map((s) => ({ ...s })))
  vi.spyOn(ticketsApi, 'list').mockImplementation(async (query: Partial<TicketListQuery>) => {
    const items = data.tickets.filter((t) => (query.sprint === 'none' ? t.sprintId === null : String(t.sprintId) === query.sprint))
    return { items, totalCount: items.length, page: 1, pageSize: 50 }
  })
}

async function loadedStore(data: { sprints: Sprint[]; tickets: Ticket[] }) {
  mockApi(data)
  const store = useSprintsStore()
  await store.load('SUP')
  await Promise.all([...data.sprints.map((s) => store.loadList(s.id)), store.loadList(BACKLOG)])
  return store
}

beforeEach(() => setActivePinia(createPinia()))

describe('sprints store: loading', () => {
  it('groups sprints by state and loads the tickets of a sprint and of the backlog', async () => {
    const store = await loadedStore({
      sprints: [makeSprint({ id: 2, state: 'Active', name: 'Sprint 2', total: 1 }), makeSprint({ id: 3, name: 'Sprint 3' }), makeSprint({ id: 1, state: 'Completed' })],
      tickets: [inSprint(10, 2), inSprint(11, null), inSprint(12, null)],
    })

    expect(store.active?.id).toBe(2)
    expect(store.planned.map((s) => s.id)).toEqual([3])
    expect(store.completed.map((s) => s.id)).toEqual([1])
    expect(store.ticketsIn(2).map((t) => t.id)).toEqual([10])
    expect(store.ticketsIn(BACKLOG).map((t) => t.id)).toEqual([11, 12])
    expect(ticketsApi.list).toHaveBeenCalledWith(expect.objectContaining({ project: 'SUP', sprint: 'none' }))
  })

  it('drops the previous project when another is loaded', async () => {
    const store = await loadedStore({ sprints: [makeSprint({ id: 3 })], tickets: [inSprint(10, 3)] })

    vi.mocked(sprintsApi.list).mockResolvedValue([])
    await store.load('BILL')

    expect(store.sprints).toEqual([])
    expect(store.listFor(3).status).toBe('idle')
  })
})

describe('sprints store: moving a ticket', () => {
  it('moves it at once, saves the sprint with the ticket version, and offers Undo', async () => {
    const store = await loadedStore({ sprints: [makeSprint({ id: 3, total: 1 })], tickets: [inSprint(10, 3), inSprint(11, null, { version: 6 })] })
    const update = vi.spyOn(ticketsApi, 'update').mockResolvedValue(inSprint(11, 3, { version: 7 }))

    const pending = store.moveTicket(11, 3, 1)

    expect(store.listFor(3).ids).toEqual([10, 11])
    expect(store.listFor(BACKLOG).ids).toEqual([])
    expect(store.find(3)!.total).toBe(2)
    expect(useTicketsStore().byId[11]).toMatchObject({ sprintId: 3, sprintName: 'Sprint 1' })

    expect((await pending).ok).toBe(true)
    expect(update).toHaveBeenCalledWith(11, { sprintId: 3 }, 6)
    expect(useToastStore().toasts.at(-1)).toMatchObject({ message: 'SUP-11 moved to Sprint 1', action: { label: 'Undo' } })
  })

  it('sends 0 as the sprint when moving to the backlog', async () => {
    const store = await loadedStore({ sprints: [makeSprint({ id: 3, total: 1 })], tickets: [inSprint(10, 3)] })
    const update = vi.spyOn(ticketsApi, 'update').mockResolvedValue(inSprint(10, null, { version: 2 }))

    await store.moveTicket(10, BACKLOG)

    expect(update).toHaveBeenCalledWith(10, { sprintId: 0 }, 1)
    expect(store.listFor(BACKLOG).ids).toEqual([10])
    expect(store.find(3)!.total).toBe(0)
  })

  it('puts the ticket back where it was when the save fails', async () => {
    const store = await loadedStore({ sprints: [makeSprint({ id: 3 })], tickets: [inSprint(11, null), inSprint(12, null), inSprint(13, null)] })
    vi.spyOn(ticketsApi, 'update').mockRejectedValue(new ApiError(0, 'Network error'))

    const result = await store.moveTicket(12, 3)

    expect(result.ok).toBe(false)
    expect(store.listFor(BACKLOG).ids).toEqual([11, 12, 13])
    expect(store.listFor(3).ids).toEqual([])
    expect(useTicketsStore().byId[12]).toMatchObject({ sprintId: null, sprintName: null })
  })

  it('explains a refusal by the server, such as a sprint completed in the meantime', async () => {
    const store = await loadedStore({ sprints: [makeSprint({ id: 3 })], tickets: [inSprint(11, null)] })
    vi.spyOn(ticketsApi, 'update').mockRejectedValue(
      new ApiError(409, 'Not possible for this sprint', 'Sprint 1 is completed, so tickets can no longer be added to it.'),
    )

    await store.moveTicket(11, 3)

    expect(useToastStore().toasts.at(-1)).toMatchObject({ kind: 'error', message: expect.stringContaining('Sprint 1 is completed') })
    expect(store.listFor(BACKLOG).ids).toEqual([11])
  })

  it('a move within the same list only reorders and sends nothing', async () => {
    const store = await loadedStore({ sprints: [], tickets: [inSprint(11, null), inSprint(12, null), inSprint(13, null)] })
    const update = vi.spyOn(ticketsApi, 'update')

    await store.moveTicket(11, BACKLOG, 2)

    expect(store.listFor(BACKLOG).ids).toEqual([12, 13, 11])
    expect(update).not.toHaveBeenCalled()
  })

  it('addToActive moves a ticket into the running sprint, and says so when there is none', async () => {
    const store = await loadedStore({ sprints: [makeSprint({ id: 2, state: 'Active', name: 'Sprint 2' })], tickets: [inSprint(11, null)] })
    const update = vi.spyOn(ticketsApi, 'update').mockResolvedValue(inSprint(11, 2, { version: 2 }))

    await store.addToActive(11)
    expect(update).toHaveBeenCalledWith(11, { sprintId: 2 }, 1)

    vi.mocked(sprintsApi.list).mockResolvedValue([])
    await store.refresh()
    const result = await store.addToActive(11)
    expect(result.ok).toBe(false)
    expect(useToastStore().toasts.at(-1)).toMatchObject({ kind: 'error', message: 'This project has no active sprint.' })
  })
})

describe('sprints store: sprint lifecycle', () => {
  it('create adds an empty, ready list for the new sprint', async () => {
    const data = { sprints: [] as Sprint[], tickets: [] as Ticket[] }
    const store = await loadedStore(data)
    vi.spyOn(sprintsApi, 'create').mockImplementation(async () => {
      const created = makeSprint({ id: 5, name: 'Sprint 1' })
      data.sprints.push(created)
      return created
    })

    const result = await store.create()

    expect(result.ok).toBe(true)
    expect(store.planned.map((s) => s.name)).toEqual(['Sprint 1'])
    expect(store.listFor(5)).toMatchObject({ ids: [], status: 'ready' })
  })

  it('start reloads the sprints so the started one is active', async () => {
    const data = { sprints: [makeSprint({ id: 3, total: 1 })], tickets: [inSprint(10, 3)] }
    const store = await loadedStore(data)
    vi.spyOn(sprintsApi, 'start').mockImplementation(async (id, dates) => {
      data.sprints[0] = makeSprint({ id, state: 'Active', total: 1, ...dates })
      return data.sprints[0]
    })

    const result = await store.start(3, { startDate: '2026-12-05', endDate: '2026-12-19' })

    expect(result.ok).toBe(true)
    expect(store.active).toMatchObject({ id: 3, endDate: '2026-12-19' })
    expect(projectsApi.list).toHaveBeenCalled() // the switcher shows the active sprint's name
  })

  it('complete reloads the sprint and the list its unfinished tickets went to', async () => {
    const data = {
      sprints: [makeSprint({ id: 2, state: 'Active', name: 'Sprint 2', total: 2, done: 1 })],
      tickets: [inSprint(10, 2, { status: 'Resolved' }), inSprint(11, 2)],
    }
    const store = await loadedStore(data)
    vi.spyOn(sprintsApi, 'complete').mockImplementation(async (id) => {
      data.sprints[0] = makeSprint({ id, state: 'Completed', name: 'Sprint 2', total: 1, done: 1 })
      data.tickets[1] = inSprint(11, null, { version: 2 })
      return { sprint: data.sprints[0], movedTickets: 1, movedTo: 'Backlog' }
    })

    const result = await store.complete(2, null)

    expect(result.ok && result.value.movedTickets).toBe(1)
    expect(sprintsApi.complete).toHaveBeenCalledWith(2, null)
    expect(store.active).toBeNull()
    expect(store.ticketsIn(BACKLOG).map((t) => t.id)).toEqual([11])
    expect(store.ticketsIn(2).map((t) => t.id)).toEqual([10])
    expect(useTicketsStore().byId[11]!.version).toBe(2)
  })

  it('remove drops the sprint and reloads the backlog its tickets returned to', async () => {
    const data = { sprints: [makeSprint({ id: 3, total: 1 })], tickets: [inSprint(10, 3)] }
    const store = await loadedStore(data)
    vi.spyOn(sprintsApi, 'delete').mockImplementation(async () => {
      data.sprints = []
      data.tickets = [inSprint(10, null, { version: 2 })]
    })
    mockApi(data)

    await store.remove(3)

    expect(store.sprints).toEqual([])
    expect(store.ticketsIn(BACKLOG).map((t) => t.id)).toEqual([10])
  })

  it('returns the error and changes nothing when the server refuses', async () => {
    const store = await loadedStore({ sprints: [makeSprint({ id: 3 })], tickets: [] })
    vi.spyOn(sprintsApi, 'start').mockRejectedValue(new ApiError(409, 'Not possible for this sprint', 'Sprint 1 has no tickets.'))

    const result = await store.start(3, { startDate: '2026-12-05', endDate: '2026-12-19' })

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.message).toBe('Sprint 1 has no tickets.')
    expect(store.active).toBeNull()
  })
})

describe('sprints store: staying in step with changes made elsewhere', () => {
  it('moves a ticket between lists when its sprint changed on another page', async () => {
    const store = await loadedStore({ sprints: [makeSprint({ id: 3 })], tickets: [inSprint(11, null), inSprint(12, null)] })
    const tickets = useTicketsStore()

    tickets.upsert(inSprint(11, 3, { version: 2 }))
    store.reconcile()

    expect(store.listFor(3).ids).toEqual([11])
    expect(store.listFor(BACKLOG).ids).toEqual([12])
    expect(store.listFor(BACKLOG).total).toBe(1)
  })

  it('adds a new backlog ticket and removes a deleted one', async () => {
    const store = await loadedStore({ sprints: [], tickets: [inSprint(11, null)] })
    const tickets = useTicketsStore()

    tickets.upsert(inSprint(20, null))
    tickets.forget(11)
    store.reconcile()

    expect(store.listFor(BACKLOG).ids).toEqual([20])
  })
})
