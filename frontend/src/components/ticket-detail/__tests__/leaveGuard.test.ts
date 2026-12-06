import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, RouterView, type Router } from 'vue-router'
import { projectsApi, sprintsApi } from '@/api/projects'
import { ticketsApi } from '@/api/tickets'
import { useTicketsStore } from '@/stores/tickets'
import { makeTicket } from '@/test/factories'
import type { Project } from '@/types/project'
import ProjectLayout from '@/views/ProjectLayout.vue'
import TicketDetailView from '@/views/TicketDetailView.vue'

/**
 * Unsaved edits in a ticket are not dropped by a link inside it or by Back. The side panel is not the
 * route component (it sits next to the RouterView of ProjectLayout), so the real layout is used here.
 */

const sup: Project = { id: 1, key: 'SUP', name: 'Support', activeTickets: 3, activeSprintName: null, createdAt: '2026-11-01T09:00:00Z' }
const mounted: VueWrapper[] = []

beforeEach(() => {
  setActivePinia(createPinia())
  vi.spyOn(projectsApi, 'list').mockResolvedValue([sup])
  vi.spyOn(projectsApi, 'labels').mockResolvedValue([])
  vi.spyOn(sprintsApi, 'list').mockResolvedValue([])
  vi.spyOn(ticketsApi, 'get').mockImplementation(async (id) => makeTicket({ id, title: `Ticket number ${id}` }))
  vi.spyOn(ticketsApi, 'activity').mockResolvedValue([])
  vi.spyOn(ticketsApi, 'attachments').mockResolvedValue([])
  // The customer's tickets, for the related links in the details panel.
  vi.spyOn(ticketsApi, 'list').mockResolvedValue({ items: [5, 6, 7].map((id) => makeTicket({ id, title: `Ticket number ${id}` })), totalCount: 3, page: 1, pageSize: 6 })
})

afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  vi.useRealTimers()
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

function makeRouter(): Router {
  const page = (name: string) => ({ render: () => h('p', name) })
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/projects', name: 'projects', component: page('projects') },
      {
        path: '/projects/:key',
        component: ProjectLayout,
        props: (route) => ({ projectKey: String(route.params.key) }),
        children: [
          { path: 'board', name: 'board', component: page('board') },
          { path: 'tickets', name: 'tickets', component: page('tickets') },
        ],
      },
      { path: '/tickets/:id', name: 'ticket-detail', component: TicketDetailView, props: (route) => ({ id: Number(route.params.id) }) },
    ],
  })
}

async function mountAt(url: string) {
  const router = makeRouter()
  await router.push(url)
  mounted.push(mount({ render: () => h('main', { id: 'main', tabindex: -1 }, [h(RouterView)]) }, { global: { plugins: [router] }, attachTo: document.body }))
  await flushPromises()
  return router
}

const dialogs = () => Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'))
const discardDialogs = () => dialogs().filter((d) => d.textContent?.includes('Discard your changes?'))
const panel = () => dialogs().find((d) => d.getAttribute('aria-label') === 'SUP-5')!
const button = (root: ParentNode, text: string) => Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.trim() === text)!
const link = (root: ParentNode, text: string) => Array.from(root.querySelectorAll('a')).find((a) => a.textContent?.includes(text))!
const titleField = (root: ParentNode = document) => root.querySelector<HTMLInputElement>('form input')!

async function editTitle(root: ParentNode, value: string) {
  button(root, 'Edit').click()
  await flushPromises()
  const title = titleField(root)
  title.value = value
  title.dispatchEvent(new Event('input'))
  await flushPromises()
}

