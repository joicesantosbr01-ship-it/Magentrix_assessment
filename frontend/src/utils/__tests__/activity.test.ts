import { describe, expect, it } from 'vitest'
import { describeChange, type ChangeItem } from '@/utils/activity'

const change = (field: string, from: string | null, to: string | null): ChangeItem => ({
  kind: 'change',
  id: 1,
  author: 'Alex Morgan',
  createdAt: '2026-12-05T09:00:00Z',
  field,
  from,
  to,
})
const sentence = (item: ChangeItem) =>
  describeChange(item)
    .map((p) => p.text)
    .join('')

describe('describeChange', () => {
  it.each([
    [change('created', null, null), 'created the ticket'],
    [change('status', 'Open', 'InProgress'), 'changed status from Open to In progress'],
    [change('priority', 'Medium', 'High'), 'changed priority from Medium to High'],
    [change('assignee', null, 'Dana Lee'), 'assigned the ticket to Dana Lee'],
    [change('assignee', 'Dana Lee', null), 'unassigned Dana Lee'],
    [change('assignee', 'Dana Lee', 'Sam Patel'), 'reassigned the ticket from Dana Lee to Sam Patel'],
    [change('description', null, null), 'edited the description'],
    [change('customerEmail', 'a@b.co', 'c@d.co'), 'changed customer email from a@b.co to c@d.co'],
    [change('title', 'Old', 'New'), 'renamed the ticket from “Old” to “New”'],
  ])('%#: %s', (item, expected) => {
    expect(sentence(item)).toBe(expected)
  })
})
