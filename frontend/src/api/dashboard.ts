import { http, type RequestOptions } from './client'
import type { DashboardSummary } from '@/types/ticket'

export const dashboardApi = {
  /** `null` counts the tickets of every project. */
  summary: (projectKey: string | null, options?: RequestOptions) =>
    http.get<DashboardSummary>(`/dashboard/summary${projectKey ? `?project=${encodeURIComponent(projectKey)}` : ''}`, options),
  team: () => http.get<string[]>('/team'),
}
