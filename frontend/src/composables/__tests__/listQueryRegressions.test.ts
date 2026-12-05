import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { SEARCH_DEBOUNCE_MS, useListQuery } from '@/composables/useListQuery'

describe('useListQuery and the ticket panel', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('a search that lands after a ticket was opened keeps the panel open', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
    await router.push('/?priority=High')
    let list!: ReturnType<typeof useListQuery>
    mount(defineComponent({ setup: () => ((list = useListQuery()), () => h('div')) }), { global: { plugins: [router] } })

    list.setSearch('refund')
    await router.push({ query: { ...router.currentRoute.value.query, ticket: '12', edit: '1' } })
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS)

    expect(router.currentRoute.value.query).toEqual({ priority: 'High', search: 'refund', ticket: '12', edit: '1' })
  })
})
