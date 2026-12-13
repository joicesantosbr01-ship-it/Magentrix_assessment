import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { toRouteQuery } from '@/composables/useListQuery'
import { useProjectsStore } from '@/stores/projects'
import { useTicketsStore } from '@/stores/tickets'
import { apiProjectKey, isAllProjects, type ProjectPage } from '@/types/project'

const PAGE_LABELS: Record<ProjectPage, string> = { board: 'Board', tickets: 'Tickets' }

/**
 * Where "back" from a ticket goes: the project page the manager was on, and for the Tickets page the
 * filters they last used rather than a reset list.
 */
export function useProjectLink(projectKey: () => string | null | undefined) {
  const projects = useProjectsStore()
  const tickets = useTicketsStore()

  const to = computed<RouteLocationRaw>(() => {
    // Coming from the all-projects view, back returns there, not to the ticket's own project.
    const key = isAllProjects(projects.currentKey) ? projects.currentKey : (projectKey() ?? projects.currentKey)
    if (!key) return { name: 'projects' }
    const page = projects.lastPage
    const query = page === 'tickets' && tickets.lastQuery && tickets.lastQuery.project === apiProjectKey(key) ? toRouteQuery(tickets.lastQuery) : {}
    return { name: page, params: { key }, query }
  })
  const label = computed(() => PAGE_LABELS[projects.lastPage])

  return { to, label }
}
