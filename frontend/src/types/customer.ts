/** Types mirroring backend/Contracts/CustomerContracts. */
import type { TicketStatus } from './ticket'

export interface PriorityCount {
  total: number
  /** Open + In progress tickets. */
  active: number
}

export interface CustomerOverview {
  /** As written on the customer's newest ticket. */
  name: string
  email: string
  ticketCount: number
  priorities: { high: PriorityCount; medium: PriorityCount; low: PriorityCount }
  statuses: { open: number; inProgress: number; resolved: number; closed: number }
  projects: readonly { key: string; total: number }[]
  /** First response targets that can be judged; a ticket still within its target is in neither. */
  targetsMet: number
  targetsMissed: number
  /** ISO 8601 UTC. */
  lastActivityAt: string
}

export interface CustomerTimelineItem {
  kind: 'Opened' | 'Status' | 'Comment'
  ticketId: number
  ticketKey: string
  ticketTitle: string
  at: string
  actor: string
  /** The new status, for a status change. */
  status: TicketStatus | null
  /** The words, for a comment. */
  text: string | null
}
