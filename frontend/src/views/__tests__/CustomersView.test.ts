import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import { customersApi } from '@/api/customers'
import { ticketsApi } from '@/api/tickets'
import CustomersView from '@/views/CustomersView.vue'
import { makeTicket } from '@/test/factories'
import type { CustomerOverview, CustomerTimelineItem } from '@/types/customer'

enableAutoUnmount(afterEach)

function customer(name: string, overrides: Partial<CustomerOverview> = {}): CustomerOverview {
  return {
    name,
    email: `${name.split(' ')[0]!.toLowerCase()}@example.com`,
    ticketCount: 1,
    priorities: { high: { total: 0, active: 0 }, medium: { total: 1, active: 1 }, low: { total: 0, active: 0 } },
    statuses: { open: 1, inProgress: 0, resolved: 0, closed: 0 },
    projects: [{ key: 'SUP', total: 1 }],
    targetsMet: 0,
    targetsMissed: 0,
    lastActivityAt: '2026-12-01T09:00:00Z',
    ...overrides,
  }
}

const ana = customer('Ana Lima', {
  ticketCount: 9,
  priorities: { high: { total: 3, active: 1 }, medium: { total: 4, active: 2 }, low: { total: 2, active: 0 } },
  statuses: { open: 1, inProgress: 2, resolved: 3, closed: 3 },
  projects: [
    { key: 'BILL', total: 5 },
    { key: 'TECH', total: 4 },
  ],
  targetsMet: 7,
  targetsMissed: 2,
  lastActivityAt: '2026-12-02T09:00:00Z',
})
const bo = customer('Bo Chen', {
  statuses: { open: 4, inProgress: 0, resolved: 0, closed: 0 },
  targetsMet: 1,
  targetsMissed: 3,
  lastActivityAt: '2026-12-05T09:00:00Z',
})
const cy = customer('Cy Diaz', { statuses: { open: 0, inProgress: 0, resolved: 1, closed: 0 } })

const timeline: CustomerTimelineItem[] = [
  {
    kind: 'Comment',
    ticketId: 5,
    ticketKey: 'SUP-5',
    ticketTitle: 'Cannot log in',
    at: '2026-12-02T09:00:00Z',
    actor: 'Dana Lee',
    status: null,
    text: 'On it.',
  },
  {
    kind: 'Status',
    ticketId: 5,
    ticketKey: 'SUP-5',
    ticketTitle: 'Cannot log in',
    at: '2026-12-02T08:00:00Z',
    actor: 'Alex Morgan',
    status: 'InProgress',
    text: null,
  },
  {
    kind: 'Opened',
    ticketId: 5,
    ticketKey: 'SUP-5',
    ticketTitle: 'Cannot log in',
    at: '2026-12-01T08:00:00Z',
    actor: 'Support inbox',
    status: null,
    text: null,
  },
]

async function mountCustomers(path = '/customers') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/customers', name: 'customers', component: CustomersView },
      { path: '/projects/:key/board', name: 'board', component: { render: () => null } },
      { path: '/tickets/:id', name: 'ticket-detail', component: { render: () => null } },
    ],
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(CustomersView, { global: { plugins: [router] }, attachTo: document.body })
  await flushPromises()
  return { wrapper, router }
}

const names = (wrapper: Awaited<ReturnType<typeof mountCustomers>>['wrapper']) =>
  wrapper.findAll('tbody tr td:first-child a[title^="Show"]').map((a) => a.text())
const dialog = () => document.body.querySelector<HTMLElement>('[role="dialog"]')

beforeEach(() => {
  setActivePinia(createPinia())
  document.body.innerHTML = ''
  localStorage.clear()
  vi.spyOn(customersApi, 'list').mockResolvedValue([ana, bo, cy])
  vi.spyOn(customersApi, 'timeline').mockResolvedValue(timeline)
  vi.spyOn(ticketsApi, 'list').mockResolvedValue({ items: [makeTicket({ id: 5 })], totalCount: 1, page: 1, pageSize: 100 })
})

