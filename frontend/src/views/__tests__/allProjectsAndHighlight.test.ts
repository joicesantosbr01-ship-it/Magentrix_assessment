import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { customersApi } from '@/api/customers'
import { dashboardApi } from '@/api/dashboard'
import { labelsApi } from '@/api/labels'
import { projectsApi } from '@/api/projects'
import { ticketsApi } from '@/api/tickets'
import { useCustomersStore } from '@/stores/customers'
import { useLabelsStore } from '@/stores/labels'
import { useProjectsStore } from '@/stores/projects'
import { projectColour } from '@/utils/projectColour'
import { makeTicket } from '@/test/factories'
import { apiProjectKey, isAllProjects, type Project } from '@/types/project'
import type { CustomerOverview } from '@/types/customer'
import type { Ticket, TicketStatus } from '@/types/ticket'
import BoardView from '@/views/BoardView.vue'

const billing: Project = { id: 1, key: 'BILL', name: 'Billing', activeTickets: 8, createdAt: '2026-11-01T09:00:00Z' }
const technical: Project = { id: 2, key: 'TECH', name: 'Technical', activeTickets: 11, createdAt: '2026-11-01T09:00:00Z' }

const mounted: { unmount: () => void }[] = []

const ticket = (id: number, status: TicketStatus, name: string, email: string, projectKey: string): Ticket =>
  makeTicket({ id, status, customerName: name, customerEmail: email, projectKey, key: `${projectKey}-${id}`, title: `Ticket ${id}` })

const priya = (id: number, status: TicketStatus, projectKey: string) => ticket(id, status, 'Priya Nair', 'priya@northwind.io', projectKey)
const marco = (id: number, status: TicketStatus, projectKey: string) => ticket(id, status, 'Marco Ruiz', 'm.ruiz@helios.dev', projectKey)

const everyTicket = [priya(1, 'Open', 'BILL'), marco(2, 'Open', 'TECH'), priya(3, 'InProgress', 'TECH'), marco(4, 'Resolved', 'BILL')]

beforeEach(() => {
  setActivePinia(createPinia())
  document.body.innerHTML = ''
  localStorage.clear()
  vi.spyOn(projectsApi, 'list').mockResolvedValue([billing, technical])
  vi.spyOn(dashboardApi, 'team').mockResolvedValue([])
  vi.spyOn(labelsApi, 'list').mockResolvedValue([])
  vi.spyOn(ticketsApi, 'list').mockImplementation(async (query) => {
    const items = everyTicket.filter((t) => t.status === query.status?.[0])
    return { items, totalCount: items.length, page: 1, pageSize: 50 }
  })
  // jsdom has no layout: the board scrolls its first highlighted card into view.
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  vi.restoreAllMocks()
})

async function mountBoard(path: string) {
  const projects = useProjectsStore()
  await projects.load()
  projects.setCurrent('ALL')
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/projects/:key/board', name: 'board', component: BoardView },
      { path: '/projects/:key/tickets', name: 'tickets', component: { render: () => null } },
      { path: '/tickets/:id', name: 'ticket-detail', component: { render: () => null } },
    ],
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(BoardView, { global: { plugins: [router] }, attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, router }
}

