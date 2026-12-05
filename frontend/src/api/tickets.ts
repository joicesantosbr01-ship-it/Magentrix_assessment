import { http, type RequestOptions } from './client'
import type {
  ActivityItem,
  CreateTicketInput,
  PagedResult,
  Ticket,
  TicketComment,
  TicketListQuery,
  UpdateTicketInput,
} from '@/types/ticket'

/** Builds the API query string; defaults are left out so URLs stay short. */
export function toSearchParams(query: Partial<TicketListQuery>): URLSearchParams {
  const params = new URLSearchParams()
  if (query.project) params.set('project', query.project)
  if (query.sprint) params.set('sprint', query.sprint)
  query.status?.forEach((s) => params.append('status', s))
  query.priority?.forEach((p) => params.append('priority', p))
  if (query.assignee) params.set('assignee', query.assignee)
  if (query.view) params.set('view', query.view)
  if (query.search?.trim()) params.set('search', query.search.trim())
  if (query.sortBy && query.sortBy !== 'Urgency') params.set('sortBy', query.sortBy)
  if (query.sortDir) params.set('sortDir', query.sortDir)
  if (query.page && query.page > 1) params.set('page', String(query.page))
  if (query.pageSize && query.pageSize !== 25) params.set('pageSize', String(query.pageSize))
  return params
}

export const ticketsApi = {
  list(query: Partial<TicketListQuery>, options?: RequestOptions) {
    const qs = toSearchParams(query).toString()
    return http.get<PagedResult<Ticket>>(`/tickets${qs ? `?${qs}` : ''}`, options)
  },
  get: (id: number, options?: RequestOptions) => http.get<Ticket>(`/tickets/${id}`, options),
  create: (input: CreateTicketInput) => http.post<Ticket>('/tickets', input),
  update: (id: number, changes: UpdateTicketInput, version: number) =>
    http.patch<Ticket>(`/tickets/${id}`, { ...changes, version }),
  delete: (id: number, options?: RequestOptions) => http.delete(`/tickets/${id}`, options),
  comments: (id: number, options?: RequestOptions) => http.get<TicketComment[]>(`/tickets/${id}/comments`, options),
  addComment: (id: number, text: string) => http.post<TicketComment>(`/tickets/${id}/comments`, { text }),
  activity: (id: number, options?: RequestOptions) => http.get<ActivityItem[]>(`/tickets/${id}/activity`, options),
}
