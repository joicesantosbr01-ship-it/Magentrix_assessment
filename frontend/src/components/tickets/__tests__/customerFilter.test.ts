import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { projectsApi } from '@/api/projects'
import { ticketsApi, toSearchParams } from '@/api/tickets'
import RelatedTickets from '@/components/ticket-detail/RelatedTickets.vue'
import TicketFilters from '@/components/tickets/TicketFilters.vue'
import { DEFAULT_LIST_QUERY, hasActiveFilters, parseListQuery, sameCustomerEmail, toRouteQuery } from '@/composables/useListQuery'
import { useCustomersStore } from '@/stores/customers'
import { useTicketsStore } from '@/stores/tickets'
import { makeTicket } from '@/test/factories'
import type { CustomerSummary } from '@/types/project'
import type { TicketListQuery } from '@/types/ticket'

const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/projects/:key/tickets', name: 'tickets', component: { render: () => null } },
      { path: '/tickets/:id', name: 'ticket-detail', component: { render: () => null } },
    ],
  })
}

function customer(name: string, email: string, ticketCount = 1, activeCount = 1): CustomerSummary {
  return { name, email, ticketCount, activeCount }
}

const CUSTOMERS: CustomerSummary[] = [
  customer('Alex Kim', 'alex@contoso.example'),
  customer('maria garcia', 'maria@fabrikam.example'),
  customer('Maria Garcia', 'maria@northwind.example', 3, 2),
]

describe('customer in the list URL', () => {
  it('reads it as typed, trimmed, and counts it as a filter', () => {
    const query = parseListQuery({ customer: '  Maria@Northwind.example ' })

    expect(query.customer).toBe('Maria@Northwind.example')
    expect(hasActiveFilters(query)).toBe(true)
    expect(hasActiveFilters(DEFAULT_LIST_QUERY)).toBe(false)
  })

  it('ignores a blank or too long value rather than sending it to the API', () => {
    expect(parseListQuery({ customer: '   ' }).customer).toBeNull()
    expect(parseListQuery({ customer: `${'x'.repeat(243)}@example.com` }).customer).toBeNull() // 255 characters
    expect(parseListQuery({ customer: `${'x'.repeat(242)}@example.com` }).customer).toHaveLength(254)
  })

  it('takes the first of several values', () => {
    expect(parseListQuery({ customer: ['a@example.com', 'b@example.com'] }).customer).toBe('a@example.com')
  })

  it('reads a + typed unencoded in the address bar as a +, not a space', async () => {
    expect(parseListQuery({ customer: 'john billing@example.com' }).customer).toBe('john+billing@example.com')
    expect(parseListQuery({ customer: ' john billing@example.com ' }).customer).toBe('john+billing@example.com')

    const router = makeRouter()
    await router.push('/projects/TECH/tickets?customer=john+billing@example.com')
    expect(router.currentRoute.value.query.customer).toBe('john billing@example.com') // how query strings read '+'
    const query = parseListQuery(router.currentRoute.value.query)
    expect(query.customer).toBe('john+billing@example.com')
    expect(toSearchParams(query).toString()).toBe('customer=john%2Bbilling%40example.com')
  })

  it('keeps a + the app wrote as %2B, all the way to the API', async () => {
    const router = makeRouter()
    const listQuery: TicketListQuery = { ...DEFAULT_LIST_QUERY, customer: 'john+billing@example.com' }

    await router.push({ name: 'tickets', params: { key: 'TECH' }, query: toRouteQuery(listQuery) })
    expect(router.currentRoute.value.fullPath).toBe('/projects/TECH/tickets?customer=john%2Bbilling@example.com')
    expect(parseListQuery(router.currentRoute.value.query)).toEqual(listQuery)

    await router.push('/projects/TECH/tickets?customer=john%2Bbilling%40example.com') // pasted, fully encoded
    const query = parseListQuery(router.currentRoute.value.query)
    expect(query.customer).toBe('john+billing@example.com')
    expect(toSearchParams(query).get('customer')).toBe('john+billing@example.com')
    expect(toSearchParams(query).toString()).toContain('john%2Bbilling')
  })

  it('round-trips through the URL and is sent to the API', () => {
    const query: TicketListQuery = { ...DEFAULT_LIST_QUERY, customer: 'Maria@Northwind.example', label: 'payments' }

    expect(toRouteQuery(query)).toEqual({ label: 'payments', customer: 'Maria@Northwind.example' })
    expect(parseListQuery(toRouteQuery(query) as never)).toEqual(query)
    expect(toSearchParams({ customer: ' maria@northwind.example ' }).get('customer')).toBe('maria@northwind.example')
    expect(toSearchParams({ customer: '  ' }).has('customer')).toBe(false)
    expect(toSearchParams({ customer: null }).toString()).toBe('')
  })
})

