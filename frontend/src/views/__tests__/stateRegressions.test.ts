import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import { dashboardApi } from '@/api/dashboard'
import { projectsApi, sprintsApi } from '@/api/projects'
import { ticketsApi } from '@/api/tickets'
import TicketBoard from '@/components/board/TicketBoard.vue'
import { useBoardStore } from '@/stores/board'
import { useProjectsStore } from '@/stores/projects'
import { useSprintsStore } from '@/stores/sprints'
import { makeTicket } from '@/test/factories'
import type { Project } from '@/types/project'
import type { DashboardSummary } from '@/types/ticket'
import ProjectLayout from '@/views/ProjectLayout.vue'
import ProjectsView from '@/views/ProjectsView.vue'
import TicketsView from '@/views/TicketsView.vue'

const summary: DashboardSummary = {
  byStatus: { open: 1, inProgress: 0, resolved: 0, closed: 0 },
  total: 1,
  unreviewed: 1,
  overdue: 0,
  highOpen: 0,
  unassignedOpen: 1,
  workload: [{ assignee: null, active: 1, high: 0 }],
}

// Unmounted after each test: useNow shares one clock between mounted pages.
const mounted: { unmount: () => void }[] = []

const sup: Project = { id: 1, key: 'SUP', name: 'Support', activeTickets: 3, activeSprintName: null, createdAt: '2026-11-01T09:00:00Z' }

beforeEach(() => {
  setActivePinia(createPinia())
  document.body.innerHTML = ''
  vi.spyOn(projectsApi, 'list').mockResolvedValue([sup])
  vi.spyOn(sprintsApi, 'list').mockResolvedValue([])
  vi.spyOn(dashboardApi, 'summary').mockResolvedValue(summary)
  vi.spyOn(dashboardApi, 'team').mockResolvedValue(['Dana Lee'])
})
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function mountTickets(path: string) {
  const projects = useProjectsStore()
  await projects.load()
  projects.setCurrent('SUP')
  await useSprintsStore().load('SUP')
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/projects/:key/tickets', name: 'tickets', component: TicketsView },
      { path: '/tickets/:id', name: 'ticket-detail', component: { render: () => null } },
    ],
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(TicketsView, { global: { plugins: [router] }, attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

describe('Tickets page stays consistent', () => {
  it('reloads the list after an inline status change, so a row that left the filter goes', async () => {
    const list = vi.spyOn(ticketsApi, 'list').mockResolvedValue({ items: [makeTicket({ id: 5 })], totalCount: 1, page: 1, pageSize: 25 })
    vi.spyOn(ticketsApi, 'update').mockResolvedValue(makeTicket({ id: 5, status: 'Resolved', version: 2 }))
    const wrapper = await mountTickets('/projects/SUP/tickets?status=Open')
    list.mockClear()
    list.mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 25 })

    await wrapper.get('select[aria-label="Status of SUP-5"]').setValue('Resolved')
    await vi.waitFor(() => expect(list).toHaveBeenCalledWith(expect.objectContaining({ status: ['Open'] }), expect.anything()))
    await flushPromises()

    expect(wrapper.find('select[aria-label="Status of SUP-5"]').exists()).toBe(false)
  })

  it('reloads the figures and the rows as time passes, so response badges move on', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const list = vi.spyOn(ticketsApi, 'list').mockResolvedValue({ items: [makeTicket({ id: 5 })], totalCount: 1, page: 1, pageSize: 25 })
    await mountTickets('/projects/SUP/tickets')
    const lists = list.mock.calls.length
    const summaries = vi.mocked(dashboardApi.summary).mock.calls.length

    vi.advanceTimersByTime(60_000)
    await flushPromises()

    expect(list.mock.calls.length).toBe(lists + 1)
    expect(vi.mocked(dashboardApi.summary).mock.calls.length).toBe(summaries + 1)
  })
})

