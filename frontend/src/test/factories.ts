import type { Ticket } from '@/types/ticket'

/** A valid ticket for tests; override only what the test cares about. */
export function makeTicket(overrides: Partial<Ticket> = {}): Ticket {
  return {
    id: 1,
    title: 'Cannot log in after password reset',
    description: 'The reset link works but the new password is rejected.',
    status: 'Open',
    priority: 'Medium',
    customerName: 'Maria Garcia',
    customerEmail: 'maria@northwind.example',
    assignee: null,
    createdAt: '2026-12-05T08:00:00Z',
    updatedAt: '2026-12-05T08:00:00Z',
    responseDueAt: '2026-12-06T08:00:00Z',
    firstResponseAt: null,
    responseState: 'OnTrack',
    responseLabel: 'Due in 23h',
    isUnreviewed: true,
    version: 1,
    projectKey: 'SUP',
    key: `SUP-${overrides.id ?? 1}`,
    sprintId: null,
    sprintName: null,
    storyPoints: null,
    type: 'Question',
    labels: [],
    attachmentCount: 0,
    ...overrides,
  }
}
