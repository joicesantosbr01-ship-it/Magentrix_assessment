import { describe, expect, it } from 'vitest'
import type { SprintBurndown } from '@/types/project'
import { axisTicks, burndownSeries, paceSummary } from '@/utils/burndown'

function burndown(points: (number | null)[], tickets: (number | null)[], overrides: Partial<SprintBurndown> = {}): SprintBurndown {
  return {
    sprintId: 1,
    name: 'Sprint 1',
    startDate: '2026-12-01',
    endDate: '2026-12-04',
    totalTickets: tickets[0] ?? 0,
    totalPoints: points[0] ?? 0,
    unestimatedTickets: 0,
    days: points.map((remainingPoints, day) => ({ day, date: `2026-12-0${Math.max(1, day)}`, remainingPoints, remainingTickets: tickets[day] ?? null })),
    ...overrides,
  }
}

describe('burndownSeries', () => {
  it('draws the even pace from the total down to zero on the last day', () => {
    const series = burndownSeries(burndown([20, 15, 15, null, null], [4, 3, 3, null, null]), 'points')

    expect(series.total).toBe(20)
    expect(series.points.map((p) => p.ideal)).toEqual([20, 15, 10, 5, 0])
    expect(series.points.map((p) => p.remaining)).toEqual([20, 15, 15, null, null])
    expect(series.current?.day).toBe(2)
  })

  it('counts tickets when asked to', () => {
    const series = burndownSeries(burndown([20, 15, null], [4, 3, null]), 'tickets')

    expect(series.total).toBe(4)
    expect(series.current?.remaining).toBe(3)
  })
})

describe('paceSummary', () => {
  it('says how far behind or ahead the sprint is', () => {
    expect(paceSummary(burndownSeries(burndown([20, 15, 15, null, null], []), 'points'), 'points')).toBe('5 points behind the even pace')
    expect(paceSummary(burndownSeries(burndown([20, 15, 9, null, null], []), 'points'), 'points')).toBe('1 point ahead of the even pace')
    expect(paceSummary(burndownSeries(burndown([20, 15, 10, null, null], []), 'points'), 'points')).toBe('On pace')
  })

  it('handles a finished sprint and one with nothing to count', () => {
    expect(paceSummary(burndownSeries(burndown([20, 0, null], []), 'points'), 'points')).toBe('Everything is done')
    expect(paceSummary(burndownSeries(burndown([0, 0, null], [3, 2, null]), 'points'), 'points')).toBe('No tickets are estimated yet')
    expect(paceSummary(burndownSeries(burndown([0, 0, null], [3, 2, null]), 'tickets'), 'tickets')).toBe('1 ticket behind the even pace')
  })
})

describe('axisTicks', () => {
  it('gives round steps that reach the highest value', () => {
    expect(axisTicks(37)).toEqual([0, 10, 20, 30, 40])
    expect(axisTicks(8)).toEqual([0, 2, 4, 6, 8])
    expect(axisTicks(3)).toEqual([0, 1, 2, 3])
    expect(axisTicks(0)).toEqual([0, 1])
  })
})