describe('TicketFilters: customer', () => {
  function mountFilters(query: Partial<TicketListQuery> = {}, props: { list?: boolean; customerOptions?: readonly CustomerSummary[] } = {}) {
    const wrapper = mount(TicketFilters, {
      props: { query: { ...DEFAULT_LIST_QUERY, ...query }, searchText: '', filtersActive: false, list: true, customerOptions: CUSTOMERS, ...props },
    })
    mounted.push(wrapper)
    return wrapper
  }

  const customerSelect = (wrapper: VueWrapper) => wrapper.findAll('select').find((s) => s.find('option[value=""]').text() === 'Any customer')
  const options = (wrapper: VueWrapper) =>
    customerSelect(wrapper)!
      .findAll('option')
      .map((o) => [o.attributes('value'), o.text()])

  it('sits right after the label filter and offers each customer by name, naming the email when names are shared', () => {
    const wrapper = mountFilters()
    const labels = wrapper.findAll('select').map((s) => s.element.labels?.[0]?.textContent?.trim())

    expect(labels.indexOf('Customer')).toBe(labels.indexOf('Label') + 1)
    expect(options(wrapper)).toEqual([
      ['', 'Any customer'],
      ['alex@contoso.example', 'Alex Kim'],
      ['maria@fabrikam.example', 'maria garcia (maria@fabrikam.example)'],
      ['maria@northwind.example', 'Maria Garcia (maria@northwind.example)'],
    ])
    expect((customerSelect(wrapper)!.element as HTMLSelectElement).value).toBe('')
  })

  it('selects the customer whatever case the URL spells the email in', () => {
    const wrapper = mountFilters({ customer: 'MARIA@Northwind.example' })

    expect((customerSelect(wrapper)!.element as HTMLSelectElement).value).toBe('maria@northwind.example')
    expect(options(wrapper)).toHaveLength(4) // no extra entry for the other spelling
  })

  it('only ignores case where the API is sure to agree, so it never names a customer the list leaves out', () => {
    // JS lower-cases a final Σ to ς; .NET's ToLowerInvariant gives σ, so the API sees two different emails.
    const greek = customer('Eleni', 'ας@x.gr')
    const wrapper = mountFilters({ customer: 'ΑΣ@x.gr' }, { customerOptions: [greek] })

    expect((customerSelect(wrapper)!.element as HTMLSelectElement).value).toBe('ΑΣ@x.gr')
    expect(options(wrapper)).toEqual([
      ['', 'Any customer'],
      ['ας@x.gr', 'Eleni'],
      ['ΑΣ@x.gr', 'ΑΣ@x.gr'],
    ])

    const exact = mountFilters({ customer: 'ας@x.gr' }, { customerOptions: [greek] })
    expect((customerSelect(exact)!.element as HTMLSelectElement).value).toBe('ας@x.gr')
    expect(options(exact)).toHaveLength(2)
  })

  it('compares emails ignoring case only when both are plain ASCII', () => {
    expect(sameCustomerEmail('Maria@Northwind.example', 'maria@northwind.EXAMPLE')).toBe(true)
    expect(sameCustomerEmail('ΑΣ@x.gr', 'ας@x.gr')).toBe(false)
    expect(sameCustomerEmail('ας@x.gr', 'ας@x.gr')).toBe(true)
    expect(sameCustomerEmail('İ@x.tr', 'i̇@x.tr')).toBe(false) // dotted capital I
    expect(sameCustomerEmail('alex@contoso.example', 'alex@fabrikam.example')).toBe(false)
  })

  it('keeps a customer from a shared URL that is not in the list', () => {
    const wrapper = mountFilters({ customer: 'someone@else.example' }, { customerOptions: [] })

    expect(options(wrapper)).toEqual([
      ['', 'Any customer'],
      ['someone@else.example', 'someone@else.example'],
    ])
    expect((customerSelect(wrapper)!.element as HTMLSelectElement).value).toBe('someone@else.example')
  })

  it('emits the chosen email, and null for "Any customer"', async () => {
    const wrapper = mountFilters({ customer: 'alex@contoso.example' })

    await customerSelect(wrapper)!.setValue('maria@northwind.example')
    await customerSelect(wrapper)!.setValue('')

    expect(wrapper.emitted('change')).toEqual([[{ customer: 'maria@northwind.example' }], [{ customer: null }]])
  })

  it('is not shown on the board', () => {
    const wrapper = mountFilters({}, { list: false })

    expect(customerSelect(wrapper)).toBeUndefined()
  })
})

