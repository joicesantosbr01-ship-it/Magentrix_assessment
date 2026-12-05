import type { ResponseState, TicketPriority, TicketStatus, TicketType, TicketView } from '@/types/ticket'

export const STATUS_LABELS: Record<TicketStatus, string> = {
  Open: 'Open',
  InProgress: 'In progress',
  Resolved: 'Resolved',
  Closed: 'Closed',
}

export const PRIORITY_LABELS: Record<TicketPriority, string> = { High: 'High', Medium: 'Medium', Low: 'Low' }

export const TYPE_LABELS: Record<TicketType, string> = { Question: 'Question', Bug: 'Bug', Request: 'Request', Incident: 'Incident' }

export const VIEW_LABELS: Record<TicketView, string> = {
  Unreviewed: 'Unreviewed',
  Overdue: 'Past response target',
  High: 'High priority open',
  Unassigned: 'Unassigned open',
}

export const RESPONSE_STATE_LABELS: Record<ResponseState, string> = {
  OnTrack: 'On track',
  DueSoon: 'Due soon',
  Overdue: 'Overdue',
  Met: 'Met',
  Missed: 'Missed',
}

/** Field names used in activity entries ("status", "customerEmail") as readers say them. */
export const FIELD_LABELS: Record<string, string> = {
  title: 'title',
  description: 'description',
  status: 'status',
  priority: 'priority',
  assignee: 'assignee',
  customerName: 'customer name',
  customerEmail: 'customer email',
  sprint: 'sprint',
  storyPoints: 'estimate',
  type: 'type',
  labels: 'labels',
  attachment: 'file',
}