describe('the all-projects view', () => {
  it('knows the reserved key in any letter case, and asks the API for no project', () => {
    expect(isAllProjects('ALL')).toBe(true)
    expect(isAllProjects('all')).toBe(true)
    expect(isAllProjects('ALLY')).toBe(false)
    expect(apiProjectKey('all')).toBeNull()
    expect(apiProjectKey('BILL')).toBe('BILL')
    expect(apiProjectKey(null)).toBeNull()
  })

  it('is a project of its own in the store, counting every project, but not in the list', async () => {
    const projects = useProjectsStore()
    await projects.load()

    expect(projects.find('all')).toMatchObject({ key: 'ALL', name: 'All projects', activeTickets: 19 })
    expect(projects.list.map((p) => p.key)).toEqual(['BILL', 'TECH'])
    projects.setCurrent('all')
    expect(projects.current?.name).toBe('All projects')
    expect(projects.preferredKey()).toBe('ALL') // the view used last is the one "/" returns to
  })

  it('shows tickets of every project on the board, asking the API for no project', async () => {
    const { wrapper } = await mountBoard('/projects/ALL/board')

    for (const [query] of vi.mocked(ticketsApi.list).mock.calls) expect(query.project).toBeNull()
    expect(wrapper.text()).toContain('All projects board')
    const labels = wrapper.findAll('[data-card]').map((c) => c.attributes('aria-label')!)
    expect(labels.some((l) => l.startsWith('BILL-1,'))).toBe(true)
    expect(labels.some((l) => l.startsWith('TECH-2,'))).toBe(true)
  })

  it('asks the dashboard, the labels and the customer filter for all tickets', async () => {
    const summary = vi.spyOn(dashboardApi, 'summary').mockResolvedValue({
      byStatus: { open: 0, inProgress: 0, resolved: 0, closed: 0 },
      total: 0,
      unreviewed: 0,
      overdue: 0,
      highOpen: 0,
      unassignedOpen: 0,
      workload: [],
    })
    const overview = { name: 'Priya Nair', email: 'priya@northwind.io', ticketCount: 2, statuses: { open: 1, inProgress: 1, resolved: 0, closed: 0 } }
    vi.spyOn(customersApi, 'list').mockResolvedValue([overview as CustomerOverview])
    vi.spyOn(labelsApi, 'list').mockResolvedValue(['mobile', 'payments'])
    const projects = useProjectsStore()
    await projects.load()
    projects.setCurrent('ALL')

    const { useDashboardStore } = await import('@/stores/dashboard')
    await useDashboardStore().refresh()
    const labels = useLabelsStore()
    const customers = useCustomersStore()
    await Promise.all([labels.load('ALL'), customers.load('ALL')])

    expect(summary).toHaveBeenCalledWith(null, expect.anything())
    expect(labels.forProject('ALL')).toEqual(['mobile', 'payments'])
    expect(customers.forProject('ALL')).toEqual([{ name: 'Priya Nair', email: 'priya@northwind.io', ticketCount: 2, activeCount: 2 }])
  })
})

describe('the project corner on the board', () => {
  it("puts every card's own project in its corner, in the colour of that project", async () => {
    const { wrapper } = await mountBoard('/projects/ALL/board')

    const cards = wrapper.findAll('li[data-ticket-id]')
    expect(cards).toHaveLength(4)
    for (const card of cards) {
      const id = Number(card.attributes('data-ticket-id'))
      const project = everyTicket.find((t) => t.id === id)!.projectKey
      const corner = card.get('[data-project-corner]')
      expect(corner.text()).toBe(project)
      expect((corner.element as HTMLElement).style.getPropertyValue('--corner')).toBe(projectColour(project))
    }
    // Billing and Technical tickets are told apart by colour as well as by text.
    const colour = (id: number) =>
      (wrapper.get(`li[data-ticket-id="${id}"] [data-project-corner]`).element as HTMLElement).style.getPropertyValue('--corner')
    expect(colour(1)).not.toBe(colour(2))
    expect(colour(1)).toBe(colour(4)) // both BILL
  })

  it('does not change with the customer highlight', async () => {
    const { wrapper } = await mountBoard('/projects/ALL/board?customer=priya@northwind.io')

    expect(wrapper.findAll('[data-project-corner]')).toHaveLength(4)
  })
})

