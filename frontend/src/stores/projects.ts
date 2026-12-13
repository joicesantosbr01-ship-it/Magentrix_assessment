import { defineStore } from 'pinia'
import { computed, readonly, ref, shallowRef, watch } from 'vue'
import { useTicketsStore } from './tickets'
import type { ApiError } from '@/api/client'
import { projectsApi } from '@/api/projects'
import { toApiError } from '@/stores/tickets'
import { ALL_PROJECTS_KEY, isAllProjects, type CreateProjectInput, type Project, type ProjectPage } from '@/types/project'

const LAST_PROJECT_KEY = 'supportdesk.project'

function remembered(): string | null {
  try {
    return localStorage.getItem(LAST_PROJECT_KEY)
  } catch {
    return null // storage can be blocked; the app then starts on the first project
  }
}

export type CreateProjectResult = { ok: true; project: Project } | { ok: false; error: ApiError }

/**
 * The list of projects and which one the manager is working in. The current project comes from the
 * URL (/projects/BILL/…) and is remembered, so opening "/" returns to it.
 */
export const useProjectsStore = defineStore('projects', () => {
  const list = ref<Project[]>([])
  const status = shallowRef<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const error = shallowRef<ApiError | null>(null)
  const currentKey = shallowRef<string | null>(null)
  /** The project page last opened, so "back" from a ticket returns to it. */
  const lastPage = shallowRef<ProjectPage>('board')

  let pending: Promise<void> | undefined

  /** The all-projects view as if it were a project, so pages and the switcher treat it like one. */
  const everything = computed<Project>(() => ({
    id: 0,
    key: ALL_PROJECTS_KEY,
    name: 'All projects',
    activeTickets: list.value.reduce((sum, p) => sum + p.activeTickets, 0),
    createdAt: '',
  }))

  function find(key: string | null | undefined): Project | null {
    if (isAllProjects(key)) return everything.value
    const wanted = key?.toUpperCase()
    return list.value.find((p) => p.key === wanted) ?? null
  }

  const current = computed(() => find(currentKey.value))

  async function fetchList() {
    status.value = list.value.length ? status.value : 'loading'
    error.value = null
    try {
      list.value = await projectsApi.list()
      status.value = 'ready'
    } catch (e) {
      error.value = toApiError(e)
      if (list.value.length === 0) status.value = 'error'
    }
  }

  /** Loads the projects once; every later caller waits on the same request. */
  function load(): Promise<void> {
    pending ??= fetchList().finally(() => {
      if (status.value === 'error') pending = undefined // let Try again and the next page retry
    })
    return pending
  }

  /** Reloads quietly, so counts are current and projects added by others show. */
  function refresh(): Promise<void> {
    pending = fetchList()
    return pending
  }

  function setCurrent(key: string | null) {
    currentKey.value = key ? key.toUpperCase() : null
    if (!currentKey.value) return
    try {
      localStorage.setItem(LAST_PROJECT_KEY, currentKey.value)
    } catch {
      // not remembered; nothing else depends on it
    }
  }

  /** Where "/" should go: the project used last, else the first by name. */
  function preferredKey(): string | null {
    return find(remembered())?.key ?? list.value[0]?.key ?? null
  }

  async function create(input: CreateProjectInput): Promise<CreateProjectResult> {
    try {
      const project = await projectsApi.create(input)
      list.value = [...list.value, project].sort((a, b) => a.name.localeCompare(b.name))
      status.value = 'ready'
      return { ok: true, project }
    } catch (e) {
      return { ok: false, error: toApiError(e) }
    }
  }

  // "N open or in progress" in the switcher follows the changes made here.
  const tickets = useTicketsStore()
  let recount: ReturnType<typeof setTimeout> | undefined
  watch(
    () => tickets.revision,
    () => {
      clearTimeout(recount)
      recount = setTimeout(() => {
        if (status.value === 'ready') void refresh()
      }, 500)
    },
  )

  return {
    list: readonly(list),
    status: readonly(status),
    error: readonly(error),
    currentKey: readonly(currentKey),
    current,
    everything,
    lastPage,
    find,
    load,
    refresh,
    setCurrent,
    preferredKey,
    create,
  }
})
