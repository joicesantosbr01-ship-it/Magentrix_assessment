import { describe, expect, it } from 'vitest'
import { highlightSummary, isHighlighted } from '@/utils/highlight'

describe('isHighlighted', () => {
  it.each([
    ['priya@northwind.io', 'priya@northwind.io', true],
    ['Priya@Northwind.io', 'priya@northwind.io', true],
    ['priya@northwind.io', 'PRIYA@NORTHWIND.IO', true],
    ['priya@northwind.io', 'priya@northwind.com', false],
    ['anabel@example.com', 'ana@example.com', false],
    ['ana@example.com', 'anabel@example.com', false],
    ['priya@northwind.io', '', false],
    ['priya@northwind.io', null, false],
    ['priya@northwind.io', undefined, false],
  ])('ticket of %s with %j picked out: %s', (ticketEmail, highlight, expected) => {
    expect(isHighlighted(ticketEmail, highlight)).toBe(expected)
  })

  it('does not treat a letter that folds differently in .NET as the same customer', () => {
    // The API folds case with ToLowerInvariant; only plain ASCII is folded here, so a doubtful pair is not claimed.
    expect(isHighlighted('İsmail@example.com', 'ismail@example.com')).toBe(false)
  })
})

describe('highlightSummary', () => {
  it.each([
    [0, false, 'None of their tickets match the filters.'],
    [0, true, 'None yet in the tickets loaded.'],
    [1, false, '1 ticket highlighted on the board.'],
    [2, false, '2 tickets highlighted on the board.'],
    [1, true, 'At least 1 ticket highlighted on the board.'],
    [12, true, 'At least 12 tickets highlighted on the board.'],
  ])('%i tickets, more to load %s', (count, more, expected) => {
    expect(highlightSummary(count, more)).toBe(expected)
  })
})
