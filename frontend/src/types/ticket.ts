/** Types mirroring the API contracts in backend/Contracts. Enum values match the JSON the API sends. */

export type TicketStatus = 'Open' | 'InProgress' | 'Resolved' | 'Closed'
export type TicketPriority = 'Low' | 'Medium' | 'High'
export type ResponseState = 'OnTrack' | 'DueSoon' | 'Overdue' | 'Met' | 'Missed'
export type TicketView = 'Unreviewed' | 'Overdue' | 'High' | 'Unassigned'
export type TicketSort = 'Urgency' | 'Created' | 'Updated' | 'Priority' | 'Status'
export type SortDirection = 'Asc' | 'Desc'

export const TICKET_STATUSES: readonly TicketStatus[] = ['Open', 'InProgress', 'Resolved', 'Closed']
export const TICKET_PRIORITIES: readonly TicketPriority[] = ['High', 'Medium', 'Low']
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
}

/** Partial update: omitted fields stay unchanged. `assignee: ''` unassigns. */
export interface UpdateTicketInput {
  title?: string
  description?: string
  status?: TicketStatus
  priority?: TicketPriority
  assignee?: string
  customerName?: string
  customerEmail?: string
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
  status: readonly TicketStatus[]
  priority: readonly TicketPriority[]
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