describe('side panel with unsaved edits', () => {
  it("asks before a related ticket's link drops them, and Cancel keeps the edits, the ticket and focus in the panel", async () => {
    const router = await mountAt('/projects/SUP/board?ticket=5')
    await editTitle(panel(), 'Half-typed title')
    // A click on a link doesn't focus it in every browser: nothing in the panel has focus then.
    ;(document.activeElement as HTMLElement).blur()

    link(panel(), 'Ticket number 6').click()
    await flushPromises()

    expect(discardDialogs()).toHaveLength(1)
    expect(discardDialogs()[0]!.textContent).toContain("Your edits to SUP-5 haven't been saved.")
    expect(router.currentRoute.value.fullPath).toBe('/projects/SUP/board?ticket=5')

    button(discardDialogs()[0]!, 'Cancel').click()
    await flushPromises()

    expect(discardDialogs()).toHaveLength(0)
    expect(router.currentRoute.value.fullPath).toBe('/projects/SUP/board?ticket=5')
    expect(titleField(panel()).value).toBe('Half-typed title')
    expect(document.activeElement).toBe(titleField(panel()))
  })

  it('follows the link once the edits are discarded', async () => {
    const router = await mountAt('/projects/SUP/board?ticket=5')
    await editTitle(panel(), 'Half-typed title')

    link(panel(), 'tickets from this customer').click()
    await flushPromises()
    button(discardDialogs()[0]!, 'Discard changes').click()
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('tickets')
    expect(router.currentRoute.value.query.customer).toBe('maria@northwind.example')
    expect(discardDialogs()).toHaveLength(0)
  })

  it('asks before "Open full page" and Back', async () => {
    const router = await mountAt('/projects/SUP/board')
    await router.push('/projects/SUP/board?ticket=5')
    await flushPromises()
    await editTitle(panel(), 'Half-typed title')

    link(panel(), 'Open full page').click()
    await flushPromises()
    expect(discardDialogs()).toHaveLength(1)
    expect(router.currentRoute.value.name).toBe('board')
    button(discardDialogs()[0]!, 'Cancel').click()
    await flushPromises()

    router.back()
    await flushPromises()
    expect(discardDialogs()).toHaveLength(1)
    expect(router.currentRoute.value.query.ticket).toBe('5')
    button(discardDialogs()[0]!, 'Discard changes').click()
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/projects/SUP/board')
  })

  describe('Back while asking', () => {
    const shown = (router: Router) => router.currentRoute.value.fullPath
    const addressBar = (router: Router) => router.options.history.location

    async function editedAfterTwoPages() {
      const router = await mountAt('/projects/SUP/tickets')
      await router.push('/projects/SUP/board')
      await router.push('/projects/SUP/board?ticket=5')
      await flushPromises()
      await editTitle(panel(), 'Half-typed title')
      return router
    }

    async function back(router: Router) {
      router.back()
      await flushPromises()
    }

    it('Back then Cancel keeps the address bar on the ticket', async () => {
      const router = await editedAfterTwoPages()
      await back(router)
      button(discardDialogs()[0]!, 'Cancel').click()
      await flushPromises()

      expect(shown(router)).toBe('/projects/SUP/board?ticket=5')
      expect(addressBar(router)).toBe('/projects/SUP/board?ticket=5')
    })

    it('a second Back is undone and the question stays; Discard goes where the first one led', async () => {
      const router = await editedAfterTwoPages()
      await back(router)
      await back(router)
      expect(discardDialogs()).toHaveLength(1)
      expect(addressBar(router)).toBe('/projects/SUP/board')

      button(discardDialogs()[0]!, 'Discard changes').click()
      await flushPromises()

      expect(discardDialogs()).toHaveLength(0)
      expect(shown(router)).toBe('/projects/SUP/board')
      expect(addressBar(router)).toBe('/projects/SUP/board')
      await back(router)
      expect(shown(router)).toBe('/projects/SUP/tickets')
    })

    it('two Backs then Cancel stay on the ticket, address bar included', async () => {
      const router = await editedAfterTwoPages()
      await back(router)
      await back(router)
      button(discardDialogs()[0]!, 'Cancel').click()
      await flushPromises()

      expect(shown(router)).toBe('/projects/SUP/board?ticket=5')
      expect(addressBar(router)).toBe('/projects/SUP/board?ticket=5')
      expect(titleField(panel()).value).toBe('Half-typed title')
    })

    it('a Back after a link keeps the question about the link', async () => {
      const router = await editedAfterTwoPages()
      link(panel(), 'Ticket number 6').click()
      await flushPromises()
      await back(router)
      expect(discardDialogs()).toHaveLength(1)

      button(discardDialogs()[0]!, 'Discard changes').click()
      await flushPromises()

      expect(shown(router)).toBe('/projects/SUP/board?ticket=6')
      expect(addressBar(router)).toBe('/projects/SUP/board?ticket=6')
    })

    it("Back with the panel's own question open: Discard closes both questions with the panel", async () => {
      const router = await editedAfterTwoPages()
      titleField(panel()).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      await flushPromises()
      await back(router)
      expect(discardDialogs()).toHaveLength(2)

      // The one on top asks about Back.
      button(discardDialogs().find((d) => d.textContent?.includes('Leaving drops them'))!, 'Discard changes').click()
      await flushPromises()

      expect(discardDialogs()).toHaveLength(0)
      expect(panel()).toBeUndefined()
      expect(shown(router)).toBe('/projects/SUP/board')
    })
  })

  it('a second link while asking replaces the first question', async () => {
    const router = await mountAt('/projects/SUP/board?ticket=5')
    await editTitle(panel(), 'Half-typed title')

    link(panel(), 'Ticket number 6').click()
    await flushPromises()
    link(panel(), 'Ticket number 7').click()
    await flushPromises()
    expect(discardDialogs()).toHaveLength(1)

    button(discardDialogs()[0]!, 'Discard changes').click()
    await flushPromises()
    expect(router.currentRoute.value.query.ticket).toBe('7')
  })

  it('follows links at once when nothing is unsaved, also with the form open', async () => {
    const router = await mountAt('/projects/SUP/board?ticket=5')
    button(panel(), 'Edit').click()
    await flushPromises()

    link(panel(), 'Ticket number 6').click()
    await flushPromises()

    expect(discardDialogs()).toHaveLength(0)
    expect(router.currentRoute.value.query.ticket).toBe('6')
  })

  it('does not ask for a change that keeps the ticket open, like dropping ?edit=1', async () => {
    const router = await mountAt('/projects/SUP/board?ticket=5')
    await editTitle(panel(), 'Half-typed title')

    await router.push('/projects/SUP/board?ticket=5&priority=High')
    await flushPromises()

    expect(discardDialogs()).toHaveLength(0)
    expect(router.currentRoute.value.query.priority).toBe('High')
    expect(titleField(panel()).value).toBe('Half-typed title')
  })

  it("asks only once when the panel's own close is confirmed", async () => {
    const router = await mountAt('/projects/SUP/board?ticket=5')
    await editTitle(panel(), 'Half-typed title')

    titleField(panel()).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()
    expect(discardDialogs()).toHaveLength(1)

    button(discardDialogs()[0]!, 'Discard changes').click()
    await flushPromises()

    expect(discardDialogs()).toHaveLength(0)
    expect(router.currentRoute.value.query.ticket).toBeUndefined()
  })

  it('deleting the ticket does not ask: the delete was confirmed already', async () => {
    vi.useFakeTimers()
    const router = await mountAt('/projects/SUP/board?ticket=5')
    await vi.runOnlyPendingTimersAsync()
    await editTitle(panel(), 'Half-typed title')

    button(panel(), 'Delete').click()
    await flushPromises()
    button(document.body, 'Delete ticket').click()
    await flushPromises()

    expect(discardDialogs()).toHaveLength(0)
    expect(router.currentRoute.value.query.ticket).toBeUndefined()
    expect(useTicketsStore().isPendingDelete(5)).toBe(true)
  })

  it('removes its guards when the panel closes', async () => {
    const router = await mountAt('/projects/SUP/board?ticket=5')
    const layout = router.getRoutes().find((r) => r.path === '/projects/:key')!
    // On the layout's record: the panel sits next to the RouterView, not inside it.
    expect(layout.leaveGuards.size + layout.updateGuards.size).toBe(2)

    await router.push('/projects/SUP/board')
    await flushPromises()

    expect(panel()).toBeUndefined()
    expect(layout.leaveGuards.size + layout.updateGuards.size).toBe(0)
  })
})

