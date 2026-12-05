import type { Sprint } from '@/types/project'

const DAY_MS = 86_400_000
const dayFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

/** Sprint dates are calendar days (2026-12-05) with no time, so they are handled in UTC to avoid shifting a day. */
function parseDay(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number)
  return Date.UTC(year!, month! - 1, day!)
}

function today(now: Date): number {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
}

/** "2026-12-05" for the manager's local date, the format date inputs and the API use. */
export function toIsoDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function addDays(isoDay: string, days: number): string {
  return new Date(parseDay(isoDay) + days * DAY_MS).toISOString().slice(0, 10)
}

/** "Nov 26 – Dec 10", or what is known when a date is missing. */
export function formatSprintDates(sprint: Pick<Sprint, 'startDate' | 'endDate'>): string {
  const start = sprint.startDate ? dayFormat.format(parseDay(sprint.startDate)) : null
  const end = sprint.endDate ? dayFormat.format(parseDay(sprint.endDate)) : null
  if (start && end) return `${start} – ${end}`
  if (start) return `Starts ${start}`
  if (end) return `Ends ${end}`
  return 'No dates yet'
}

export interface SprintTiming {
  label: string
  /** Past its end date and still running. */
  overdue: boolean
}

/** "5 days left", "Ends today" or "2 days over" for a running sprint. */
export function sprintTiming(sprint: Pick<Sprint, 'endDate'>, now = new Date()): SprintTiming | null {
  if (!sprint.endDate) return null
  const days = Math.round((parseDay(sprint.endDate) - today(now)) / DAY_MS)
  if (days > 0) return { label: `${days} ${days === 1 ? 'day' : 'days'} left`, overdue: false }
  if (days === 0) return { label: 'Ends today', overdue: false }
  return { label: `${-days} ${days === -1 ? 'day' : 'days'} over`, overdue: true }
}
