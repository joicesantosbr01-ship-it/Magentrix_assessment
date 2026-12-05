import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { projectsApi } from '@/api/projects'
import router from '@/router'
import { useProjectsStore } from '@/stores/projects'
import type { Project } from '@/types/project'

function project(key: string, name: string): Project {
  return { id: key.length, key, name, activeTickets: 0, activeSprintName: null, createdAt: '2026-11-01T09:00:00Z' }
}

describe('router', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    window.scrollTo = vi.fn() // jsdom has no scrolling; the router scrolls to the top on navigation
    vi.spyOn(projectsApi, 'list').mockResolvedValue([project('BILL', 'Billing'), project('TECH', 'Technical')])
  })

  it('resolves a numeric ticket id to the detail page with a number prop', () => {
    const route = router.resolve('/tickets/42')
    expect(route.name).toBe('ticket-detail')
    const props = route.matched[0]!.props.default as (r: typeof route) => { id: number }
    expect(props(route)).toEqual({ id: 42 })
  })

  it.each(['/tickets/abc', '/nope', '/tickets/1/extra', '/projects/BILL/reports'])('sends %s to not-found', (path) => {
    expect(router.resolve(path).name).toBe('not-found')
  })

  it.each([
    ['/projects/BILL/board', 'board'],
    ['/projects/BILL/backlog', 'backlog'],
    ['/projects/BILL/tickets', 'tickets'],
  ])('resolves %s to the project’s %s page', (path, name) => {
    const route = router.resolve(path)
    expect(route.name).toBe(name)
    expect(route.params.key).toBe('BILL')
  })

  it('opens the first project’s board from "/" when none was used before', async () => {
    await router.push('/')
    expect(router.currentRoute.value.fullPath).toBe('/projects/BILL/board')
  })

  it('opens the board of the project used last from "/"', async () => {
    const projects = useProjectsStore()
    await projects.load()
    projects.setCurrent('TECH')

    await router.push('/projects')
    await router.push('/')

    expect(router.currentRoute.value.fullPath).toBe('/projects/TECH/board')
  })

  it('goes to the project list from "/" when there are no projects', async () => {
    vi.mocked(projectsApi.list).mockResolvedValue([])
    await router.push('/projects/BILL/board')
    await router.push('/')
    expect(router.currentRoute.value.name).toBe('projects')
  })

  it('rewrites a lower-case project key to the real one and opens the board by default', async () => {
    await router.push('/projects/tech/backlog')
    expect(router.currentRoute.value.fullPath).toBe('/projects/TECH/backlog')

    await router.push('/projects/BILL')
    expect(router.currentRoute.value.fullPath).toBe('/projects/BILL/board')
  })
})
