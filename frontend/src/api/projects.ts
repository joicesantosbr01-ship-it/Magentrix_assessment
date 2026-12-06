import { http, type RequestOptions } from './client'
import type { CompleteSprintResult, CreateProjectInput, CustomerSummary, Project, Sprint, SprintBurndown, SprintInput } from '@/types/project'

export const projectsApi = {
  list: (options?: RequestOptions) => http.get<Project[]>('/projects', options),
  create: (input: CreateProjectInput) => http.post<Project>('/projects', input),
  labels: (projectKey: string, options?: RequestOptions) => http.get<string[]>(`/projects/${projectKey}/labels`, options),
  customers: (projectKey: string, options?: RequestOptions) => http.get<CustomerSummary[]>(`/projects/${projectKey}/customers`, options),
}

export const sprintsApi = {
  list: (projectKey: string, options?: RequestOptions) => http.get<Sprint[]>(`/projects/${projectKey}/sprints`, options),
  create: (projectKey: string, input: SprintInput = {}) => http.post<Sprint>(`/projects/${projectKey}/sprints`, input),
  update: (id: number, input: SprintInput) => http.patch<Sprint>(`/sprints/${id}`, input),
  start: (id: number, dates: { startDate: string; endDate: string }) => http.post<Sprint>(`/sprints/${id}/start`, dates),
  /** `moveOpenToSprintId` left out sends unfinished tickets to the backlog. */
  complete: (id: number, moveOpenToSprintId: number | null) =>
    http.post<CompleteSprintResult>(`/sprints/${id}/complete`, moveOpenToSprintId ? { moveOpenToSprintId } : {}),
  delete: (id: number) => http.delete(`/sprints/${id}`),
  /** Days are counted in the browser's time zone, so "today" on the chart is the viewer's today. */
  burndown: (id: number, options?: RequestOptions) =>
    http.get<SprintBurndown>(`/sprints/${id}/burndown?tz=${encodeURIComponent(browserTimeZone())}`, options),
}

function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}