describe('ticket page with unsaved edits', () => {
  it('asks before leaving, stays on Cancel and leaves on Discard', async () => {
    const router = await mountAt('/tickets/5')
    await editTitle(document, 'Half-typed title')

    const cancelled = router.push('/projects/SUP/board')
    await flushPromises()
    expect(discardDialogs()).toHaveLength(1)
    button(discardDialogs()[0]!, 'Cancel').click()
    await cancelled
    expect(router.currentRoute.value.fullPath).toBe('/tickets/5')
    expect(titleField().value).toBe('Half-typed title')

    const confirmed = router.push('/projects/SUP/board')
    await flushPromises()
    expect(discardDialogs()).toHaveLength(1)
    button(discardDialogs()[0]!, 'Discard changes').click()
    await confirmed
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('board')
  })

  it("asks before the breadcrumb and a related ticket's page", async () => {
    const router = await mountAt('/tickets/5')
    await editTitle(document, 'Half-typed title')

    document.querySelector<HTMLAnchorElement>('nav[aria-label="Breadcrumb"] a')!.click()
    await flushPromises()
    expect(discardDialogs()).toHaveLength(1)
    button(discardDialogs()[0]!, 'Cancel').click()
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/tickets/5')
    expect(titleField().value).toBe('Half-typed title')

    link(document, 'Ticket number 6').click()
    await flushPromises()
    expect(discardDialogs()).toHaveLength(1)
    button(discardDialogs()[0]!, 'Discard changes').click()
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/tickets/6')
  })

  it('deleting the ticket leaves without asking', async () => {
    vi.useFakeTimers()
    const router = await mountAt('/tickets/5')
    await vi.runOnlyPendingTimersAsync()
    await editTitle(document, 'Half-typed title')

    button(document, 'Delete').click()
    await flushPromises()
    button(document, 'Delete ticket').click()
    await flushPromises()

    expect(discardDialogs()).toHaveLength(0)
    expect(router.currentRoute.value.name).toBe('board')
  })
})