describe('Board with failing columns', () => {
  it('shows the column errors, not "No tickets match these filters", when every column failed', async () => {
    vi.spyOn(ticketsApi, 'list').mockRejectedValue(new ApiError(503, 'Service unavailable'))
    await useBoardStore().load('SUP', 7, { search: 'refund', priority: [], assignee: null })
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
    const wrapper = mount(TicketBoard, { props: { filtersActive: true }, global: { plugins: [router] } })
    await flushPromises()

    expect(wrapper.text()).not.toContain('No tickets match these filters')
    expect(wrapper.text()).toContain("Couldn't load these tickets")
  })
})

describe('project list freshness', () => {
  function router() {
    return createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/projects', name: 'projects', component: ProjectsView },
        {
          path: '/projects/:key',
          component: ProjectLayout,
          props: (route) => ({ projectKey: String(route.params.key) }),
          children: [{ path: 'board', name: 'board', component: { template: '<p>project page</p>' } }],
        },
      ],
    })
  }

  async function mountAt(path: string) {
    const r = router()
    await r.push(path)
    await r.isReady()
    const wrapper = mount({ template: '<RouterView />' }, { global: { plugins: [r] } })
    mounted.push(wrapper)
    await flushPromises()
    return { wrapper, router: r }
  }

  it('coming back to Projects shows the current counts', async () => {
    const { wrapper, router } = await mountAt('/projects')
    expect(wrapper.text()).toContain('3')

    vi.mocked(projectsApi.list).mockResolvedValue([{ ...sup, activeTickets: 2 }])
    await router.push('/projects/SUP/board')
    await router.push('/projects')
    await flushPromises()

    expect(wrapper.text()).toMatch(/2\s*open or in progress/)
  })

  it('looks again before saying a project created elsewhere does not exist', async () => {
    const { wrapper, router } = await mountAt('/projects')
    const created: Project = { id: 2, key: 'NEW', name: 'New team', activeTickets: 0, activeSprintName: null, createdAt: '2026-12-06T09:00:00Z' }
    vi.mocked(projectsApi.list).mockResolvedValue([sup, created])

    await router.push('/projects/NEW/board')
    await flushPromises()

    expect(wrapper.text()).toBe('project page')
    expect(wrapper.text()).not.toContain('Project not found')
  })
})

describe('second review round: Tickets page', () => {
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
  const rows = (ids: number[], overrides: Record<number, Partial<Parameters<typeof makeTicket>[0]>> = {}) => ({
    items: ids.map((id) => makeTicket({ id, title: `Ticket ${id}`, ...overrides[id] })),
    totalCount: ids.length,
    page: 1,
    pageSize: 25,
  })

  it('keeps keyboard focus on the status control: the re-sorting reload waits until focus leaves the table', async () => {
    const list = vi.spyOn(ticketsApi, 'list').mockResolvedValue(rows([5, 6, 7]))
    vi.spyOn(ticketsApi, 'update').mockResolvedValue(makeTicket({ id: 5, title: 'Ticket 5', status: 'Resolved', version: 2 }))
    const wrapper = await mountTickets('/projects/SUP/tickets')
    list.mockClear()
    list.mockResolvedValue(rows([6, 7, 5], { 5: { status: 'Resolved', version: 2 } }))

    const select = wrapper.get('select[aria-label="Status of SUP-5"]')
    ;(select.element as HTMLSelectElement).focus()
    await select.setValue('Resolved')
    await flushPromises()
    await wait(400)
    await flushPromises()

    expect(list).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(select.element)

    // Leaving the table lets the reload run; the rows move while nobody is working in them.
    wrapper.findAll('button').find((b) => b.text().includes('New ticket'))!.element.focus()
    await flushPromises()
    expect(list).toHaveBeenCalledOnce()
    expect(wrapper.findAll('select[aria-label^="Status of"]').map((s) => s.attributes('aria-label'))).toEqual([
      'Status of SUP-6',
      'Status of SUP-7',
      'Status of SUP-5',
    ])
  })

  it('a create sends one list request, not two', async () => {
    const list = vi.spyOn(ticketsApi, 'list').mockResolvedValue(rows([5]))
    vi.spyOn(ticketsApi, 'create').mockResolvedValue(makeTicket({ id: 9 }))
    await mountTickets('/projects/SUP/tickets')
    list.mockClear()

    const { useTicketsStore } = await import('@/stores/tickets')
    await useTicketsStore().createTicket({
      title: 'New one',
      description: 'd',
      customerName: 'c',
      customerEmail: 'c@d.co',
      priority: 'Low',
      assignee: null,
      projectKey: 'SUP',
    })
    await wait(400)
    await flushPromises()

    expect(list).toHaveBeenCalledOnce()
  })

  it('a delete sends one list request once it goes through, and focus moves to the row that took its place', async () => {
    const list = vi.spyOn(ticketsApi, 'list').mockResolvedValue(rows([5, 6, 7]))
    vi.spyOn(ticketsApi, 'delete').mockResolvedValue(undefined)
    const wrapper = await mountTickets('/projects/SUP/tickets')
    list.mockClear()

    const del = wrapper.get('button[aria-label="Delete SUP-6"]')
    ;(del.element as HTMLButtonElement).focus()
    await del.trigger('click')
    await flushPromises()
    const confirm = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Delete ticket'))!
    confirm.click()
    await flushPromises()

    expect(document.activeElement?.textContent?.trim()).toBe('Ticket 7')

    // The Undo window ends (the message is dismissed): one request refills the page.
    const { useToastStore } = await import('@/stores/toasts')
    const toasts = useToastStore()
    wrapper.findAll('button').find((b) => b.text().includes('New ticket'))!.element.focus() // out of the table, so the reload isn't held back
    toasts.dismiss(toasts.toasts.find((t) => t.message === 'SUP-6 deleted')!.id)
    await flushPromises()
    await wait(400)
    await flushPromises()
    expect(list).toHaveBeenCalledOnce()
  })
})

