import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, RouterLink, RouterView } from 'vue-router'
import { ticketsApi } from '@/api/tickets'
import TicketDrawer from '@/components/ticket-detail/TicketDrawer.vue'
import { parseOpenTicket, useOpenTicket, useTicketLink } from '@/composables/useTicketLink'
import { useTicketsStore } from '@/stores/tickets'
import { makeTicket } from '@/test/factories'

/** A project page with one ticket link and the panel, like ProjectLayout. */
const Page = defineComponent({
  setup() {
    const link = useTicketLink()
    const open = useOpenTicket()
    return () => [
      h(RouterLink, { to: link({ id: 5, projectKey: 'SUP' }), 'data-test': 'same' }, () => 'SUP-5'),
      h(RouterLink, { to: link({ id: 5, projectKey: 'SUP' }, { edit: true }), 'data-test': 'edit' }, () => 'Edit'),
      h(RouterLink, { to: link({ id: 8, projectKey: 'OTHER' }), 'data-test': 'other' }, () => 'OTHER-8'),
      h(TicketDrawer, { ticketId: open.id.value, onClose: open.close }),
    ]
  },
})

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/projects/:key/board', name: 'board', component: Page },
      { path: '/tickets/:id', name: 'ticket-detail', component: { render: () => null } },
    ],
  })
}

async function mountPage(url: string) {
  const router = makeRouter()
  await router.push(url)
  const wrapper = mount({ render: () => h(RouterView) }, { global: { plugins: [router] }, attachTo: document.body })
  await flushPromises()
  return { router, wrapper }
}

const dialog = () => document.body.querySelector<HTMLElement>('[role="dialog"]')

beforeEach(() => {
  setActivePinia(createPinia())
  vi.spyOn(ticketsApi, 'get').mockImplementation(async (id) => makeTicket({ id, title: `Ticket number ${id}` }))
  vi.spyOn(ticketsApi, 'activity').mockResolvedValue([])
  vi.spyOn(ticketsApi, 'list').mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 6 })
})

afterEach(() => {
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

describe('ticket links on a project page', () => {
  it('keep the page and its filters, and add the ticket to the URL', async () => {
    const { wrapper } = await mountPage('/projects/SUP/board?priority=High')

    expect(wrapper.get('[data-test="same"]').attributes('href')).toBe('/projects/SUP/board?priority=High&ticket=5')
    expect(wrapper.get('[data-test="edit"]').attributes('href')).toBe('/projects/SUP/board?priority=High&ticket=5&edit=1')
  })

  it("open a ticket of another project on that ticket's own page", async () => {
    const { wrapper } = await mountPage('/projects/SUP/board')

    expect(wrapper.get('[data-test="other"]').attributes('href')).toBe('/tickets/8')
  })

  it('ignore a ticket parameter that is not a ticket number', () => {
    expect(parseOpenTicket({ ticket: '12' })).toBe(12)
    expect(parseOpenTicket({ ticket: 'abc' })).toBeNull()
    expect(parseOpenTicket({ ticket: '0' })).toBeNull()
    expect(parseOpenTicket({})).toBeNull()
  })
})

describe('ticket side panel', () => {
  it('opens over the page when a ticket is clicked, and shows the ticket', async () => {
    const { router, wrapper } = await mountPage('/projects/SUP/board')
    expect(dialog()).toBeNull()

    await wrapper.get('[data-test="same"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('board')
    expect(dialog()?.getAttribute('aria-modal')).toBe('true')
    expect(dialog()?.getAttribute('aria-label')).toBe('SUP-5')
    expect(dialog()?.textContent).toContain('Ticket number 5')
    expect(document.activeElement).toBe(dialog())
    expect(dialog()?.querySelector('a[href="/tickets/5"]')?.textContent).toContain('Open full page')
  })

  it('opens straight from a shared link', async () => {
    await mountPage('/projects/SUP/board?ticket=7')

    expect(dialog()?.textContent).toContain('Ticket number 7')
  })

  it('closes with the close button and with Escape, keeping the filters', async () => {
    const { router } = await mountPage('/projects/SUP/board?priority=High&ticket=5')

    dialog()!.querySelector<HTMLButtonElement>('button[aria-label="Close ticket"]')!.click()
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/projects/SUP/board?priority=High')

    await router.push('/projects/SUP/board?priority=High&ticket=5')
    await flushPromises()
    dialog()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()
    expect(router.currentRoute.value.query.ticket).toBeUndefined()
  })

  it('deleting from the panel closes it and starts the delete with Undo', async () => {
    vi.useFakeTimers()
    const { router } = await mountPage('/projects/SUP/board?ticket=5')
    await vi.runOnlyPendingTimersAsync()
    const tickets = useTicketsStore()

    Array.from(dialog()!.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Delete')!.click()
    await flushPromises()
    Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Delete ticket')!.click()
    await flushPromises()

    expect(router.currentRoute.value.query.ticket).toBeUndefined()
    expect(tickets.isPendingDelete(5)).toBe(true)
    vi.useRealTimers()
  })
})
