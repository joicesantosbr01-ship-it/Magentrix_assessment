import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { dashboardApi } from '@/api/dashboard'
import { projectsApi, sprintsApi } from '@/api/projects'
import { ticketsApi } from '@/api/tickets'
import { useProjectsStore } from '@/stores/projects'
import { useSprintsStore } from '@/stores/sprints'
import TicketsView from '@/views/TicketsView.vue'
import { makeTicket } from '@/test/factories'
import type { Project, Sprint } from '@/types/project'
import type { DashboardSummary } from '@/types/ticket'

const summary: DashboardSummary = {
  byStatus: { open: 11, inProgress: 12, resolved: 14, closed: 23 },
  total: 60,
  unreviewed: 8,
  overdue: 4,
  highOpen: 7,
  unassignedOpen: 8,
  workload: [
    { assignee: null, active: 8, high: 3 },
    { assignee: 'Dana Lee', active: 5, high: 2 },
  ],
}

const project: Project = { id: 1, key: 'SUP', name: 'Support', activeTickets: 23, activeSprintName: 'Sprint 2', createdAt: '2026-11-01T09:00:00Z' }
const activeSprint: Sprint = {
  id: 2,
  projectKey: 'SUP',
  name: 'Sprint 2',
  totalPoints: 0,
  donePoints: 0,
  goal: null,
  startDate: '2026-12-01',
  endDate: '2026-12-15',
  state: 'Active',
  total: 3,
  done: 1,
  createdAt: '2026-11-30T09:00:00Z',
  completedAt: null,
}

async function mountTickets(path = '/projects/SUP/tickets') {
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
  await flushPromises()
  return { wrapper, router }
}

function button(wrapper: Awaited<ReturnType<typeof mountTickets>>['wrapper'], text: string) {
  return wrapper.findAll('button').find((b) => b.text().includes(text))!
}

