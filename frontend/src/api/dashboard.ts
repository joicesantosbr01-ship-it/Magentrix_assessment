import { http, type RequestOptions } from './client'
import type { DashboardSummary } from '@/types/ticket'

export const dashboardApi = {
  summary: (options?: RequestOptions) => http.get<DashboardSummary>('/dashboard/summary', options),
  team: () => http.get<string[]>('/team'),
}