describe('highlighting a customer on the board', () => {
  const classesOfCards = (wrapper: ReturnType<typeof mount>) =>
    wrapper.findAll('[data-card]').map((c) => [c.attributes('aria-label')!.split(',')[0], c.classes().sort()])

  it('marks their cards and only theirs, whatever the letter case of the address', async () => {
    const { wrapper } = await mountBoard('/projects/ALL/board?customer=PRIYA@northwind.io')

    expect(wrapper.findAll('[data-card]')).toHaveLength(4)
    const mine = wrapper.findAll('[data-card].is-highlighted')
    expect(mine.map((c) => c.attributes('aria-label')!.split(',')[0])).toEqual(['BILL-1', 'TECH-3'])
    for (const card of mine) expect(card.attributes('aria-label')).toContain("highlighted: Priya Nair's ticket")
    expect(wrapper.findAll('li[data-highlighted]')).toHaveLength(2)
  })

  it('changes nothing else: every other card has exactly the classes it has with no highlight, and none gets bigger', async () => {
    const plain = await mountBoard('/projects/ALL/board')
    const before = classesOfCards(plain.wrapper)
    plain.wrapper.unmount()

    const { wrapper } = await mountBoard('/projects/ALL/board?customer=priya@northwind.io')
    const after = classesOfCards(wrapper)

    const others = after.filter(([key]) => key === 'ECH-2' || key === 'BILL-4' || key === 'TECH-2')
    expect(others.length).toBe(2)
    for (const [key, classes] of others) expect(classes).toEqual(before.find(([k]) => k === key)![1])
    const others$ = wrapper.findAll('[data-card]:not(.is-highlighted)')
    for (const card of others$) {
      expect(card.classes()).not.toContain('is-dimmed')
      expect(card.classes().filter((c) => c.startsWith('animate-'))).toEqual([]) // no animation on the others
    }
    // A highlighted card differs from its plain self by the highlight and its settle animation, nothing that resizes it.
    const mine = wrapper.findAll('[data-card].is-highlighted')[0]!
    expect(
      mine
        .classes()
        .filter((c) => !before[0]![1].includes(c))
        .sort(),
    ).toEqual(['animate-spot', 'is-highlighted'])
  })

  it('plays the settle animation only on highlighted cards, and not again when the board refreshes', async () => {
    const { wrapper } = await mountBoard('/projects/ALL/board?customer=priya@northwind.io')

    expect(wrapper.findAll('[data-card].animate-spot')).toHaveLength(2)
    expect(wrapper.findAll('[data-card]:not(.is-highlighted).animate-spot')).toHaveLength(0)
    // The class stays on the cards, and the animation does not replay while it does: it runs when the class is added.
    const { useBoardStore } = await import('@/stores/board')
    await useBoardStore().refreshCards()
    await flushPromises()
    expect(wrapper.findAll('[data-card].animate-spot')).toHaveLength(2)
  })

  it('lets the manager stop the pulsing and start it again, and remembers the choice', async () => {
    const { wrapper } = await mountBoard('/projects/ALL/board?customer=priya@northwind.io')
    const toggle = () => wrapper.get('[data-pulse-toggle]')
    const board = () => wrapper.get('[data-pulse]')

    expect(board().attributes('data-pulse')).toBe('on')
    expect(toggle().text()).toBe('Stop pulsing')

    await toggle().trigger('click')
    expect(board().attributes('data-pulse')).toBe('off')
    expect(toggle().text()).toBe('Pulse')
    expect(localStorage.getItem('supportdesk.board.pulse')).toBe('false')
    // Stopping only switches the movement off: the border and the ribbon stay.
    expect(wrapper.findAll('[data-card].is-highlighted')).toHaveLength(2)

    await toggle().trigger('click')
    expect(board().attributes('data-pulse')).toBe('on')
    expect(localStorage.getItem('supportdesk.board.pulse')).toBe('true')
  })

  it('opens with the pulsing off for someone who stopped it earlier', async () => {
    localStorage.setItem('supportdesk.board.pulse', 'false')
    const { wrapper } = await mountBoard('/projects/ALL/board?customer=priya@northwind.io')

    expect(wrapper.get('[data-pulse]').attributes('data-pulse')).toBe('off')
    expect(wrapper.get('[data-pulse-toggle]').text()).toBe('Pulse')
  })

  it('says it in words: the bar names the customer and counts their tickets, each column counts its own', async () => {
    const { wrapper } = await mountBoard('/projects/ALL/board?customer=priya@northwind.io')

    const bar = wrapper.get('[data-highlight-bar]')
    expect(bar.text()).toContain('Priya Nair')
    expect(bar.text()).toContain('2 tickets highlighted on the board.')
    expect(bar.text()).not.toContain('At least')
    const headers = wrapper.findAll('section header').map((h) => h.text())
    expect(headers[0]).toContain('1 highlighted') // Open
    expect(headers[1]).toContain('1 highlighted') // In progress
    expect(headers[2]).not.toContain('highlighted') // Resolved: none of hers
  })

  it('says "At least" while a column has more tickets to load', async () => {
    vi.mocked(ticketsApi.list).mockImplementation(async (query) => {
      const items = everyTicket.filter((t) => t.status === query.status?.[0])
      return { items, totalCount: items.length + (query.status?.[0] === 'Closed' ? 30 : 0), page: 1, pageSize: 50 }
    })
    const { wrapper } = await mountBoard('/projects/ALL/board?customer=priya@northwind.io')

    expect(wrapper.get('[data-highlight-bar]').text()).toContain('At least 2 tickets highlighted on the board.')
  })

  it('links to their tickets in the list and clears the highlight, leaving other filters alone', async () => {
    const { wrapper, router } = await mountBoard('/projects/ALL/board?customer=priya@northwind.io&priority=High')

    expect(wrapper.get('[data-highlight-bar] a').attributes('href')).toBe('/projects/ALL/tickets?customer=priya@northwind.io')
    await wrapper
      .get('[data-highlight-bar]')
      .findAll('button')
      .find((b) => b.text() === 'Clear highlight')!
      .trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ priority: 'High' })
    expect(wrapper.find('[data-highlight-bar]').exists()).toBe(false)
    expect(wrapper.findAll('.is-highlighted')).toHaveLength(0)
  })

  it('keeps keyboard focus on the page when Clear removes the bar that had it', async () => {
    const { wrapper } = await mountBoard('/projects/ALL/board?customer=priya@northwind.io')
    const main = document.createElement('main')
    main.id = 'main'
    main.tabIndex = -1
    document.body.append(main)
    const clear = wrapper
      .get('[data-highlight-bar]')
      .findAll('button')
      .find((b) => b.text() === 'Clear highlight')!
    ;(clear.element as HTMLButtonElement).focus()

    await clear.trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-highlight-bar]').exists()).toBe(false)
    expect(document.activeElement).toBe(main)
  })

  it('works together with the board filters: a filter that leaves none of theirs says so and changes no card', async () => {
    const { wrapper } = await mountBoard('/projects/ALL/board?customer=nobody@example.com')

    expect(wrapper.get('[data-highlight-bar]').text()).toContain('None of their tickets match the filters.')
    expect(wrapper.findAll('.is-highlighted')).toHaveLength(0)
    expect(wrapper.findAll('[data-card]')).toHaveLength(4)
  })

  it('draws no highlight without a customer in the address', async () => {
    const { wrapper } = await mountBoard('/projects/ALL/board')

    expect(wrapper.find('[data-highlight-bar]').exists()).toBe(false)
    expect(wrapper.findAll('.is-highlighted')).toHaveLength(0)
  })
})