describe('Customers page', () => {
  it('lists customers with most active tickets first, with their figures', async () => {
    const { wrapper } = await mountCustomers()

    expect(names(wrapper)).toEqual(['Bo Chen', 'Ana Lima', 'Cy Diaz'])
    expect(wrapper.text()).toContain('3 customers, 2 with active tickets.')
    const row = wrapper.findAll('tbody tr')[1]!
    expect(row.text()).toContain('ana@example.com')
    expect(row.text()).toContain('78% met')
    expect(row.text()).toContain('7 of 9 targets')
    expect(row.text()).toContain('3 active')
    expect(row.get('[role="img"]').attributes('aria-label')).toBe('Open 1, In progress 2, Resolved 3, Closed 3')
    expect(wrapper.findAll('tbody tr')[2]!.text()).toContain('Not yet known')
  })

  it.each([
    ['targets', ['Bo Chen', 'Ana Lima', 'Cy Diaz']],
    ['recent', ['Bo Chen', 'Ana Lima', 'Cy Diaz']],
    ['name', ['Ana Lima', 'Bo Chen', 'Cy Diaz']],
  ])('sorts by %s, keeping the choice in the URL', async (sort, expected) => {
    const { wrapper, router } = await mountCustomers()

    await wrapper.get('select').setValue(sort)
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ sort })
    expect(names(wrapper)).toEqual(expected)
  })

  it('searches by name or email', async () => {
    const { wrapper } = await mountCustomers()

    await wrapper.get('input[type="search"]').setValue('CY@')
    await flushPromises()
    expect(names(wrapper)).toEqual(['Cy Diaz'])

    await wrapper.get('input[type="search"]').setValue('nobody')
    await flushPromises()
    expect(wrapper.text()).toContain('No customers match')
  })

  it('gives the count’s detail on focus and hover, and closes it with Escape', async () => {
    const { wrapper } = await mountCustomers()
    const count = wrapper.get('button[aria-label="9 tickets: 3 high, 4 medium, 2 low priority"]')
    // One token per priority, each with its own icon and its number.
    expect(count.findAll('svg')).toHaveLength(3)
    expect(count.findAll('.sr-only').map((s) => s.text())).toEqual(['3 high priority', '4 medium priority', '2 low priority'])

    await count.trigger('focus')
    const popup = wrapper.get('[role="tooltip"]')
    expect(popup.findAll('dd').map((d) => d.text().replace(/\s+/g, ' '))).toEqual(['3 (1 active)', '4 (2 active)', '2 (0 active)'])
    expect(popup.findAll('p span').map((s) => s.text())).toEqual(['BILL 5', 'TECH 4'])
    expect(count.attributes('aria-describedby')).toBe(popup.attributes('id'))

    await count.trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('[role="tooltip"]').exists()).toBe(false)

    // mouseenter does not bubble: a pointer over the button enters the element around it too.
    count.element.parentElement!.dispatchEvent(new MouseEvent('mouseenter'))
    await flushPromises()
    expect(wrapper.find('[role="tooltip"]').exists()).toBe(true)
  })

  it('opens a customer’s panel with their tickets from every project and a timeline', async () => {
    const { wrapper, router } = await mountCustomers()

    await wrapper.get('a[aria-label="Details for Ana Lima"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ customer: 'ana@example.com' })
    expect(ticketsApi.list).toHaveBeenCalledWith({ customer: 'ana@example.com', sortBy: 'Updated', pageSize: 100 }, expect.anything())
    const text = dialog()!.textContent!.replace(/\s+/g, ' ')
    expect(text).toContain('Ana Lima')
    expect(text).toContain('Tickets (1)')
    expect(text).toContain('Dana Lee commented')
    expect(text).toContain('On it.')
    expect(text).toContain('Alex Morgan marked it In progress')
    expect(text).toContain('Ticket opened')
    expect(dialog()!.querySelector('a[href="/tickets/5"]')).not.toBeNull()

    dialog()!.querySelector<HTMLButtonElement>('button[aria-label="Close customer"]')!.click()
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({})
  })

  it('says so when the URL names no customer', async () => {
    vi.mocked(customersApi.timeline).mockRejectedValue(new ApiError(404, 'Not found'))

    await mountCustomers('/customers?customer=nobody@example.com')

    expect(dialog()!.textContent).toContain('Customer not found')
  })

  it('offers to try again when the customers cannot be loaded', async () => {
    vi.mocked(customersApi.list).mockRejectedValueOnce(new ApiError(0, 'offline'))
    const { wrapper } = await mountCustomers()
    expect(wrapper.text()).toContain("Couldn't load customers")

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Try again')!
      .trigger('click')
    await flushPromises()

    expect(names(wrapper)).toHaveLength(3)
  })
})

