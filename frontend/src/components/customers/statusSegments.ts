import type { CustomerOverview } from '@/types/customer'
import { TICKET_STATUSES, type TicketStatus } from '@/types/ticket'
import { STATUS_LABELS } from '@/utils/labels'

/** One status of a customer's tickets, as the bar, the donut and the keys draw it. */
export interface StatusSegment {
  status: TicketStatus
  label: string
  count: number
  /** Background class for a bar or key square, and the matching colour for an SVG stroke. */
  background: string
  colour: string
}

const KEYS: Record<TicketStatus, keyof CustomerOverview['statuses']> = {
  Open: 'open',
  InProgress: 'inProgress',
  Resolved: 'resolved',
  Closed: 'closed',
}
const PAINT: Record<TicketStatus, { background: string; colour: string }> = {
  Open: { background: 'bg-open-bar', colour: 'var(--color-open-bar)' },
  InProgress: { background: 'bg-progress-bar', colour: 'var(--color-progress-bar)' },
  Resolved: { background: 'bg-resolved-bar', colour: 'var(--color-resolved-bar)' },
  Closed: { background: 'bg-closed-bar', colour: 'var(--color-closed-bar)' },
}

export function statusSegments(statuses: CustomerOverview['statuses']): StatusSegment[] {
  return TICKET_STATUSES.map((status) => ({ status, label: STATUS_LABELS[status], count: statuses[KEYS[status]], ...PAINT[status] }))
}

/** "Open 1, In progress 2, …": the text alternative of a chart of these. */
export function describeStatuses(segments: readonly StatusSegment[]): string {
  return segments.map((s) => `${s.label} ${s.count}`).join(', ')
}