describe('centring the highlighted card', () => {
  it('scrolls the first highlighted card to the middle, across and down, once the board has loaded', async () => {
    const scroll = vi.mocked(Element.prototype.scrollIntoView)
    const { wrapper } = await mountBoard('/projects/ALL/board?customer=priya@northwind.io')

    expect(scroll).toHaveBeenCalledTimes(1)
    expect(scroll).toHaveBeenCalledWith({ block: 'center', inline: 'center', behavior: expect.stringMatching(/^(smooth|auto)$/) })
    const target = scroll.mock.contexts[0] as HTMLElement
    expect(target.getAttribute('data-ticket-id')).toBe('1') // the first of hers, in the first column
    expect(wrapper.element.contains(target)).toBe(true)
  })

  it('jumps instead of gliding when the user prefers reduced motion', async () => {
    // jsdom has no matchMedia; it is added for this test only.
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true }) })
    try {
      await mountBoard('/projects/ALL/board?customer=priya@northwind.io')

      expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'auto' }))
    } finally {
      Reflect.deleteProperty(window, 'matchMedia')
    }
  })

  it.each([
    ['no customer', '/projects/ALL/board'],
    ['a customer with nothing on the board', '/projects/ALL/board?customer=nobody@example.com'],
  ])('does not scroll for %s', async (_name, path) => {
    await mountBoard(path)

    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
  })

  it('does not scroll again when only another filter changes', async () => {
    const { router } = await mountBoard('/projects/ALL/board?customer=priya@northwind.io')
    await router.push('/projects/ALL/board?customer=priya@northwind.io&priority=High')
    await flushPromises()

    expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1)
  })
})
