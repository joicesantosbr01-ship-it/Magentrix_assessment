import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { ApiError } from '@/api/client'
import { projectsApi } from '@/api/projects'
import { ticketsApi } from '@/api/tickets'
import TicketAttachments from '@/components/ticket-detail/TicketAttachments.vue'
import TicketDetail from '@/components/ticket-detail/TicketDetail.vue'
import TicketDetailsPanel from '@/components/ticket-detail/TicketDetailsPanel.vue'
import TicketDrawer from '@/components/ticket-detail/TicketDrawer.vue'
import { useOpenTicket } from '@/composables/useTicketLink'
import { useTicketsStore } from '@/stores/tickets'
import { makeTicket } from '@/test/factories'
import type { Sprint } from '@/types/project'
import type { Ticket } from '@/types/ticket'

let server: Record<number, Ticket>
const mounted: VueWrapper[] = []

beforeEach(() => {
  setActivePinia(createPinia())
  server = { 5: makeTicket({ id: 5, title: 'Ticket five' }), 6: makeTicket({ id: 6, title: 'Ticket six' }) }
  vi.spyOn(ticketsApi, 'get').mockImplementation(async (id) => ({ ...server[id]! }))
  vi.spyOn(ticketsApi, 'activity').mockResolvedValue([])
  vi.spyOn(ticketsApi, 'attachments').mockResolvedValue([])
  vi.spyOn(projectsApi, 'labels').mockResolvedValue([])
  vi.spyOn(ticketsApi, 'list').mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 6 })
  vi.spyOn(ticketsApi, 'update').mockImplementation(async (id, changes) => {
    server[id] = { ...server[id]!, ...changes, version: server[id]!.version + 1 } as Ticket
    return { ...server[id]! }
  })
})

afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

function makeRouter(page: ReturnType<typeof defineComponent>) {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/board', name: 'board', component: page },
      { path: '/tickets/:id', name: 'ticket-detail', component: { render: () => null } },
    ],
  })
}

