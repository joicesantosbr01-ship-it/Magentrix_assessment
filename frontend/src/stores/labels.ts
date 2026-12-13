import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { labelsApi } from '@/api/labels'
import { projectsApi } from '@/api/projects'
import { isAllProjects } from '@/types/project'
import { useProjectsStore } from './projects'
import { useTicketsStore } from './tickets'

/**
 * The labels each project's tickets use: what the label pickers suggest and the Tickets page filters by.
 * Reloaded quietly after any ticket change, so a label typed for the first time is offered next time.
 */
export const useLabelsStore = defineStore('labels', () => {
  const byProject = ref<Record<string, string[]>>({})
  const loading = new Map<string, Promise<void>>()
  /** The newest request per project. Reloads can overlap; only the newest one ends the loading. */
  const latest = new Map<string, number>()
  /** The newest answer shown per project. An older answer that comes later must not win, but one that came
   * stays when a newer reload fails: nothing would ask again until the next ticket change. */
  const applied = new Map<string, number>()
  let requests = 0
  /** Lists that changed while off screen: asked for again only when next shown. */
  const stale = new Set<string>()
  let lastLoaded = ''

  function fetch(projectKey: string): Promise<void> {
    stale.delete(projectKey)
    const id = ++requests
    latest.set(projectKey, id)
    const request = (isAllProjects(projectKey) ? labelsApi.list() : projectsApi.labels(projectKey))
      .then((labels) => {
        if (id < (applied.get(projectKey) ?? 0)) return
        applied.set(projectKey, id)
        byProject.value[projectKey] = labels
      })
      .catch(() => {}) // suggestions are a convenience; typing a label still works without them
      .finally(() => {
        if (latest.get(projectKey) === id) loading.delete(projectKey)
      })
    loading.set(projectKey, request)
    return request
  }

  /** Loads a project's labels once; later calls reuse what is there. */
  function load(projectKey: string): Promise<void> {
    lastLoaded = projectKey
    if (byProject.value[projectKey] && !stale.has(projectKey)) return Promise.resolve()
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
      // A first load still in flight may have been read before the change, so it is asked again too.
      const reload = () => {
        const shown = new Set([lastLoaded, useProjectsStore().currentKey])
        new Set([...Object.keys(byProject.value), ...loading.keys()]).forEach((key) => (shown.has(key) ? void fetch(key) : stale.add(key)))
      }
      timer = setTimeout(reload, 500)
    },
  )

  return { load, forProject }
})
