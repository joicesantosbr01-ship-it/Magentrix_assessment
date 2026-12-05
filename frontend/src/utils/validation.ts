import { addDays, toIsoDay } from '@/utils/sprint'

/**
 * The same rules and messages as backend/Contracts (TicketRules, AddCommentRequest), for instant
 * feedback. The API stays authoritative: its 400 field errors are shown on the same inputs.
 */
export const LIMITS = {
  titleMin: 3,
  titleMax: 120,
  descriptionMax: 5000,
  customerNameMax: 100,
  emailMax: 254,
  commentMax: 2000,
} as const

export const MESSAGES = {
  title: 'Title is required (3–120 characters).',
  description: 'Description is required (up to 5000 characters).',
  customerName: 'Customer name is required (up to 100 characters).',
  customerEmail: 'Enter a valid email address.',
  comment: "Comment can't be empty (up to 2000 characters).",
} as const

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export interface TicketFields {
  title: string
  description: string
  customerName: string
  customerEmail: string
}

export type FieldErrors<K extends string = string> = Partial<Record<K, string>>

export function validateTitle(value: string): string | undefined {
  const length = value.trim().length
  return length >= LIMITS.titleMin && length <= LIMITS.titleMax ? undefined : MESSAGES.title
}

export function validateDescription(value: string): string | undefined {
  const length = value.trim().length
  return length > 0 && length <= LIMITS.descriptionMax ? undefined : MESSAGES.description
}

export function validateCustomerName(value: string): string | undefined {
  const length = value.trim().length
  return length > 0 && length <= LIMITS.customerNameMax ? undefined : MESSAGES.customerName
}

export function validateEmail(value: string): string | undefined {
  const email = value.trim()
  return email.length <= LIMITS.emailMax && EMAIL_PATTERN.test(email) ? undefined : MESSAGES.customerEmail
}

export function validateComment(value: string): string | undefined {
  const length = value.trim().length
  return length > 0 && length <= LIMITS.commentMax ? undefined : MESSAGES.comment
}

const VALIDATORS: Record<keyof TicketFields, (value: string) => string | undefined> = {
  title: validateTitle,
  description: validateDescription,
  customerName: validateCustomerName,
  customerEmail: validateEmail,
}

/** Checks the given fields only (an edit form may hold just title and description). */
export function validateTicket<K extends keyof TicketFields>(fields: Pick<TicketFields, K>): FieldErrors<K> {
  const errors: FieldErrors<K> = {}
  for (const key of Object.keys(fields) as K[]) {
    const error = VALIDATORS[key](fields[key])
    if (error) errors[key] = error
  }
  return errors
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.values(errors).some(Boolean)
}

// ---------------------------------------------------------------- projects and sprints (backend/Contracts)

export const PROJECT_MESSAGES = {
  name: 'Name is required (3–60 characters).',
  key: 'Key must be 2–6 letters.',
} as const

export function validateProjectName(value: string): string | undefined {
  const length = value.trim().length
  return length >= 3 && length <= 60 ? undefined : PROJECT_MESSAGES.name
}

export function validateProjectKey(value: string): string | undefined {
  return /^[A-Za-z]{2,6}$/.test(value.trim()) ? undefined : PROJECT_MESSAGES.key
}

/** "Customer Onboarding" -> "CO", "Billing" -> "BILL": initials for several words, else the first letters. */
export function suggestProjectKey(name: string): string {
  const words = name
    .toUpperCase()
    .split(/[^A-Z]+/)
    .filter(Boolean)
  if (words.length === 0) return ''
  return words.length === 1 ? words[0]!.slice(0, 4) : words.map((w) => w[0]).join('').slice(0, 6)
}

export const SPRINT_MESSAGES = {
  name: 'Name is required (up to 60 characters).',
  goal: 'Goal can be at most 200 characters.',
  startDate: 'Choose a start date.',
  endDate: 'End date must be after the start date.',
  dateRange: 'Dates must be within 5 years of today.',
  length: 'A sprint can be at most 90 days long.',
} as const

/** As backend SprintRules: far-off or endless sprints are typing mistakes. */
export const SPRINT_LIMITS = { maxLengthDays: 90, dateRangeYears: 5 } as const

export function validateSprintName(value: string): string | undefined {
  const length = value.trim().length
  return length > 0 && length <= 60 ? undefined : SPRINT_MESSAGES.name
}

/** "2026-12-05" moved by whole years; 29 February becomes the 28th in a year without one, as DateOnly.AddYears does. */
function shiftYears(isoDay: string, years: number): string {
  const [y, m, d] = isoDay.split('-')
  const year = Number(y) + years
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
  return `${String(year).padStart(4, '0')}-${m}-${m === '02' && d === '29' && !leap ? '28' : d}`
}

/** The first and last day a sprint date may be (within 5 years of `today`), e.g. for date inputs' min and max. */
export function sprintDateBounds(today = toIsoDay(new Date())): { min: string; max: string } {
  return { min: shiftYears(today, -SPRINT_LIMITS.dateRangeYears), max: shiftYears(today, SPRINT_LIMITS.dateRangeYears) }
}

/**
 * The API's sprint date rules: within 5 years of today, end after start, at most 90 days long.
 * All are ISO dates (2026-12-05), which compare correctly as text.
 */
export function validateSprintDates(
  start: string,
  end: string,
  required = false,
  today = toIsoDay(new Date()),
): { startDate?: string; endDate?: string } {
  if (required && !start) return { startDate: SPRINT_MESSAGES.startDate }
  if (required && !end) return { endDate: SPRINT_MESSAGES.endDate }
  const { min, max } = sprintDateBounds(today)
  const errors: { startDate?: string; endDate?: string } = {}
  if (start && (start < min || start > max)) errors.startDate = SPRINT_MESSAGES.dateRange
  if (end && (end < min || end > max)) errors.endDate = SPRINT_MESSAGES.dateRange
  else if (start && end && end <= start) errors.endDate = SPRINT_MESSAGES.endDate
  else if (start && end && end > addDays(start, SPRINT_LIMITS.maxLengthDays)) errors.endDate = SPRINT_MESSAGES.length
  return errors
}

// ---------------------------------------------------------------- labels

export const MAX_LABELS = 5
export const MAX_LABEL_LENGTH = 24

/** Shown when typed text cannot be a label; matches the API's labels message. */
export const LABEL_MESSAGE = 'Use up to 24 letters, digits or hyphens (a-z, 0-9, -).'

/**
 * A label as the API stores it: lower case, spaces as hyphens. Returns null when it cannot be a label
 * (too long, or characters other than a-z, 0-9 and hyphens). ASCII only, the same rule as the API's
 * TicketRules.IsValidLabel, so anything accepted here is accepted there and can be typed back to filter.
 */
export function normalizeLabel(value: string): string | null {
  const label = value.trim().toLowerCase().split(/\s+/).filter(Boolean).join('-')
  return label.length <= MAX_LABEL_LENGTH && /^[a-z0-9][a-z0-9-]*$/.test(label) ? label : null
}
