import type { SprintBurndown } from '@/types/project'

export type BurndownMode = 'points' | 'tickets'

export interface BurndownPoint {
  day: number
  date: string
  /** null for days that have not begun. */
  remaining: number | null
  /** Where the sprint would be if the work burned down evenly from the first day to the last. */
  ideal: number
}

export interface BurndownSeries {
  total: number
  points: BurndownPoint[]
  /** The latest day with a value: where the sprint stands now. */
  current: BurndownPoint | null
}

/** The chart's two lines for one measure: what is left each day, and the even pace to zero. */
export function burndownSeries(data: SprintBurndown, mode: BurndownMode): BurndownSeries {
  const total = mode === 'points' ? data.totalPoints : data.totalTickets
  const lastDay = Math.max(1, data.days.length - 1)
  const points = data.days.map((d) => ({
    day: d.day,
    date: d.date,
    remaining: mode === 'points' ? d.remainingPoints : d.remainingTickets,
    ideal: total * (1 - d.day / lastDay),
  }))
  const current = [...points].reverse().find((p) => p.remaining !== null) ?? null
  return { total, points, current }
}

/** A round top for the y axis and a few evenly spaced gridlines below it. */
export function axisTicks(max: number, target = 4): number[] {
  if (max <= 0) return [0, 1]
  const rough = max / target
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? 10 * magnitude)
  const ticks: number[] = []
  for (let value = 0; value < max + step; value += step) ticks.push(value)
  return ticks
}

/** One sentence on how the sprint is doing against the even pace. */
export function paceSummary(series: BurndownSeries, mode: BurndownMode): string {
  const { current, total } = series
  if (!current || current.remaining === null) return 'The sprint has not started yet'
  if (total === 0) return mode === 'points' ? 'No tickets are estimated yet' : 'No tickets in this sprint'
  if (current.remaining === 0) return 'Everything is done'

  const gap = Math.round(current.remaining - current.ideal)
  const unit = (n: number) => (mode === 'points' ? (n === 1 ? 'point' : 'points') : n === 1 ? 'ticket' : 'tickets')
  if (gap === 0) return 'On pace'
  return gap > 0 ? `${gap} ${unit(gap)} behind the even pace` : `${-gap} ${unit(-gap)} ahead of the even pace`
}
