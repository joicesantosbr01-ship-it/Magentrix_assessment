import { sameCustomerEmail } from '@/composables/useListQuery'

/** Whether a ticket's customer is the one picked out on the board (email letter case ignored). */
export function isHighlighted(customerEmail: string, highlight: string | null | undefined): boolean {
  return !!highlight && sameCustomerEmail(customerEmail, highlight)
}

/**
 * The sentence the highlight bar gives for how many of the customer's tickets are in view. `more` says a column
 * still has tickets to load, so the count may grow.
 */
export function highlightSummary(count: number, more: boolean): string {
  if (count === 0) return more ? 'None yet in the tickets loaded.' : 'None of their tickets match the filters.'
  return `${more ? 'At least ' : ''}${count} ${count === 1 ? 'ticket' : 'tickets'} highlighted on the board.`
}
