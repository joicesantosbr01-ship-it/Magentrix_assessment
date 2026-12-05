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
  comment: 'Comment must be 1–2000 characters.',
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
