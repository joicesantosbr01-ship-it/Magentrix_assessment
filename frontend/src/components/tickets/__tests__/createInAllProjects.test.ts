import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { dashboardApi } from '@/api/dashboard'
import { labelsApi } from '@/api/labels'
import { projectsApi } from '@/api/projects'
import { ticketsApi } from '@/api/tickets'
import CreateTicketDialog from '@/components/tickets/CreateTicketDialog.vue'
import { useProjectsStore } from '@/stores/projects'
import { makeTicket } from '@/test/factories'

enableAutoUnmount(afterEach)

const projects = [
  { id: 1, key: 'BILL', name: 'Billing', activeTickets: 8, createdAt: '2026-11-01T09:00:00Z' },
  { id: 2, key: 'TECH', name: 'Technical', activeTickets: 11, createdAt: '2026-11-01T09:00:00Z' },
]

beforeEach(() => {
  setActivePinia(createPinia())
  document.body.innerHTML = ''
  vi.spyOn(projectsApi, 'list').mockResolvedValue(projects)
  vi.spyOn(projectsApi, 'labels').mockResolvedValue([])
  vi.spyOn(labelsApi, 'list').mockResolvedValue([])
  vi.spyOn(dashboardApi, 'team').mockResolvedValue(['Dana Lee'])
})

async function open(currentKey: string) {
  const store = useProjectsStore()
  await store.load()
  store.setCurrent(currentKey)
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
  await router.push('/')
  const wrapper = mount(CreateTicketDialog, { props: { open: true }, global: { plugins: [router] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

async function fillAndSubmit() {
  const set = (id: string, value: string) => {
    const el = document.body.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)!
    el.value = value
    el.dispatchEvent(new Event('input'))
  }
  const byLabel = (text: string) => {
    const label = Array.from(document.body.querySelectorAll('label')).find((l) => l.textContent?.trim().startsWith(text))!
    return label.getAttribute('for')!
  }
  set(byLabel('Title'), 'Cannot sign in')
  set(byLabel('Description'), 'It fails with an error.')
  set(byLabel('Customer name'), 'Priya Nair')
  set(byLabel('Customer email'), 'priya@northwind.io')
  await flushPromises()
  Array.from(document.body.querySelectorAll('button'))
    .find((b) => b.textContent?.includes('Create ticket'))!
    .click()
  await flushPromises()
}

describe('New ticket', () => {
  it('asks which project in the all-projects view, and creates the ticket there', async () => {
    const create = vi.spyOn(ticketsApi, 'create').mockResolvedValue(makeTicket({ id: 9 }))
    await open('ALL')

    const select = Array.from(document.body.querySelectorAll('label')).find((l) => l.textContent?.trim() === 'Project')
    expect(select).toBeTruthy()
    const element = document.body.querySelector<HTMLSelectElement>(`#${select!.getAttribute('for')}`)!
    expect(Array.from(element.options).map((o) => o.value)).toEqual(['BILL', 'TECH'])
    element.value = 'TECH'
    element.dispatchEvent(new Event('change'))
    await flushPromises()
    await fillAndSubmit()

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ projectKey: 'TECH' }))
  })

  it('offers the first project until another is chosen', async () => {
    const create = vi.spyOn(ticketsApi, 'create').mockResolvedValue(makeTicket({ id: 9 }))
    await open('ALL')
    await fillAndSubmit()

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ projectKey: 'BILL' }))
  })

  it('does not ask inside a project', async () => {
    await open('TECH')

    const labels = Array.from(document.body.querySelectorAll('label')).map((l) => l.textContent?.trim())
    expect(labels).not.toContain('Project')
  })
})
