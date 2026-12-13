import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import { ticketsApi } from '@/api/tickets'
import TicketBoard from '@/components/board/TicketBoard.vue'
import { useBoardStore } from '@/stores/board'
import { useToastStore } from '@/stores/toasts'
import { makeTicket } from '@/test/factories'
import type { Ticket, TicketStatus } from '@/types/ticket'

// Each test gets its own store, and boards are unmounted after it, so no earlier board can act on a later test's store.
let pinia: Pinia
enableAutoUnmount(afterEach)

function card(id: number, status: TicketStatus, overrides: Partial<Ticket> = {}) {
  return makeTicket({ id, status, ...overrides })
}

async function mountBoard(byStatus: Partial<Record<TicketStatus, Ticket[]>>, props = {}) {
  vi.spyOn(ticketsApi, 'list').mockImplementation(async (query) => {
    const items = byStatus[query.status![0]!] ?? []
    return { items, totalCount: items.length, page: 1, pageSize: 50 }
  })
  await useBoardStore(pinia).load('SUP', { search: '', priority: [], type: [], label: null, assignee: null })

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { render: () => null } },
      { path: '/projects/:key/tickets', name: 'tickets', component: { render: () => null } },
      { path: '/tickets/:id', name: 'ticket-detail', component: { render: () => null } },
    ],
  })
  const wrapper = mount(TicketBoard, { props, global: { plugins: [pinia, router] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

function column(wrapper: Awaited<ReturnType<typeof mountBoard>>, status: TicketStatus) {
  return wrapper.get(`section[aria-labelledby="column-${status}"]`)
}

function keys(wrapper: Awaited<ReturnType<typeof mountBoard>>, status: TicketStatus) {
  return column(wrapper, status)
    .findAll('[data-card]')
    .map((c) => c.attributes('aria-label')!.split(',')[0])
}

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  document.body.innerHTML = ''
})

describe('TicketBoard', () => {
  it('shows four columns in workflow order with their counts, and says when one is empty', async () => {
    const wrapper = await mountBoard({ Open: [card(1, 'Open'), card(2, 'Open')], Closed: [card(3, 'Closed')] })

    expect(wrapper.findAll('section h2').map((h) => h.text())).toEqual(['Open', 'In progress', 'Resolved', 'Closed'])
    expect(column(wrapper, 'Open').get('header').text()).toMatch(/^Open\s*2\s*tickets$/)
    expect(column(wrapper, 'Closed').get('header').text()).toMatch(/^Closed\s*1\s*ticket$/)
    expect(column(wrapper, 'InProgress').text()).toContain('Nothing in progress')
  })

  it('a card shows its key, title, customer and response state, and links to the ticket', async () => {
    const wrapper = await mountBoard({
      Open: [card(12, 'Open', { title: 'SSO login loops', customerName: 'Marco Ruiz', responseLabel: 'Due in 29m' })],
    })
    const first = column(wrapper, 'Open').get('[data-card]')

    expect(first.text()).toContain('SUP')
    expect(first.text()).toContain('12')
    expect(first.text()).toContain('Marco Ruiz')
    expect(first.text()).toContain('Due in 29m')
    expect(first.text()).toContain('Unreviewed')
    expect(first.get('a').attributes('href')).toBe('/tickets/12')
  })

  it('Shift+Right moves the focused card to the next status, keeps focus on it and announces the move once, in the toast', async () => {
    const wrapper = await mountBoard({ Open: [card(12, 'Open', { version: 3 })] })
    const update = vi.spyOn(ticketsApi, 'update').mockResolvedValue(card(12, 'InProgress', { version: 4 }))
    const focused = column(wrapper, 'Open').get('[data-card]')
    ;(focused.element as HTMLElement).focus()

    await focused.trigger('keydown', { key: 'ArrowRight', shiftKey: true })
    await flushPromises()

    expect(update).toHaveBeenCalledWith(12, { status: 'InProgress' }, 3)
    expect(keys(wrapper, 'InProgress')).toEqual(['SUP-12'])
    expect(keys(wrapper, 'Open')).toEqual([])
    expect(document.activeElement?.getAttribute('aria-label')).toContain('SUP-12')
    expect(useToastStore(pinia).toasts.at(-1)?.message).toBe('SUP-12 moved to In progress')
  })

  it('Shift+Left moves back, and there is nothing before Open or after Closed', async () => {
    const wrapper = await mountBoard({ Open: [card(1, 'Open')], InProgress: [card(2, 'InProgress')], Closed: [card(3, 'Closed')] })
    const update = vi.spyOn(ticketsApi, 'update').mockResolvedValue(card(2, 'Open', { version: 2 }))

    await column(wrapper, 'Open').get('[data-card]').trigger('keydown', { key: 'ArrowLeft', shiftKey: true })
    await column(wrapper, 'Closed').get('[data-card]').trigger('keydown', { key: 'ArrowRight', shiftKey: true })
    expect(update).not.toHaveBeenCalled()

    await column(wrapper, 'InProgress').get('[data-card]').trigger('keydown', { key: 'ArrowLeft', shiftKey: true })
    await flushPromises()
    expect(update).toHaveBeenCalledWith(2, { status: 'Open' }, 1)
  })

  it('plain arrow keys, and keys pressed inside the card’s controls, do not move it', async () => {
    const wrapper = await mountBoard({ Open: [card(1, 'Open')] })
    const update = vi.spyOn(ticketsApi, 'update')
    const first = column(wrapper, 'Open').get('[data-card]')

    await first.trigger('keydown', { key: 'ArrowRight' })
    await first.get('select').trigger('keydown', { key: 'ArrowRight', shiftKey: true })

    expect(update).not.toHaveBeenCalled()
  })

  it('"Move to" lists the other statuses and moves the card', async () => {
    const wrapper = await mountBoard({ Open: [card(1, 'Open')] })
    vi.spyOn(ticketsApi, 'update').mockResolvedValue(card(1, 'Closed', { version: 2 }))
    const select = column(wrapper, 'Open').get('select[aria-label="Move SUP-1 to"]')

    expect(select.findAll('option').map((o) => o.text())).toEqual(['Move to…', 'In progress', 'Resolved', 'Closed'])
    await select.setValue('Closed')
    await flushPromises()

    expect(keys(wrapper, 'Closed')).toEqual(['SUP-1'])
  })

  it('returns the card and says so when the move cannot be saved', async () => {
    const wrapper = await mountBoard({ Open: [card(1, 'Open')] })
    vi.spyOn(ticketsApi, 'update').mockRejectedValue(new ApiError(0, 'Network error'))
    vi.spyOn(ticketsApi, 'get').mockResolvedValue(card(1, 'Open'))

    await column(wrapper, 'Open').get('[data-card]').trigger('keydown', { key: 'ArrowRight', shiftKey: true })
    await flushPromises()

    expect(keys(wrapper, 'Open')).toEqual(['SUP-1'])
    expect(useToastStore(pinia).toasts.at(-1)).toMatchObject({ kind: 'error', message: "Couldn't update SUP-1. Your change was undone." })
  })

  it('offers to clear the filters when they leave every column empty', async () => {
    const wrapper = await mountBoard({}, { filtersActive: true })

    expect(wrapper.text()).toContain('No tickets match these filters')
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Clear all filters')!
      .trigger('click')
    expect(wrapper.emitted('clearFilters')).toHaveLength(1)
  })

  it('shows "n of total" and Show more when a column has more cards than are loaded', async () => {
    vi.spyOn(ticketsApi, 'list').mockImplementation(async (query) =>
      query.status![0] === 'Closed'
        ? { items: [card(1, 'Closed'), card(2, 'Closed')], totalCount: 120, page: 1, pageSize: 50 }
        : { items: [], totalCount: 0, page: 1, pageSize: 50 },
    )
    await useBoardStore(pinia).load('SUP', { search: '', priority: [], type: [], label: null, assignee: null })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { render: () => null } },
        { path: '/projects/:key/tickets', name: 'tickets', component: { render: () => null } },
        { path: '/tickets/:id', name: 'ticket-detail', component: { render: () => null } },
      ],
    })
    const wrapper = mount(TicketBoard, { global: { plugins: [pinia, router] } })
    await flushPromises()

    expect(column(wrapper, 'Closed').text()).toContain('2 of 120')
    expect(column(wrapper, 'Closed').text()).toContain('Show more')
  })
})