describe('customers store', () => {
  beforeEach(() => setActivePinia(createPinia()))
  afterEach(() => vi.useRealTimers())

  it('loads a project’s customers once and lists them per project', async () => {
    const api = vi.spyOn(projectsApi, 'customers').mockImplementation(async (key) => (key === 'SUP' ? CUSTOMERS : []))
    const store = useCustomersStore()

    await Promise.all([store.load('SUP'), store.load('SUP')])
    await store.load('SUP')
    await store.load('BILL')

    expect(api).toHaveBeenCalledTimes(2)
    expect(store.forProject('SUP')).toEqual(CUSTOMERS)
    expect(store.forProject('BILL')).toEqual([])
    expect(store.forProject('TECH')).toEqual([])
  })

  it('shows nothing when the list cannot be loaded, and tries again next time', async () => {
    const api = vi.spyOn(projectsApi, 'customers').mockRejectedValueOnce(new Error('offline')).mockResolvedValue(CUSTOMERS)
    const store = useCustomersStore()

    await store.load('SUP')
    expect(store.forProject('SUP')).toEqual([])

    await store.load('SUP')
    expect(api).toHaveBeenCalledTimes(2)
    expect(store.forProject('SUP')).toEqual(CUSTOMERS)
  })

  it('reloads quietly shortly after a ticket change, so new customers and counts show', async () => {
    vi.useFakeTimers()
    const api = vi.spyOn(projectsApi, 'customers').mockResolvedValue(CUSTOMERS)
    const store = useCustomersStore()
    await store.load('SUP')
    const updated = [...CUSTOMERS, customer('Sam Lee', 'sam@new.example')]
    api.mockResolvedValue(updated)

    const tickets = useTicketsStore()
    vi.spyOn(ticketsApi, 'create').mockResolvedValue(makeTicket({ id: 9, customerEmail: 'sam@new.example' }))
    await tickets.createTicket({
      title: 'x',
      description: '',
      priority: 'Low',
      customerName: 'Sam Lee',
      customerEmail: 'sam@new.example',
      assignee: null,
      projectKey: 'SUP',
    })
    await vi.advanceTimersByTimeAsync(499)
    expect(api).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(1)
    await flushPromises()
    expect(api).toHaveBeenCalledTimes(2)
    expect(store.forProject('SUP')).toEqual(updated)
  })
})

