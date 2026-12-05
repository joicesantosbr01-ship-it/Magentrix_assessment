import { http, type RequestOptions } from './client'
import type { DashboardSummary } from '@/types/ticket'

export const dashboardApi = {
  summary: (projectKey: string, options?: RequestOptions) =>
    http.get<DashboardSummary>(`/dashboard/summary?project=${encodeURIComponent(projectKey)}`, options),
  team: () => http.get<string[]>('/team'),
}