async function mountDetail(id: number) {
  const Page = defineComponent({ props: { id: { type: Number, required: true } }, setup: (props) => () => h(TicketDetail, { id: props.id }) })
  // Rendered by a RouterView, as in the app, so the ticket's leave guards have a route to attach to.
  const Host = defineComponent({ props: { id: { type: Number, required: true } }, setup: (props) => () => h(RouterView, { id: props.id }) })
  const router = makeRouter(Page)
  await router.push('/board')
  const wrapper = mount(Host, { props: { id }, global: { plugins: [router] }, attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

const button = (root: ParentNode, text: string) => Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.trim() === text)!

describe('ticket edit form', () => {
  it('keeps typed text when another field is saved from the details panel', async () => {
    const wrapper = await mountDetail(5)
    button(document.body, 'Edit').click()
    await flushPromises()

    const title = wrapper.get('form input')
    await title.setValue('My unsaved new title')
    await wrapper.get('aside select').setValue('InProgress')
    await flushPromises()

    expect(useTicketsStore().byId[5]!.version).toBe(2)
    expect((wrapper.get('form input').element as HTMLInputElement).value).toBe('My unsaved new title')
  })

  it('takes a newer value for a field the manager has not touched', async () => {
    const wrapper = await mountDetail(5)
    button(document.body, 'Edit').click()
    await flushPromises()

    await wrapper.get('form input').setValue('Typed title')
    useTicketsStore().upsert({ ...server[5]!, description: 'Changed elsewhere', version: 3 })
    await flushPromises()

    expect((wrapper.get('form input').element as HTMLInputElement).value).toBe('Typed title')
    expect((wrapper.get('form textarea').element as HTMLTextAreaElement).value).toBe('Changed elsewhere')
  })

  it.each([
    ['a refused field', new ApiError(400, 'Validation failed', undefined, { title: 'Title is taken.' })],
    ['a stale version', new ApiError(409, 'This ticket was changed by someone else')],
    ['a network error', new ApiError(0, 'Network error')],
  ])('keeps the typed text after a save that fails with %s', async (_, failure) => {
    vi.mocked(ticketsApi.update).mockRejectedValue(failure)
    const wrapper = await mountDetail(5)
    button(document.body, 'Edit').click()
    await flushPromises()

    await wrapper.get('form input').setValue('My new title')
    await wrapper.get('form[novalidate]').trigger('submit')
    await flushPromises()

    expect(ticketsApi.update).toHaveBeenCalled()
    expect(useTicketsStore().byId[5]!.title).toBe('Ticket five')
    expect((wrapper.get('form input').element as HTMLInputElement).value).toBe('My new title')
  })
})

describe('comment drafts', () => {
  it('stay with their own ticket when the panel moves to another one', async () => {
    const wrapper = await mountDetail(5)
    useTicketsStore().upsert(server[6]!)
    await wrapper.get('textarea').setValue('Draft meant for ticket 5')

    await wrapper.setProps({ id: 6 })
    await flushPromises()
    expect(wrapper.text()).toContain('Ticket six')
    expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('')

    await wrapper.setProps({ id: 5 })
    await flushPromises()
    expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('Draft meant for ticket 5')
    await wrapper.get('textarea').setValue('')
  })

  it("a comment saved after the panel moved on is not added to the other ticket's timeline", async () => {
    let finish: (value: Awaited<ReturnType<typeof ticketsApi.addComment>>) => void = () => {}
    vi.spyOn(ticketsApi, 'addComment').mockImplementation(() => new Promise((resolve) => (finish = resolve)))
    const wrapper = await mountDetail(5)
    useTicketsStore().upsert(server[6]!)

    await wrapper.get('textarea').setValue('Note for five')
    await wrapper.get('form:not([novalidate])').trigger('submit')
    await wrapper.setProps({ id: 6 })
    await flushPromises()
    finish({ id: 1, ticketId: 5, author: 'Alex Morgan', text: 'Note for five', createdAt: '2026-12-05T09:00:00Z' })
    await flushPromises()

    expect(wrapper.text()).not.toContain('Note for five')
  })

  it('a composer shown again while its comment is posting does not offer the text a second time', async () => {
    let finish: (value: Awaited<ReturnType<typeof ticketsApi.addComment>>) => void = () => {}
    vi.spyOn(ticketsApi, 'addComment').mockImplementation(() => new Promise((resolve) => (finish = resolve)))
    const wrapper = await mountDetail(5)
    useTicketsStore().upsert(server[6]!)

    await wrapper.get('textarea').setValue('Posted once')
    await wrapper.get('form:not([novalidate])').trigger('submit')
    await wrapper.setProps({ id: 6 })
    await flushPromises()
    await wrapper.setProps({ id: 5 })
    await flushPromises()
    expect(wrapper.get('form:not([novalidate]) button[type="submit"]').attributes('disabled')).toBeDefined()

    finish({ id: 1, ticketId: 5, author: 'Alex Morgan', text: 'Posted once', createdAt: '2026-12-05T09:00:00Z' })
    await flushPromises()

    expect(ticketsApi.addComment).toHaveBeenCalledTimes(1)
    expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('')
  })
})

describe('details panel sprint', () => {
  const sprint = (id: number, state: Sprint['state']) => ({ id, name: `Sprint ${id}`, state }) as Sprint
  // The panel links to tickets (RelatedTickets), so it needs a router that has settled on a page.
  const routerAtBoard = async () => {
    const router = makeRouter(defineComponent({ render: () => null }))
    await router.push('/board')
    return router
  }

  it('is locked, with the reason, for a done ticket of a completed sprint', async () => {
    const done = makeTicket({ id: 5, status: 'Closed', sprintId: 1, sprintName: 'Sprint 1' })
    const wrapper = mount(TicketDetailsPanel, { props: { ticket: done, team: [], sprints: [sprint(1, 'Completed'), sprint(2, 'Active')] }, global: { plugins: [await routerAtBoard()], stubs: { RouterLink: true } } })
    mounted.push(wrapper)
    const select = wrapper.findAll('select').find((s) => s.element.labels?.[0]?.textContent === 'Sprint')!

    expect(select.attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('Done tickets stay in the completed sprint')
  })

  it('stays open for a reopened ticket and for a done ticket of an active sprint', async () => {
    const wrapper = mount(TicketDetailsPanel, {
      props: { ticket: makeTicket({ id: 5, status: 'Open', sprintId: 1 }), team: [], sprints: [sprint(1, 'Completed'), sprint(2, 'Active')] },
      global: { plugins: [await routerAtBoard()], stubs: { RouterLink: true } },
    })
    mounted.push(wrapper)
    const select = () => wrapper.findAll('select').find((s) => s.element.labels?.[0]?.textContent === 'Sprint')!
    expect(select().attributes('disabled')).toBeUndefined()

    await wrapper.setProps({ ticket: makeTicket({ id: 5, status: 'Resolved', sprintId: 2 }) })
    expect(select().attributes('disabled')).toBeUndefined()
  })
})

describe('closing the side panel', () => {
  const Page = defineComponent({
    setup() {
      const open = useOpenTicket()
      return () => h(TicketDrawer, { ticketId: open.id.value, onClose: open.close })
    },
  })

  async function openPanel() {
    const router = makeRouter(Page)
    await router.push('/board?ticket=5')
    mounted.push(mount({ render: () => h(RouterView) }, { global: { plugins: [router] }, attachTo: document.body }))
    await flushPromises()
    return router
  }

  const panel = () => document.body.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]')!
  const discardDialog = () => Array.from(document.querySelectorAll('[role="dialog"]')).find((d) => d.textContent?.includes('Discard your changes?'))!
  const escape = (target: Element) => target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))

  it('asks before Escape drops an edit with unsaved changes, and keeps it on Cancel', async () => {
    const router = await openPanel()
    button(panel(), 'Edit').click()
    await flushPromises()
    const title = panel().querySelector<HTMLInputElement>('form input')!
    title.value = 'Half-typed title'
    title.dispatchEvent(new Event('input'))
    await flushPromises()

    escape(title)
    await flushPromises()
    expect(router.currentRoute.value.query.ticket).toBe('5')
    expect(discardDialog()).toBeDefined()

    button(discardDialog(), 'Cancel').click()
    await flushPromises()
    expect(router.currentRoute.value.query.ticket).toBe('5')
    expect(panel().querySelector<HTMLInputElement>('form input')!.value).toBe('Half-typed title')

    escape(panel().querySelector('form input')!)
    await flushPromises()
    button(discardDialog(), 'Discard changes').click()
    await flushPromises()
    expect(router.currentRoute.value.query.ticket).toBeUndefined()
  })

  it('closes at once when nothing is unsaved', async () => {
    const router = await openPanel()
    button(panel(), 'Edit').click()
    await flushPromises()

    escape(panel())
    await flushPromises()
    expect(router.currentRoute.value.query.ticket).toBeUndefined()
  })

  it('keeps the page behind locked while a dialog inside it opens and closes', async () => {
    await openPanel()
    expect(document.body.style.overflow).toBe('hidden')

    button(panel(), 'Delete').click()
    await flushPromises()
    button(document.body, 'Cancel').click()
    await flushPromises()

    expect(panel()).not.toBeNull()
    expect(document.body.style.overflow).toBe('hidden')
  })
})

describe('attachments', () => {
  it('an upload that finishes after the section moved to another ticket refreshes the ticket that got the file', async () => {
    let finish: (value: Awaited<ReturnType<typeof ticketsApi.addAttachment>>) => void = () => {}
    vi.spyOn(ticketsApi, 'addAttachment').mockImplementation(() => new Promise((resolve) => (finish = resolve)))
    const wrapper = mount(TicketAttachments, { props: { ticketId: 5 }, attachTo: document.body })
    mounted.push(wrapper)
    await flushPromises()

    const input = wrapper.get('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['log'], 'log.txt', { type: 'text/plain' })], configurable: true })
    await input.trigger('change')
    await wrapper.setProps({ ticketId: 6 })
    await flushPromises()
    vi.mocked(ticketsApi.get).mockClear()

    finish({ id: 1, ticketId: 5, fileName: 'log.txt', contentType: 'text/plain', size: 3, isImage: false, uploadedBy: 'Alex Morgan', createdAt: '2026-12-05T09:00:00Z' })
    await flushPromises()

    expect(vi.mocked(ticketsApi.get).mock.calls.map(([id]) => id)).toEqual([5])
    expect(wrapper.emitted('changed')).toBeUndefined()
  })
})
