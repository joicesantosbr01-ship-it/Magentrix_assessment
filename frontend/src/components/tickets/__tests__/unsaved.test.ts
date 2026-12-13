import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import CreateTicketDialog from '@/components/tickets/CreateTicketDialog.vue'
import { projectsApi } from '@/api/projects'
import { dashboardApi } from '@/api/dashboard'

async function dialog() {
  const pinia = createPinia()
  setActivePinia(pinia)
  vi.spyOn(projectsApi, 'list').mockResolvedValue([])
  vi.spyOn(projectsApi, 'labels').mockResolvedValue([])
  vi.spyOn(dashboardApi, 'team').mockResolvedValue([])
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })
  const wrapper = mount(CreateTicketDialog, {
    props: { open: true, 'onUpdate:open': (open: boolean) => wrapper.setProps({ open }) },
    global: { plugins: [pinia, router] },
    attachTo: document.body,
  })
  await flushPromises()
  const description = () => document.querySelector<HTMLTextAreaElement>('textarea')
  const type = async (text: string) => {
    description()!.value = text
    description()!.dispatchEvent(new Event('input'))
    await flushPromises()
  }
  const escape = async () => {
    description()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()
  }
  const press = async (name: string) => {
    ;[...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === name)!.click()
    await flushPromises()
  }
  const reloadAsks = () => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  }
  return { wrapper, description, type, escape, press, reloadAsks }
}

beforeEach(() => (document.body.innerHTML = ''))

describe('New ticket: typed text is not thrown away by accident', () => {
  it('closes at once while nothing is typed', async () => {
    const { wrapper, description, escape, reloadAsks } = await dialog()
    expect(reloadAsks()).toBe(false)

    await escape()

    expect(description()).toBeNull()
    wrapper.unmount()
  })

  it('asks before Escape drops what was typed, and keeps it on Cancel', async () => {
    const { wrapper, description, type, escape, press, reloadAsks } = await dialog()
    await type('A long description')
    expect(reloadAsks()).toBe(true)

    await escape()

    expect(document.body.textContent).toContain('Discard this ticket?')
    ;[...document.querySelectorAll('[role="dialog"]')].at(-1)!.querySelector<HTMLButtonElement>('[data-autofocus]')!.click()
    await flushPromises()
    expect(description()!.value).toBe('A long description')

    await escape()
    await press('Discard')
    expect(description()).toBeNull()
    wrapper.unmount()
  })
})
