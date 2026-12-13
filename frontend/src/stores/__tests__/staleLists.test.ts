import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { projectsApi } from '@/api/projects'
import { useLabelsStore } from '@/stores/labels'
import { useProjectsStore } from '@/stores/projects'
import { useTicketsStore } from '@/stores/tickets'

beforeEach(() => {
  setActivePinia(createPinia())
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

async function ticketChanged() {
  useTicketsStore().notifyChanged()
  await nextTick()
  await vi.advanceTimersByTimeAsync(500)
}

describe('after a ticket changes', () => {
  it('asks again only for the list on screen, and for another when it is next shown', async () => {
    const labels = vi.spyOn(projectsApi, 'labels').mockResolvedValue([])
    const store = useLabelsStore()
    await store.load('BILL')
    await store.load('TECH')
    labels.mockClear()

    await ticketChanged()
    expect(labels.mock.calls).toEqual([['TECH']])

    await store.load('BILL')
    expect(labels.mock.calls).toEqual([['TECH'], ['BILL']])
  })

  it('recounts the open tickets the project switcher shows', async () => {
    const list = vi.spyOn(projectsApi, 'list').mockResolvedValue([])
    await useProjectsStore().load()
    list.mockClear()

    await ticketChanged()

    expect(list).toHaveBeenCalledOnce()
  })
})
