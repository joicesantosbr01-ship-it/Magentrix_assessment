import { http, type RequestOptions } from './client'
import type { CreateProjectInput, CustomerSummary, Project } from '@/types/project'

export const projectsApi = {
  list: (options?: RequestOptions) => http.get<Project[]>('/projects', options),
  create: (input: CreateProjectInput) => http.post<Project>('/projects', input),
  labels: (projectKey: string, options?: RequestOptions) => http.get<string[]>(`/projects/${projectKey}/labels`, options),
  customers: (projectKey: string, options?: RequestOptions) => http.get<CustomerSummary[]>(`/projects/${projectKey}/customers`, options),
}