describe('RelatedTickets', () => {
  beforeEach(() => setActivePinia(createPinia()))

  async function mountRelated(
    items = [makeTicket({ id: 5 }), makeTicket({ id: 7 }), makeTicket({ id: 8 })],
    totalCount = items.length,
    email = 'Maria@Northwind.example',
  ) {
    const list = vi.spyOn(ticketsApi, 'list').mockResolvedValue({ items, totalCount, page: 1, pageSize: 6 })
    const router = makeRouter()
    await router.push('/tickets/5')
    const wrapper = mount(RelatedTickets, {
      props: { ticketId: 5, email, projectKey: 'SUP' },
      global: { plugins: [router] },
    })
    mounted.push(wrapper)
    await flushPromises()
    return { wrapper, list, router }
  }

  const allLink = (wrapper: VueWrapper) => wrapper.findAll('a').find((a) => a.text().startsWith('All '))

  it('asks for the customer’s tickets by email, not by a text search', async () => {
    const { list } = await mountRelated()

    expect(list).toHaveBeenCalledWith({ project: 'SUP', customer: 'Maria@Northwind.example', sortBy: 'Created', pageSize: 6 }, expect.anything())
    expect(list.mock.calls[0]![0]).not.toHaveProperty('search')
  })

  it('lists the others and links to all of the customer’s tickets on the Tickets page', async () => {
    const { wrapper, router } = await mountRelated(undefined, 9)

    expect(wrapper.findAll('li')).toHaveLength(2)
    const link = allLink(wrapper)!
    expect(link.text()).toBe('All 9 tickets from this customer')
    expect(link.attributes('href')).toBe(
      router.resolve({ name: 'tickets', params: { key: 'SUP' }, query: { customer: 'Maria@Northwind.example' } }).href,
    )
    expect(link.attributes('href')).toBe('/projects/SUP/tickets?customer=Maria@Northwind.example')
  })

  it('leaves tickets waiting out their delete Undo window out of the list and the count', async () => {
    const { wrapper } = await mountRelated()
    const tickets = useTicketsStore()
    vi.spyOn(ticketsApi, 'delete').mockResolvedValue(undefined)

    tickets.deleteTicket(7)
    await nextTick()
    expect(wrapper.findAll('li')).toHaveLength(1)
    expect(allLink(wrapper)!.text()).toBe('All 2 tickets from this customer')

    tickets.deleteTicket(8)
    await nextTick()
    expect(wrapper.text()).toContain('None. This is their only ticket.')
    expect(allLink(wrapper)).toBeUndefined()

    tickets.undoDelete(7)
    tickets.undoDelete(8)
    await nextTick()
    expect(wrapper.findAll('li')).toHaveLength(2)
    expect(allLink(wrapper)!.text()).toBe('All 3 tickets from this customer')
  })

  it('still links to the rest when every ticket it fetched is waiting to be deleted', async () => {
    const { wrapper } = await mountRelated(undefined, 9)
    vi.spyOn(ticketsApi, 'delete').mockResolvedValue(undefined)
    const tickets = useTicketsStore()

    tickets.deleteTicket(7)
    tickets.deleteTicket(8)
    await nextTick()

    expect(wrapper.findAll('li')).toHaveLength(0)
    expect(wrapper.text()).not.toContain('This is their only ticket')
    expect(allLink(wrapper)!.text()).toBe('All 7 tickets from this customer')
  })

  it('leaves out of the count this customer’s deletes it did not fetch, and only theirs', async () => {
    const { wrapper } = await mountRelated(undefined, 9)
    vi.spyOn(ticketsApi, 'delete').mockResolvedValue(undefined)
    const tickets = useTicketsStore()
    tickets.upsert(makeTicket({ id: 8 })) // fetched here and known to the store: counted once
    tickets.upsert(makeTicket({ id: 20, customerEmail: 'MARIA@northwind.example' }))
    tickets.upsert(makeTicket({ id: 21, projectKey: 'BILL', key: 'BILL-21' })) // same email, another project
    tickets.upsert(makeTicket({ id: 22, customerEmail: 'alex@contoso.example' }))

    for (const id of [8, 20, 21, 22]) tickets.deleteTicket(id)
    await nextTick()

    expect(wrapper.findAll('li')).toHaveLength(1)
    expect(allLink(wrapper)!.text()).toBe('All 7 tickets from this customer')

    tickets.undoDelete(20)
    await nextTick()
    expect(allLink(wrapper)!.text()).toBe('All 8 tickets from this customer')
  })

  it('links with a + in the email kept as a + all the way to the API', async () => {
    const plus = 'john+billing@example.com'
    const { wrapper, router } = await mountRelated([makeTicket({ id: 5, customerEmail: plus }), makeTicket({ id: 7, customerEmail: plus })], 2, plus)
    const href = allLink(wrapper)!.attributes('href')!

    expect(href).toBe('/projects/SUP/tickets?customer=john%2Bbilling@example.com')
    await router.push(href)
    const query = parseListQuery(router.currentRoute.value.query)
    expect(query.customer).toBe(plus)
    expect(toSearchParams(query).toString()).toBe('customer=john%2Bbilling%40example.com')
  })

  it('has no link when this is the customer’s only ticket', async () => {
    const { wrapper } = await mountRelated([makeTicket({ id: 5 })])

    expect(wrapper.text()).toContain('None. This is their only ticket.')
    expect(allLink(wrapper)).toBeUndefined()
  })
})
