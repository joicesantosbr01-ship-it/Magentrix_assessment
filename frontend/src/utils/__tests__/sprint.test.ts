import { describe, expect, it } from 'vitest'
import { addDays, formatSprintDates, sprintTiming, toIsoDay } from '@/utils/sprint'
import { sprintDateBounds, suggestProjectKey, validateProjectKey, validateProjectName, validateSprintDates, validateSprintName } from '@/utils/validation'

describe('sprint dates', () => {
  const today = new Date(2026, 11, 5, 15, 30) // 5 Dec 2026, local time

  it('formats the local day for date inputs and adds days across a month end', () => {
    expect(toIsoDay(today)).toBe('2026-12-05')
    expect(addDays('2026-12-05', 14)).toBe('2026-12-19')
    expect(addDays('2026-12-25', 14)).toBe('2027-01-08')
  })

  it.each([
    [{ startDate: '2026-11-26', endDate: '2026-12-10' }, 'Nov 26 – Dec 10'],
    [{ startDate: '2026-11-26', endDate: null }, 'Starts Nov 26'],
    [{ startDate: null, endDate: '2026-12-10' }, 'Ends Dec 10'],
    [{ startDate: null, endDate: null }, 'No dates yet'],
  ])('describes %j as %s', (sprint, text) => {
    expect(formatSprintDates(sprint)).toBe(text)
  })

  it.each([
    ['2026-12-10', '5 days left', false],
    ['2026-12-06', '1 day left', false],
    ['2026-12-05', 'Ends today', false],
    ['2026-12-04', '1 day over', true],
    ['2026-12-03', '2 days over', true],
  ])('a sprint ending %s reads "%s"', (endDate, label, overdue) => {
    expect(sprintTiming({ endDate }, today)).toEqual({ label, overdue })
  })

  it('has no timing without an end date', () => {
    expect(sprintTiming({ endDate: null }, today)).toBeNull()
  })
})

describe('project and sprint validation (mirrors the API rules)', () => {
  it.each([
    ['Billing', 'BILL'],
    ['Customer Onboarding', 'CO'],
    ['  accounts & access ', 'AA'],
    ['QA', 'QA'],
    ['A very long project name with many words', 'AVLPNW'],
    ['123', ''],
  ])('suggests a key for %j: %j', (name, key) => {
    expect(suggestProjectKey(name)).toBe(key)
  })

  it('checks project names and keys', () => {
    expect(validateProjectName('Bi')).toBeDefined()
    expect(validateProjectName('Billing')).toBeUndefined()
    expect(validateProjectName('x'.repeat(61))).toBeDefined()
    expect(validateProjectKey('B')).toBeDefined()
    expect(validateProjectKey('b1')).toBeDefined()
    expect(validateProjectKey('TOOLONG')).toBeDefined()
    expect(validateProjectKey('bill')).toBeUndefined()
  })

  it('checks sprint names and date order', () => {
    expect(validateSprintName('  ')).toBeDefined()
    expect(validateSprintName('Sprint 3')).toBeUndefined()
    expect(validateSprintDates('2026-12-10', '2026-12-01')).toEqual({ endDate: 'End date must be after the start date.' })
    expect(validateSprintDates('2026-12-01', '2026-12-01')).toHaveProperty('endDate')
    expect(validateSprintDates('2026-12-01', '2026-12-10')).toEqual({})
    expect(validateSprintDates('', '')).toEqual({})
    expect(validateSprintDates('', '2026-12-10', true)).toHaveProperty('startDate')
  })

  it('applies the API rules for range and length (SprintRules)', () => {
    const today = '2026-12-06'
    expect(sprintDateBounds(today)).toEqual({ min: '2021-12-06', max: '2031-12-06' })
    expect(sprintDateBounds('2028-02-29')).toEqual({ min: '2023-02-28', max: '2033-02-28' })
    expect(validateSprintDates('2021-12-05', '2021-12-20', false, today)).toEqual({ startDate: 'Dates must be within 5 years of today.' })
    expect(validateSprintDates('2031-12-01', '2031-12-07', false, today)).toEqual({ endDate: 'Dates must be within 5 years of today.' })
    expect(validateSprintDates('2026-12-01', '2027-03-01', false, today)).toEqual({}) // exactly 90 days
    expect(validateSprintDates('2026-12-01', '2027-03-02', false, today)).toEqual({ endDate: 'A sprint can be at most 90 days long.' })
  })
})