describe('TicketBoard: collapsing Closed', () => {
  beforeEach(() => localStorage.clear())

  const collapse = (wrapper: Awaited<ReturnType<typeof mountBoard>>) =>
    wrapper.get('button[aria-label="Collapse the Closed column"]').trigger('click')

  it('narrows the column to its name and count, and is remembered', async () => {
    const wrapper = await mountBoard({ Closed: [card(3, 'Closed')] })

    await collapse(wrapper)
    await flushPromises()

    expect(keys(wrapper, 'Closed')).toEqual([])
    expect(column(wrapper, 'Closed').text()).toMatch(/Closed\s*1\s*ticket/)
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Expand the Closed column')
    expect(localStorage.getItem('supportdesk.board.closedCollapsed')).toBe('true')

    await wrapper.get('button[aria-label="Expand the Closed column"]').trigger('click')
    expect(keys(wrapper, 'Closed')).toHaveLength(1)
  })

  it('only Closed can be collapsed', async () => {
    const wrapper = await mountBoard({})

    expect(wrapper.findAll('button[aria-label^="Collapse"]')).toHaveLength(1)
  })

  it('still takes a card moved to it, and focus goes to the button that shows it', async () => {
    vi.spyOn(ticketsApi, 'update').mockResolvedValue(card(1, 'Closed', { version: 2 }))
    const wrapper = await mountBoard({ Resolved: [card(1, 'Resolved')] })
    await collapse(wrapper)

    await column(wrapper, 'Resolved').get('[data-card]').trigger('keydown', { key: 'ArrowRight', shiftKey: true })
    await flushPromises()

    expect(column(wrapper, 'Closed').text()).toMatch(/Closed\s*1\s*ticket/)
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Expand the Closed column')
  })
})
