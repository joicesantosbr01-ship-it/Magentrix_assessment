import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { dashboardApi } from '@/api/dashboard'
import { projectsApi } from '@/api/projects'
import { ticketsApi } from '@/api/tickets'
import { useProjectsStore } from '@/stores/projects'
import TicketsView from '@/views/TicketsView.vue'
import { makeTicket } from '@/test/factories'
import type { Project } from '@/types/project'
import type { DashboardSummary } from '@/types/ticket'

// A page left mounted would keep listening for the keyboard shortcuts of the next test.
enableAutoUnmount(afterEach)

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

const project: Project = { id: 1, key: 'SUP', name: 'Support', activeTickets: 23, createdAt: '2026-11-01T09:00:00Z' }
async function mountTickets(path = '/projects/SUP/tickets') {
  const projects = useProjectsStore()
  await projects.load()
  projects.setCurrent('SUP')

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
    expect(ticketsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ view: 'Overdue', page: 1, project: 'SUP' }), expect.anything())

    await overdue.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({})
  })

  it('shows a view from a shared link on its figure', async () => {
    const { wrapper } = await mountTickets('/projects/SUP/tickets?view=High')
    const pressed = wrapper.get('section[aria-labelledby="attention-heading"]').findAll('button[aria-pressed="true"]')

    expect(pressed.map((b) => b.text())).toEqual([expect.stringContaining('High priority open')])
  })

  it('an assignee quick filter (open and in progress, as it counts) narrows the list, and toggles off', async () => {
    const { wrapper, router } = await mountTickets('/projects/SUP/tickets?view=Unassigned')

    const dana = wrapper.get('button[aria-label="Dana Lee: 5 active, 2 high priority"]')
    await dana.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ view: 'Unassigned', assignee: 'Dana Lee', status: ['Open', 'InProgress'] })

    await dana.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ view: 'Unassigned' })
  })

  it('offers the project’s customers; picking one is kept in the URL and sent to the API', async () => {
    const customers = vi
      .spyOn(projectsApi, 'customers')
      .mockResolvedValue([{ name: 'Maria Garcia', email: 'Maria@Northwind.example', ticketCount: 3, activeCount: 1 }])
    const { wrapper, router } = await mountTickets()
    const customer = wrapper.findAll('select').find((s) => s.findAll('option').some((o) => o.text() === 'Any customer'))!

    expect(customers).toHaveBeenCalledWith('SUP')
    expect(customer.findAll('option').map((o) => o.text())).toEqual(['Any customer', 'Maria Garcia'])

    await customer.setValue('Maria@Northwind.example')
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ customer: 'Maria@Northwind.example' })
    expect(ticketsApi.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ customer: 'Maria@Northwind.example', project: 'SUP' }),
      expect.anything(),
    )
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
})

describe('TicketsView: triage helpers', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.innerHTML = ''
    localStorage.clear()
    vi.spyOn(projectsApi, 'list').mockResolvedValue([project])
    vi.spyOn(dashboardApi, 'summary').mockResolvedValue(summary)
    vi.spyOn(dashboardApi, 'team').mockResolvedValue(['Dana Lee'])
    vi.spyOn(ticketsApi, 'list').mockResolvedValue({
      items: [makeTicket({ id: 5, responseState: 'Overdue' }), makeTicket({ id: 6, responseState: 'OnTrack' })],
      totalCount: 2,
      page: 1,
      pageSize: 25,
    })
  })

  const chips = (wrapper: Awaited<ReturnType<typeof mountTickets>>['wrapper']) =>
    wrapper
      .get('[role="group"][aria-label="Status"]')
      .findAll('button')
      .map((b) => b.text().replace(/\s+/g, ' '))

  it('counts the tickets on each status chip', async () => {
    const { wrapper } = await mountTickets('/projects/SUP/tickets?status=Resolved')

    expect(chips(wrapper)).toEqual(['All statuses 60', 'Open 11', 'In progress 12', 'Resolved 14', 'Closed 23'])
  })

  it('drops the counts while another filter narrows the list, as they would not match it', async () => {
    const { wrapper } = await mountTickets('/projects/SUP/tickets?priority=High')

    expect(chips(wrapper)).toEqual(['All statuses', 'Open', 'In progress', 'Resolved', 'Closed'])
  })

  it('tints only the overdue row', async () => {
    const { wrapper } = await mountTickets()
    const rows = wrapper.findAll('tbody tr')

    expect(rows[0]!.classes()).toContain('bg-overdue-bg/50')
    expect(rows[1]!.classes()).not.toContain('bg-overdue-bg/50')
  })

  it('a customer’s name lists that customer’s tickets', async () => {
    const { wrapper, router } = await mountTickets('/projects/SUP/tickets?priority=High')

    await wrapper.get('tbody tr a[title^="All tickets from"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.params.key).toBe('SUP')
    expect(router.currentRoute.value.query).toEqual({ customer: makeTicket().customerEmail })
  })

  it('N opens the New ticket dialog and / goes to the search box', async () => {
    const { wrapper } = await mountTickets()

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '/' }))
    expect(document.activeElement).toBe(wrapper.get('input[type="search"]').element)

    ;(document.activeElement as HTMLElement).blur()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n' }))
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Create ticket')
  })
})