describe('TicketsView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.innerHTML = ''
    vi.spyOn(projectsApi, 'list').mockResolvedValue([project])
    vi.spyOn(sprintsApi, 'list').mockResolvedValue([activeSprint])
    vi.spyOn(dashboardApi, 'summary').mockResolvedValue(summary)
    vi.spyOn(dashboardApi, 'team').mockResolvedValue(['Alex Morgan', 'Dana Lee', 'Sam Patel'])
    vi.spyOn(ticketsApi, 'list').mockResolvedValue({ items: [makeTicket({ id: 5 })], totalCount: 1, page: 1, pageSize: 25 })
  })

  it('asks for the current project’s figures and tickets', async () => {
    const { wrapper } = await mountTickets()

    expect(wrapper.get('h1').text()).toBe('Support tickets')
    expect(dashboardApi.summary).toHaveBeenCalledWith('SUP', expect.anything())
    expect(ticketsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ project: 'SUP' }), expect.anything())
  })

  it('shows the needs-attention figures in one strip, with a sentence and the workload per person', async () => {
    const { wrapper } = await mountTickets()
    const strip = wrapper.get('section[aria-labelledby="attention-heading"]')

    const figures = strip.findAll('button').map((b) => b.text())
    expect(figures).toHaveLength(4)
    expect(figures[0]).toMatch(/^8\s*Unreviewed\s*Open, untouched since it came in$/)
    expect(figures[1]).toMatch(/^4\s*Past response target\s*First response is late$/)
    expect(figures[2]).toMatch(/^7\s*High priority open/)
    expect(figures[3]).toMatch(/^8\s*Unassigned open/)
    expect(wrapper.text()).toContain('4 tickets are past the response target and 8 tickets haven’t been reviewed.')
    expect(wrapper.find('button[aria-label="Dana Lee: 5 active, 2 high priority"]').exists()).toBe(true)
    expect(wrapper.find('button[aria-label="Unassigned: 8 active, 3 high priority"]').exists()).toBe(true)
  })

  it('a figure sets the view in the URL (clearing other filters, so the list matches its count) and selecting it again clears it', async () => {
    const { wrapper, router } = await mountTickets('/projects/SUP/tickets?status=Open&page=2')
    const strip = wrapper.get('section[aria-labelledby="attention-heading"]')
    const overdue = strip.findAll('button').find((b) => b.text().includes('Past response target'))!

    await overdue.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ view: 'Overdue' })
    expect(overdue.attributes('aria-pressed')).toBe('true')
    const tab = wrapper.get('[aria-label="Saved views"]').findAll('button').find((b) => b.text().includes('Past response target'))!
    expect(tab.attributes('aria-pressed')).toBe('true')
    expect(ticketsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ view: 'Overdue', page: 1, project: 'SUP' }), expect.anything())

    await overdue.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({})
  })

  it('a saved-view tab and an assignee quick filter (open and in progress, as it counts) narrow the list, and toggle off', async () => {
    const { wrapper, router } = await mountTickets()

    await button(wrapper, 'Unassigned open 8').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ view: 'Unassigned' })

    const dana = wrapper.get('button[aria-label="Dana Lee: 5 active, 2 high priority"]')
    await dana.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ view: 'Unassigned', assignee: 'Dana Lee', status: ['Open', 'InProgress'] })

    await dana.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ view: 'Unassigned' })
  })

  it('the sprint filter is kept in the URL and sent to the API', async () => {
    const { wrapper, router } = await mountTickets()
    const sprint = wrapper.findAll('select').find((s) => s.findAll('option').some((o) => o.text() === 'Backlog'))!

    await sprint.setValue('none')
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ sprint: 'none' })
    expect(ticketsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ sprint: 'none' }), expect.anything())
  })

  it('offers the project’s customers; picking one is kept in the URL and sent to the API', async () => {
    const customers = vi.spyOn(projectsApi, 'customers').mockResolvedValue([{ name: 'Maria Garcia', email: 'Maria@Northwind.example', ticketCount: 3, activeCount: 1 }])
    const { wrapper, router } = await mountTickets()
    const customer = wrapper.findAll('select').find((s) => s.findAll('option').some((o) => o.text() === 'Any customer'))!

    expect(customers).toHaveBeenCalledWith('SUP')
    expect(customer.findAll('option').map((o) => o.text())).toEqual(['Any customer', 'Maria Garcia'])

    await customer.setValue('Maria@Northwind.example')
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ customer: 'Maria@Northwind.example' })
    expect(ticketsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ customer: 'Maria@Northwind.example', project: 'SUP' }), expect.anything())
    expect(button(wrapper, 'Clear all filters').exists()).toBe(true)
  })

  it('reloads the counts after an inline status change', async () => {
    vi.spyOn(ticketsApi, 'update').mockResolvedValue(makeTicket({ id: 5, status: 'Resolved', version: 2 }))
    const { wrapper } = await mountTickets()
    expect(dashboardApi.summary).toHaveBeenCalledTimes(1)

    await wrapper.get('select[aria-label="Status of SUP-5"]').setValue('Resolved')
    await flushPromises()

    expect(dashboardApi.summary).toHaveBeenCalledTimes(2)
  })

  it('a row outside the active sprint offers "Add to active sprint", which saves the sprint', async () => {
    const update = vi.spyOn(ticketsApi, 'update').mockResolvedValue(makeTicket({ id: 5, sprintId: 2, sprintName: 'Sprint 2', version: 2 }))
    const { wrapper } = await mountTickets()
    expect(wrapper.text()).toContain('Backlog')

    await wrapper.get('button[aria-label="Add SUP-5 to the active sprint"]').trigger('click')
    await flushPromises()

    expect(update).toHaveBeenCalledWith(5, { sprintId: 2 }, 1)
    expect(wrapper.find('button[aria-label="Add SUP-5 to the active sprint"]').exists()).toBe(false)
  })
})
