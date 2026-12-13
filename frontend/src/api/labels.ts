import { http, type RequestOptions } from './client'

export const labelsApi = {
  /** Every label any ticket uses, alphabetically. */
  list: (options?: RequestOptions) => http.get<string[]>('/labels', options),
}
