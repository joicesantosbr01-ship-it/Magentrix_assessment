/** Types mirroring the API contracts in backend/Contracts. Enum values match the JSON the API sends. */

export type TicketStatus = 'Open' | 'InProgress' | 'Resolved' | 'Closed'
export type TicketPriority = 'Low' | 'Medium' | 'High'
export type TicketType = 'Question' | 'Bug' | 'Request' | 'Incident'
export type ResponseState = 'OnTrack' | 'DueSoon' | 'Overdue' | 'Met' | 'Missed'
export type TicketView = 'Unreviewed' | 'Overdue' | 'High' | 'Unassigned'
export type TicketSort = 'Urgency' | 'Created' | 'Updated' | 'Priority' | 'Status'
export type SortDirection = 'Asc' | 'Desc'

export const TICKET_STATUSES: readonly TicketStatus[] = ['Open', 'InProgress', 'Resolved', 'Closed']
export const TICKET_PRIORITIES: readonly TicketPriority[] = ['High', 'Medium', 'Low']
export const TICKET_TYPES: readonly TicketType[] = ['Question', 'Bug', 'Request', 'Incident']
export const TICKET_VIEWS: readonly TicketView[] = ['Unreviewed', 'Overdue', 'High', 'Unassigned']
export const TICKET_SORTS: readonly TicketSort[] = ['Urgency', 'Created', 'Updated', 'Priority', 'Status']

export interface Ticket {
  id: number
  title: string
  description: string
  status: TicketStatus
  priority: TicketPriority
  customerName: string
  customerEmail: string
  assignee: string | null
  /** ISO 8601 UTC. */
  createdAt: string
  updatedAt: string
  responseDueAt: string
  firstResponseAt: string | null
  responseState: ResponseState
  responseLabel: string
  isUnreviewed: boolean
  version: number
  projectKey: string
  /** Project key + id, e.g. BILL-12. For display; `id` is what routes and the API use. */
  key: string
  /** null = in the project's backlog. */
  sprintId: number | null
  sprintName: string | null
  /** The estimate, 1 to 100; null = not estimated. */
  storyPoints: number | null
  type: TicketType
  /** Lower case, sorted. */
  labels: readonly string[]
  attachmentCount: number
}

export interface PagedResult<T> {
  items: T[]
  totalCount: number
  page: number
  pageSize: number
}

export interface CreateTicketInput {
  title: string
  description: string
  customerName: string
  customerEmail: string
  priority: TicketPriority
  assignee: string | null
  projectKey: string
  /** A planned or active sprint of the project; left out = backlog. */
  sprintId?: number | null
  storyPoints?: number | null
  type?: TicketType
  labels?: readonly string[]
}

/**
 * Partial update: omitted fields stay unchanged. `assignee: ''` unassigns; `sprintId: 0` moves to the backlog;
 * `storyPoints: 0` removes the estimate; `labels` is the complete new set (`[]` removes them all).
 */
export interface UpdateTicketInput {
  title?: string
  description?: string
  status?: TicketStatus
  priority?: TicketPriority
  assignee?: string
  customerName?: string
  customerEmail?: string
  sprintId?: number
  storyPoints?: number
  type?: TicketType
  labels?: readonly string[]
}

export interface Attachment {
  id: number
  ticketId: number
  fileName: string
  contentType: string
  /** Bytes. */
  size: number
  isImage: boolean
  uploadedBy: string
  createdAt: string
}

export interface TicketComment {
  id: number
  ticketId: number
  author: string
  text: string
  createdAt: string
}

export type ActivityItem =
  | { kind: 'comment'; id: number; author: string; createdAt: string; text: string }
  | {
      kind: 'change'
      id: number
      author: string
      createdAt: string
      field: string
      from: string | null
      to: string | null
    }

export interface TicketListQuery {
  /** Project key. Comes from the route, never from the query string. */
  project: string | null
  /** A sprint id, 'active' for the running sprint or 'none' for the backlog. */
  sprint: string | null
  status: readonly TicketStatus[]
  priority: readonly TicketPriority[]
  type: readonly TicketType[]
  /** Only tickets that carry this label. */
  label: string | null
  /** A customer's email; matched exactly, ignoring case. */
  customer: string | null
  /** A team member's name, or 'none' for unassigned. */
  assignee: string | null
  view: TicketView | null
  search: string
  sortBy: TicketSort
  sortDir: SortDirection | null
  page: number
  pageSize: number
}

export interface WorkloadEntry {
  assignee: string | null
  active: number
  high: number
}

export interface DashboardSummary {
  byStatus: { open: number; inProgress: number; resolved: number; closed: number }
  total: number
  unreviewed: number
  overdue: number
  highOpen: number
  unassignedOpen: number
  workload: readonly WorkloadEntry[]
}
