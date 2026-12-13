import type { RouteLocationRaw } from 'vue-router'
import type { CustomerOverview } from '@/types/customer'

/** What every view of the customers is given: the same people, searched and sorted, and where each one leads. */
export interface CustomerViewProps {
  customers: readonly CustomerOverview[]
  /** The board of all tickets with this customer's tickets highlighted: where selecting a customer goes. */
  boardLink: (customer: CustomerOverview) => RouteLocationRaw
  /** The customer's panel with their tickets and timeline. */
  detailsLink: (customer: CustomerOverview) => RouteLocationRaw
}
