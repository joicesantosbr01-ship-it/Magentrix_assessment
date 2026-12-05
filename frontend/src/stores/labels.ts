import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { projectsApi } from '@/api/projects'
import { useTicketsStore } from './tickets'

/**
 * The labels each project's tickets use: what the label pickers suggest and the Tickets page filters by.
 * Reloaded quietly after any ticket change, so a label typed for the first time is offered next time.
 */
export const useLabelsStore = defineStore('labels', () => {
  const byProject = ref<Record<string, string[]>>({})
  const loading = new Map<string, Promise<void>>()

  function fetch(projectKey: string): Promise<void> {
    const request = projectsApi
      .labels(projectKey)
      .then((labels) => {
        byProject.value[projectKey] = labels
      })
      .catch(() => {}) // suggestions are a convenience; typing a label still works without them
      .finally(() => loading.delete(projectKey))
    loading.set(projectKey, request)
    return request
  }

  /** Loads a project's labels once; later calls reuse what is there. */
  function load(projectKey: string): Promise<void> {
    if (byProject.value[projectKey]) return Promise.resolve()
    return loading.get(projectKey) ?? fetch(projectKey)
  }

  function forProject(projectKey: string): readonly string[] {
    return byProject.value[projectKey] ?? []
  }

  const tickets = useTicketsStore()
  let timer: ReturnType<typeof setTimeout> | undefined
  watch(
    () => tickets.revision,
    () => {
      clearTimeout(timer)
      timer = setTimeout(() => Object.keys(byProject.value).forEach((key) => void fetch(key)), 500)
    },
  )

  return { load, forProject }
})
