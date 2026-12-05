import type { ActivityItem, TicketPriority, TicketStatus } from '@/types/ticket'
import { FIELD_LABELS, PRIORITY_LABELS, STATUS_LABELS } from '@/utils/labels'

export type ChangeItem = Extract<ActivityItem, { kind: 'change' }>

/** A sentence in parts, so values can be emphasised without building HTML. */
export interface Part {
  text: string
  strong?: boolean
}

function displayValue(field: string, value: string | null): string {
  if (value === null || value === '') return field === 'assignee' ? 'Unassigned' : '(empty)'
  if (field === 'status') return STATUS_LABELS[value as TicketStatus] ?? value
  if (field === 'priority') return PRIORITY_LABELS[value as TicketPriority] ?? value
  return value
}

function points(value: string | null): string {
  return value === '1' ? '1 point' : `${value} points`
}

/** "changed priority from Medium to High", "assigned the ticket to Dana Lee", … (the author is shown separately). */
export function describeChange(item: ChangeItem): Part[] {
  const from = displayValue(item.field, item.from)
  const to = displayValue(item.field, item.to)
  switch (item.field) {
    case 'created':
      return [{ text: 'created the ticket' }]
    case 'description':
      return [{ text: 'edited the description' }]
    case 'assignee':
      if (item.from === null) return [{ text: 'assigned the ticket to ' }, { text: to, strong: true }]
      if (item.to === null) return [{ text: 'unassigned ' }, { text: from, strong: true }]
      return [{ text: 'reassigned the ticket from ' }, { text: from, strong: true }, { text: ' to ' }, { text: to, strong: true }]
    case 'sprint':
      return [{ text: 'moved this from ' }, { text: from, strong: true }, { text: ' to ' }, { text: to, strong: true }]
    case 'storyPoints':
      if (item.from === null) return [{ text: 'estimated this at ' }, { text: points(item.to), strong: true }]
      if (item.to === null) return [{ text: 'removed the estimate of ' }, { text: points(item.from), strong: true }]
      return [{ text: 'changed the estimate from ' }, { text: points(item.from), strong: true }, { text: ' to ' }, { text: points(item.to), strong: true }]
    case 'attachment':
      return item.to === null
        ? [{ text: 'removed the file ' }, { text: from, strong: true }]
        : [{ text: 'attached ' }, { text: to, strong: true }]
    case 'labels':
      if (item.from === null) return [{ text: 'added the labels ' }, { text: to, strong: true }]
      if (item.to === null) return [{ text: 'removed the labels ' }, { text: from, strong: true }]
      return [{ text: 'changed the labels from ' }, { text: from, strong: true }, { text: ' to ' }, { text: to, strong: true }]
    case 'title':
      return [{ text: 'renamed the ticket from ' }, { text: `“${from}”`, strong: true }, { text: ' to ' }, { text: `“${to}”`, strong: true }]
    default:
      return [
        { text: `changed ${FIELD_LABELS[item.field] ?? item.field} from ` },
        { text: from, strong: true },
        { text: ' to ' },
        { text: to, strong: true },
      ]
  }
}
