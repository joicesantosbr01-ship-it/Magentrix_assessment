import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { projectsApi } from '@/api/projects'
import type { CustomerSummary } from '@/types/project'
import { useTicketsStore } from './tickets'

/**
 * The customers each project's tickets came from: what the Tickets page's customer filter offers.
 * Reloaded quietly after any ticket change, so a new customer shows up and the counts stay right.
 */
export const useCustomersStore = defineStore('customers', () => {
  const byProject = ref<Record<string, CustomerSummary[]>>({})
  const loading = new Map<string, Promise<void>>()
  /** The newest request per project. Reloads can overlap; only the newest one ends the loading. */
  const latest = new Map<string, number>()
  /** The newest answer shown per project. An older answer that comes later must not win, but one that came
   * stays when a newer reload fails: nothing would ask again until the next ticket change. */
  const applied = new Map<string, number>()
  let requests = 0

  function fetch(projectKey: string): Promise<void> {
    const id = ++requests
    latest.set(projectKey, id)
    const request = projectsApi
      .customers(projectKey)
      .then((customers) => {
        if (id < (applied.get(projectKey) ?? 0)) return
        applied.set(projectKey, id)
        byProject.value[projectKey] = customers
      })
      .catch(() => {}) // the filter is a convenience; a shared ?customer= link still works without the list
      .finally(() => {
        if (latest.get(projectKey) === id) loading.delete(projectKey)
      })
    loading.set(projectKey, request)
    return request
  }

  /** Loads a project's customers once; later calls reuse what is there. */
  function load(projectKey: string): Promise<void> {
    if (byProject.value[projectKey]) return Promise.resolve()
    return loading.get(projectKey) ?? fetch(projectKey)
  }

  function forProject(projectKey: string): readonly CustomerSummary[] {
    return byProject.value[projectKey] ?? []
  }

  const tickets = useTicketsStore()
  let timer: ReturnType<typeof setTimeout> | undefined
  watch(
    () => tickets.revision,
    () => {
      clearTimeout(timer)
      // A first load still in flight may have been read before the change, so it is asked again too.
      const reload = () => new Set([...Object.keys(byProject.value), ...loading.keys()]).forEach((key) => void fetch(key))
      timer = setTimeout(reload, 500)
    },
  )

  return { load, forProject }
})