describe('Customers page: view styles', () => {
  const choose = async (wrapper: Awaited<ReturnType<typeof mountCustomers>>['wrapper'], label: string) => {
    await wrapper.get(`[aria-label="View style"] button[aria-label="${label}"]`).trigger('click')
    // The old view fades out before the new one arrives.
    await flushPromises()
  }
  const pressed = (wrapper: Awaited<ReturnType<typeof mountCustomers>>['wrapper']) =>
    wrapper.get('[aria-label="View style"] button[aria-pressed="true"]').attributes('aria-label')

  it('starts as a list', async () => {
    const { wrapper } = await mountCustomers()

    expect(pressed(wrapper)).toBe('List')
    expect(wrapper.find('table').exists()).toBe(true)
  })

  it('draws a card with a donut per customer', async () => {
    const { wrapper, router } = await mountCustomers()

    await choose(wrapper, 'Cards')

    expect(router.currentRoute.value.query).toEqual({ view: 'cards' })
    expect(wrapper.find('table').exists()).toBe(false)
    const cards = wrapper.findAll('ul.grid > li')
    expect(cards).toHaveLength(3)
    const donut = cards[1]!.get('svg[role="img"]')
    expect(donut.attributes('aria-label')).toBe('Open 1, In progress 2, Resolved 3, Closed 3')
    expect(donut.findAll('title').map((t) => t.text())).toEqual(['Open 1', 'In progress 2', 'Resolved 3', 'Closed 3'])
    expect(cards[1]!.get('h2 a').attributes('href')).toContain('customer=ana@example.com')
  })

  it('shows words only when compact, without the key', async () => {
    const { wrapper } = await mountCustomers('/customers?view=compact')

    expect(wrapper.find('svg[role="img"]').exists()).toBe(false)
    expect(wrapper.find('[role="img"]').exists()).toBe(false)
    expect(wrapper.find('[aria-label="Key"]').exists()).toBe(false)
    expect(wrapper.text().replace(/\s+/g, ' ')).toContain('3 active, 3 high, 78% of targets met')
  })

  it('scales each bar of the chart to the customer with the most tickets', async () => {
    const { wrapper } = await mountCustomers('/customers?view=chart')
    const bars = wrapper.findAll('[role="img"]')

    // Bo (1 ticket), Ana (9), Cy (1), in the order of most active tickets.
    expect(bars.map((b) => (b.element as HTMLElement).style.width)).toEqual(['11.11111111111111%', '100%', '11.11111111111111%'])
  })

  it('remembers the chosen style, and a link that names one wins', async () => {
    const first = await mountCustomers()
    await choose(first.wrapper, 'Chart')
    first.wrapper.unmount()

    setActivePinia(createPinia())
    expect(pressed((await mountCustomers()).wrapper)).toBe('Chart')
    expect(pressed((await mountCustomers('/customers?view=cards')).wrapper)).toBe('Cards')
  })
})

describe('Customers page: selecting a customer', () => {
  it.each([
    ['list', 'tbody tr td:first-child a[title^="Show"]'],
    ['cards', 'li h2 a'],
    ['compact', 'li > a[title^="Show"]'],
    ['chart', 'li a[title^="Show"]'],
  ])('leads to the board of all projects with their tickets highlighted, in the %s view', async (view, selector) => {
    const { wrapper, router } = await mountCustomers(`/customers?view=${view}`)

    const link = wrapper.findAll(selector).find((a) => a.text().includes('Ana Lima'))!
    expect(link.attributes('href')).toBe('/projects/ALL/board?customer=ana@example.com')
    await link.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('board')
    expect(router.currentRoute.value.query).toEqual({ customer: 'ana@example.com' })
  })

  it.each(['list', 'cards', 'compact', 'chart'])('keeps the customer panel one click away, behind Details, in the %s view', async (view) => {
    const { wrapper, router } = await mountCustomers(`/customers?view=${view}`)

    await wrapper.get('a[aria-label="Details for Ana Lima"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('customers')
    expect(router.currentRoute.value.query.customer).toBe('ana@example.com')
    expect(dialog()!.textContent).toContain('Ana Lima')
  })
})