describe('second review round: titles and not found', () => {
  it('a missing project names itself in the title and has a page heading', async () => {
    const r = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/projects', name: 'projects', component: { render: () => null } },
        {
          path: '/projects/:key',
          component: ProjectLayout,
          props: (route) => ({ projectKey: String(route.params.key) }),
          children: [{ path: 'board', name: 'board', component: { template: '<p>project page</p>' } }],
        },
      ],
    })
    await r.push('/projects/NOPE/board')
    await r.isReady()
    const wrapper = mount({ template: '<RouterView />' }, { global: { plugins: [r] } })
    mounted.push(wrapper)
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('Project not found')
    expect(document.title).toBe('Project not found · Support Desk')
  })

  it('a query-only navigation keeps the title the page set (the ticket title survives ?edit=1)', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const { default: router } = await import('@/router')
    await useProjectsStore().load()
    await router.push('/projects/SUP/tickets')
    expect(document.title).toBe('Tickets · Support · Support Desk')

    document.title = 'SUP-5 Cannot log in · Support Desk'
    await router.replace({ query: { edit: '1' } })
    expect(document.title).toBe('SUP-5 Cannot log in · Support Desk')

    await router.push('/projects/SUP/board')
    expect(document.title).toBe('Board · Support · Support Desk')
  })
})

describe('second review round: side panel delete', () => {
  it('focus goes to the page content, not <body>, when the ticket that opened the panel was deleted from it', async () => {
    const { defineComponent, h } = await import('vue')
    const { RouterLink, RouterView } = await import('vue-router')
    const { default: TicketDrawer } = await import('@/components/ticket-detail/TicketDrawer.vue')
    const { useOpenTicket, useTicketLink } = await import('@/composables/useTicketLink')
    const { useTicketsStore } = await import('@/stores/tickets')
    vi.spyOn(ticketsApi, 'get').mockImplementation(async (id) => makeTicket({ id }))
    vi.spyOn(ticketsApi, 'activity').mockResolvedValue([])
    vi.spyOn(ticketsApi, 'list').mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 6 })
    const tickets = useTicketsStore()

    const Page = defineComponent({
      setup() {
        const link = useTicketLink()
        const open = useOpenTicket()
        return () =>
          h('main', { id: 'main', tabindex: -1 }, [
            tickets.isPendingDelete(5) ? null : h(RouterLink, { to: link({ id: 5, projectKey: 'SUP' }), 'data-test': 'card' }, () => 'SUP-5'),
            h(TicketDrawer, { ticketId: open.id.value, onClose: open.close }),
          ])
      },
    })
    const projects = useProjectsStore()
    await projects.load()
    projects.setCurrent('SUP')
    const r = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/projects/:key/board', name: 'board', component: Page },
        { path: '/tickets/:id', name: 'ticket-detail', component: { render: () => null } },
      ],
    })
    await r.push('/projects/SUP/board')
    const wrapper = mount({ render: () => h(RouterView) }, { global: { plugins: [r] }, attachTo: document.body })
    mounted.push(wrapper)
    await flushPromises()

    const card = wrapper.get('[data-test="card"]')
    ;(card.element as HTMLElement).focus()
    await card.trigger('click')
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()

    // What the panel's delete does: ask to close (a navigation, so it lands later), then hide the ticket.
    void r.push('/projects/SUP/board')
    tickets.deleteTicket(5)
    await flushPromises()

    expect(document.activeElement?.id).toBe('main')
  })
})

