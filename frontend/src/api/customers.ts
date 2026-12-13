import { http, type RequestOptions } from './client'
import type { CustomerOverview, CustomerTimelineItem } from '@/types/customer'

export const customersApi = {
  list: (options?: RequestOptions) => http.get<CustomerOverview[]>('/customers', options),
  timeline: (email: string, options?: RequestOptions) =>
    http.get<CustomerTimelineItem[]>(`/customers/timeline?email=${encodeURIComponent(email)}`, options),
}
