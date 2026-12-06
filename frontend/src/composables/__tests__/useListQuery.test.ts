import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import {
  DEFAULT_LIST_QUERY,
  parseListQuery,
  toRouteQuery,
  useListQuery,
  SEARCH_DEBOUNCE_MS,
} from '@/composables/useListQuery'
import type { TicketListQuery } from '@/types/ticket'

describe('parseListQuery', () => {
  it('returns the defaults for an empty URL', () => {
    expect(parseListQuery({})).toEqual(DEFAULT_LIST_QUERY)
  })

  it('reads every parameter', () => {
    expect(
      parseListQuery({
        status: ['InProgress', 'Open'],
        priority: 'High',
        assignee: 'Dana Lee',
        view: 'Overdue',
        search: '  refund ',
        sortBy: 'Created',
        sortDir: 'Asc',
        page: '3',
        pageSize: '50',
        sprint: 'Active',
        project: 'BILL',
      }),
    ).toEqual<TicketListQuery>({
      // The project is never read from the query string: it comes from the route.
      project: null,
      sprint: 'active',
      status: ['Open', 'InProgress'],
      priority: ['High'],
      type: [],
      label: null,
      customer: null,
      assignee: 'Dana Lee',
      view: 'Overdue',
      search: 'refund',
      sortBy: 'Created',
      sortDir: 'Asc',
      page: 3,
      pageSize: 50,
    })
  })

  it('ignores invalid values instead of sending them to the API', () => {
    expect(
      parseListQuery({
        status: ['Pending', 'Open', 'Open'],
        priority: 'urgent',
        view: 'Mine',
        sortBy: 'Title',
        sortDir: 'sideways',
        page: '-2',
        pageSize: '500',
      }),
    ).toEqual({ ...DEFAULT_LIST_QUERY, status: ['Open'] })
    expect(parseListQuery({ page: '1.5' }).page).toBe(1)
    expect(parseListQuery({ search: 'x'.repeat(300) }).search).toHaveLength(200)
  })
})

describe('toRouteQuery', () => {
  it('leaves defaults out of the URL', () => {
    expect(toRouteQuery({ ...DEFAULT_LIST_QUERY })).toEqual({})
    expect(toRouteQuery({ ...DEFAULT_LIST_QUERY, sortBy: 'Created', sortDir: 'Desc' })).toEqual({ sortBy: 'Created' })
  })

  it('round-trips through the URL', () => {
    const query: TicketListQuery = {
      project: null,
      sprint: '12',
      status: ['Open', 'Resolved'],
      priority: ['High', 'Low'],
      type: ['Bug'],
      label: 'payments',
      customer: 'Maria@Northwind.example',
      assignee: 'none',
      view: 'Unassigned',
      search: 'refund',
      sortBy: 'Priority',
      sortDir: 'Asc',
      page: 2,
      pageSize: 50,
    }
    const routeQuery = toRouteQuery(query)
    expect(routeQuery.status).toEqual(['Open', 'Resolved'])
    expect(parseListQuery(routeQuery as never)).toEqual(query)
  })
})

describe('useListQuery', () => {
  let router: Router
  let list: ReturnType<typeof useListQuery>

  async function setup(initial = '/') {
    router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
    await router.push(initial)
    await router.isReady()
    mount(
      defineComponent({
        setup() {
          list = useListQuery()
          return () => h('div')
        },
      }),
      { global: { plugins: [router] } },
    )
  }

  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('pushes filter changes and resets the page', async () => {
    await setup('/?page=3&priority=Low')
    const push = vi.spyOn(router, 'push')
    await list.update({ priority: ['High'] })
    expect(push).toHaveBeenCalledOnce()
    expect(router.currentRoute.value.query).toEqual({ priority: 'High' })
    expect(list.query.value.page).toBe(1)
  })

  it('keeps the other filters when paging', async () => {
    await setup('/?status=Open')
    await list.update({ page: 2 })
    expect(router.currentRoute.value.query).toEqual({ status: 'Open', page: '2' })
  })

  it('debounces search and replaces the history entry', async () => {
    await setup('/?page=2')
    const push = vi.spyOn(router, 'push')
    const replace = vi.spyOn(router, 'replace')

    list.setSearch('ref')
    list.setSearch('refund')
    expect(list.searchText.value).toBe('refund')
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS - 1)
    expect(replace).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(replace).toHaveBeenCalledOnce()
    expect(push).not.toHaveBeenCalled()
    expect(router.currentRoute.value.query).toEqual({ search: 'refund' })
  })

  it('shows the URL search in the box after Back', async () => {
    await setup('/?search=refund')
    await list.update({ search: 'login' })
    expect(list.searchText.value).toBe('login')
    router.back()
    await vi.waitFor(() => expect(router.currentRoute.value.query.search).toBe('refund'))
    await vi.waitFor(() => expect(list.searchText.value).toBe('refund'))
  })

  it('clears every filter but keeps the sort', async () => {
    await setup('/?status=Open&search=x&view=Overdue&sortBy=Created')
    await list.clearAll()
    expect(router.currentRoute.value.query).toEqual({ sortBy: 'Created' })
    expect(list.filtersActive.value).toBe(false)
  })
})
