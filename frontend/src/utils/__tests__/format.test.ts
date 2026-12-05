import { describe, expect, it } from 'vitest'
import { formatDate, formatRelative, initials } from '@/utils/format'

const now = new Date('2026-12-05T12:00:00Z')

describe('format', () => {
  it.each([
    ['2026-12-05T11:59:40Z', 'just now'],
    ['2026-12-05T11:55:00Z', '5m ago'],
    ['2026-12-05T09:00:00Z', '3h ago'],
    ['2026-12-03T12:00:00Z', '2d ago'],
  ])('formatRelative(%s) is %s', (iso, expected) => {
    expect(formatRelative(iso, now)).toBe(expected)
  })

  it('shows the year only for other years', () => {
    expect(formatDate('2026-11-20T12:00:00Z', now)).toBe('Nov 20')
    expect(formatDate('2025-11-20T12:00:00Z', now)).toBe('Nov 20, 2025')
  })

  it('makes initials from up to two names', () => {
    expect(initials('Alex Morgan')).toBe('AM')
    expect(initials('  dana  ')).toBe('D')
    expect(initials('Mary Ann Smith')).toBe('MA')
  })
})