describe('second review round: ticket page delete', () => {
  it('leaves for the project page and puts focus on its content, not <body>', async () => {
    const { h } = await import('vue')
    const { RouterView } = await import('vue-router')
    const { default: TicketDetailView } = await import('@/views/TicketDetailView.vue')
    vi.spyOn(ticketsApi, 'get').mockImplementation(async (id) => makeTicket({ id }))
    vi.spyOn(ticketsApi, 'activity').mockResolvedValue([])
    vi.spyOn(ticketsApi, 'list').mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 6 })
    const r = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/projects', name: 'projects', component: { render: () => null } },
        { path: '/projects/:key/board', name: 'board', component: { render: () => h('p', 'board') } },
        { path: '/tickets/:id', name: 'ticket-detail', component: TicketDetailView, props: (route) => ({ id: Number(route.params.id) }) },
      ],
    })
    await r.push('/tickets/5')
    const wrapper = mount(
      { render: () => h('main', { id: 'main', tabindex: -1 }, [h(RouterView)]) },
      { global: { plugins: [r] }, attachTo: document.body },
    )
    mounted.push(wrapper)
    await flushPromises()

    wrapper.findAll('button').find((b) => b.text() === 'Delete')!.element.click()
    await flushPromises()
    Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Delete ticket'))!.click()
    await flushPromises()

    expect(r.currentRoute.value.name).toBe('board')
    expect(document.activeElement?.id).toBe('main')
  })
})

describe('customer filter on the board', () => {
  it('is ignored, like the other list-only filters: a shared Tickets link does not narrow the board', async () => {
    const { default: BoardView } = await import('@/views/BoardView.vue')
    const active = {
      id: 7,
      projectKey: 'SUP',
      name: 'Sprint 7',
      goal: null,
      startDate: '2026-12-01',
      endDate: '2026-12-15',
      state: 'Active' as const,
      total: 1,
      done: 0,
      totalPoints: 0,
      donePoints: 0,
      createdAt: '2026-11-30T09:00:00Z',
      completedAt: null,
    }
    vi.spyOn(sprintsApi, 'list').mockResolvedValue([active])
    vi.spyOn(sprintsApi, 'burndown').mockRejectedValue(new ApiError(503, 'Service unavailable'))
    const list = vi.spyOn(ticketsApi, 'list').mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 50 })
    const projects = useProjectsStore()
    await projects.load()
    projects.setCurrent('SUP')
    await useSprintsStore().load('SUP')
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/projects/:key/board', name: 'board', component: BoardView },
        { path: '/projects/:key/backlog', name: 'backlog', component: { render: () => null } },
        { path: '/tickets/:id', name: 'ticket-detail', component: { render: () => null } },
      ],
    })
    await router.push('/projects/SUP/board?customer=maria@northwind.example&label=payments&priority=High')
    await router.isReady()
    const wrapper = mount(BoardView, { global: { plugins: [router] }, attachTo: document.body })
    mounted.push(wrapper)
    await flushPromises()

    expect(list).toHaveBeenCalled()
    for (const [query] of list.mock.calls) {
      expect(query).not.toHaveProperty('customer')
      expect(query).not.toHaveProperty('label')
      expect(query.priority).toEqual(['High'])
    }
    expect(wrapper.findAll('option').some((o) => o.text() === 'Any customer')).toBe(false)
  })
})
