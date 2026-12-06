import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { projectsApi } from '@/api/projects'
import { useCustomersStore } from '@/stores/customers'
import { useLabelsStore } from '@/stores/labels'
import { useTicketsStore } from '@/stores/tickets'
import type { CustomerSummary } from '@/types/project'

type Spy<T> = () => { mockImplementation(fn: () => Promise<T[]>): unknown }

/** One answer (or failure) per request, given by the test in whatever order it likes. */
function controlledApi<T>(spyOn: Spy<T>) {
  const answers: ((value: T[]) => void)[] = []
  const failures: ((error: Error) => void)[] = []
  spyOn().mockImplementation(
    () =>
      new Promise<T[]>((resolve, reject) => {
        answers.push(resolve)
        failures.push(reject)
      }),
  )
  return { answers, failures }
}

interface Case<T> {
  name: string
  spyOn: Spy<T>
  useStore: () => { load(projectKey: string): Promise<void>; forProject(projectKey: string): readonly T[] }
  older: T[]
  newer: T[]
}

const customer = (email: string): CustomerSummary => ({ name: email, email, ticketCount: 1, activeCount: 1 })

const customersCase: Case<CustomerSummary> = {
  name: 'customers store',
  spyOn: () => vi.spyOn(projectsApi, 'customers'),
  useStore: useCustomersStore,
  older: [customer('alex@contoso.example')],
  newer: [customer('alex@contoso.example'), customer('sam@new.example')],
}

const labelsCase: Case<string> = {
  name: 'labels store',
  spyOn: () => vi.spyOn(projectsApi, 'labels'),
  useStore: useLabelsStore,
  older: ['billing'],
  newer: ['billing', 'mobile'],
}

function reloadSuite<T>({ name, spyOn, useStore, older, newer }: Case<T>) {
  describe(`${name}: overlapping reloads`, () => {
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

    it('keeps the newest answer when an older reload answers last', async () => {
      const { answers } = controlledApi(spyOn)
      const store = useStore()
      const first = store.load('SUP')
      answers[0]!(older)
      await first

      await ticketChanged() // a slow reload...
      await ticketChanged() // ...overtaken by a later one
      expect(answers).toHaveLength(3)

      answers[2]!(newer)
      await flushPromises()
      answers[1]!(older)
      await flushPromises()

      expect(store.forProject('SUP')).toEqual(newer)
    })

    it('asks again when a ticket changes while the first load is still on its way', async () => {
      const { answers } = controlledApi(spyOn)
      const store = useStore()
      void store.load('SUP')

      await ticketChanged()
      expect(answers).toHaveLength(2)

      // The first answer (read before the change) shows until the newer one comes, and doesn't end that load.
      answers[0]!(older)
      await flushPromises()
      expect(store.forProject('SUP')).toEqual(older)
      void store.load('SUP')
      expect(answers).toHaveLength(2)

      answers[1]!(newer)
      await flushPromises()
      expect(store.forProject('SUP')).toEqual(newer)
    })

    it('keeps a first load that came when the reload after it fails, and still reloads it later', async () => {
      const { answers, failures } = controlledApi(spyOn)
      const store = useStore()
      void store.load('SUP')
      await ticketChanged()
      expect(answers).toHaveLength(2)

      answers[0]!(older)
      failures[1]!(new Error('Network error'))
      await flushPromises()
      expect(store.forProject('SUP')).toEqual(older)

      await ticketChanged()
      expect(answers).toHaveLength(3)
      answers[2]!(newer)
      await flushPromises()
      expect(store.forProject('SUP')).toEqual(newer)
    })
  })
}

reloadSuite(customersCase)
reloadSuite(labelsCase)
