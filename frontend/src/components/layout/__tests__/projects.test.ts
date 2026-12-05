import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { projectsApi, sprintsApi } from '@/api/projects'
import ProjectSwitcher from '@/components/layout/ProjectSwitcher.vue'
import { useProjectsStore } from '@/stores/projects'
import { useTicketsStore } from '@/stores/tickets'
import type { Project } from '@/types/project'
import ProjectLayout from '@/views/ProjectLayout.vue'

const projects: Project[] = [
  { id: 1, key: 'BILL', name: 'Billing', activeTickets: 8, activeSprintName: 'Sprint 2', createdAt: '2026-11-01T09:00:00Z' },
  { id: 2, key: 'TECH', name: 'Technical', activeTickets: 11, activeSprintName: null, createdAt: '2026-11-01T09:00:00Z' },
]

const Page = { template: '<p>project page</p>' }

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/projects', name: 'projects', component: Page },
      {
        path: '/projects/:key',
        component: ProjectLayout,
        props: (route) => ({ projectKey: String(route.params.key) }),
        children: [
          { path: 'board', name: 'board', component: Page },
          { path: 'backlog', name: 'backlog', component: Page },
          { path: 'tickets', name: 'tickets', component: Page },
        ],
      },
    ],
  })
}

async function mountAt(path: string, component: object = { template: '<RouterView />' }) {
  const router = makeRouter()
  await router.push(path)
  await router.isReady()
  const wrapper = mount(component, { global: { plugins: [router] }, attachTo: document.body })
  await flushPromises()
  return { wrapper, router }
}

beforeEach(() => {
  setActivePinia(createPinia())
  document.body.innerHTML = ''
  localStorage.clear()
  vi.spyOn(projectsApi, 'list').mockResolvedValue(projects)
  vi.spyOn(sprintsApi, 'list').mockResolvedValue([])
})

describe('ProjectLayout', () => {
  it('makes the project in the URL the current one, remembers it and loads its sprints', async () => {
    const { wrapper } = await mountAt('/projects/TECH/board')

    expect(wrapper.text()).toBe('project page')
    expect(useProjectsStore().current?.name).toBe('Technical')
    expect(localStorage.getItem('supportdesk.project')).toBe('TECH')
    expect(sprintsApi.list).toHaveBeenCalledWith('TECH', expect.anything())
  })

  it('says so when the project does not exist, with a way to the project list', async () => {
    const { wrapper } = await mountAt('/projects/NOPE/board')

    expect(wrapper.text()).toContain('Project not found')
    expect(wrapper.text()).toContain('NOPE')
    expect(wrapper.get('a').attributes('href')).toBe('/projects')
    expect(useProjectsStore().current).toBeNull()
  })

  it('empties the ticket list when the project changes, so the old rows never show under the new name', async () => {
    const { router } = await mountAt('/projects/BILL/tickets')
    const reset = vi.spyOn(useTicketsStore(), 'resetList')

    await router.push('/projects/TECH/tickets')
    await flushPromises()

    expect(reset).toHaveBeenCalledTimes(1)
    expect(useProjectsStore().currentKey).toBe('TECH')
  })

  it('offers to try again when the projects cannot be loaded', async () => {
    vi.mocked(projectsApi.list).mockRejectedValue(new Error('offline'))
    const { wrapper } = await mountAt('/projects/BILL/board')

    expect(wrapper.text()).toContain("Couldn't load projects")
    expect(wrapper.findAll('button').some((b) => b.text() === 'Try again')).toBe(true)
  })
})

describe('ProjectSwitcher', () => {
  it('lists every project with its running sprint, and links to the same page without the old filters', async () => {
    const router = makeRouter()
    await router.push('/projects/BILL/backlog?priority=High')
    await router.isReady()
    const store = useProjectsStore()
    await store.load()
    store.setCurrent('BILL')
    store.lastPage = 'backlog'
    const wrapper = mount(ProjectSwitcher, { global: { plugins: [router] }, attachTo: document.body })
    await flushPromises()

    const trigger = wrapper.get('button[aria-haspopup="menu"]')
    expect(trigger.text()).toContain('Billing')
    await trigger.trigger('click')
    await flushPromises()

    const links = wrapper.findAll('a[role="menuitem"]')
    expect(links.map((a) => a.attributes('href'))).toEqual(['/projects/BILL/backlog', '/projects/TECH/backlog', '/projects'])
    expect(links[0]!.text()).toContain('Sprint 2')
    expect(links[1]!.text()).toContain('No active sprint')
    expect(links[0]!.attributes('aria-current')).toBe('true')
    expect(document.activeElement).toBe(links[0]!.element)
  })

  it('closes on Escape and returns focus to the button', async () => {
    const router = makeRouter()
    await router.push('/projects')
    await router.isReady()
    const wrapper = mount(ProjectSwitcher, { global: { plugins: [router] }, attachTo: document.body })
    await flushPromises()
    const trigger = wrapper.get('button[aria-haspopup="menu"]')

    await trigger.trigger('click')
    await flushPromises()
    await wrapper.get('[role="menu"]').trigger('keydown', { key: 'Escape' })

    expect(wrapper.find('[role="menu"]').exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)
  })
})
