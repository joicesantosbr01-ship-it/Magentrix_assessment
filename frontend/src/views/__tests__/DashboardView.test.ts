import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { dashboardApi } from '@/api/dashboard'
import { ticketsApi } from '@/api/tickets'
import DashboardView from '@/views/DashboardView.vue'
import { makeTicket } from '@/test/factories'
import type { DashboardSummary } from '@/types/ticket'

const summary: DashboardSummary = {
  byStatus: { open: 11, inProgress: 12, resolved: 14, closed: 23 },
  total: 60,
  unreviewed: 8,
  overdue: 4,
  highOpen: 7,
  unassignedOpen: 8,
  workload: [
    { assignee: 'Dana Lee', active: 5, high: 2 },
    { assignee: null, active: 8, high: 3 },
  ],
}

async function mountDashboard(path = '/') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: DashboardView },
      { path: '/tickets/:id', name: 'ticket-detail', component: { render: () => null } },
    ],
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(DashboardView, { global: { plugins: [router] }, attachTo: document.body })
  await flushPromises()
  return { wrapper, router }
}

describe('DashboardView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.spyOn(dashboardApi, 'summary').mockResolvedValue(summary)
    vi.spyOn(dashboardApi, 'team').mockResolvedValue(['Alex Morgan', 'Dana Lee', 'Sam Patel'])
    vi.spyOn(ticketsApi, 'list').mockResolvedValue({ items: [makeTicket({ id: 5 })], totalCount: 1, page: 1, pageSize: 25 })
  })

  it('shows the needs-attention counts and a summary sentence', async () => {
    const { wrapper } = await mountDashboard()
    const tile = wrapper.get('button[aria-pressed]')
    expect(tile.text()).toContain('Unreviewed')
    expect(tile.text()).toContain('8')
    expect(wrapper.text()).toContain('4 tickets are past the response target and 8 tickets haven’t been reviewed.')
    expect(wrapper.text()).toContain('2 high')
  })

  it('a tile click sets the view query parameter, and a second click clears it', async () => {
    const { wrapper, router } = await mountDashboard('/?status=Open&page=2')
    const overdue = wrapper.findAll('button').find((b) => b.text().includes('Past response target'))!

    await overdue.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ status: 'Open', view: 'Overdue' })
    expect(overdue.attributes('aria-pressed')).toBe('true')
    expect(wrapper.text()).toContain('Showing view: Past response target')
    expect(ticketsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ view: 'Overdue', page: 1 }), expect.anything())

    await overdue.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ status: 'Open' })
  })

  it('reloads the counts after an inline status change', async () => {
    vi.spyOn(ticketsApi, 'update').mockResolvedValue(makeTicket({ id: 5, status: 'Resolved', version: 2 }))
    const { wrapper } = await mountDashboard()
    expect(dashboardApi.summary).toHaveBeenCalledTimes(1)

    await wrapper.get('select[aria-label="Status of ticket #5"]').setValue('Resolved')
    await flushPromises()
    expect(dashboardApi.summary).toHaveBeenCalledTimes(2)
  })
})
