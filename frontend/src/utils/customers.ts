import type { CustomerOverview } from '@/types/customer'

export type CustomerSort = 'active' | 'targets' | 'recent' | 'name'
export type CustomerViewStyle = 'list' | 'cards' | 'compact' | 'chart'

export const CUSTOMER_VIEWS: readonly { value: CustomerViewStyle; label: string }[] = [
  { value: 'list', label: 'List' },
  { value: 'cards', label: 'Cards' },
  { value: 'compact', label: 'Compact' },
  { value: 'chart', label: 'Chart' },
]

/** The style a URL or the browser's memory names, or null when it names none. */
export function parseViewStyle(value: string | null): CustomerViewStyle | null {
  return CUSTOMER_VIEWS.find((v) => v.value === value)?.value ?? null
}

export const CUSTOMER_SORTS: readonly { value: CustomerSort; label: string }[] = [
  { value: 'active', label: 'Most active tickets' },
  { value: 'targets', label: 'Fewest targets met' },
  { value: 'recent', label: 'Recent activity' },
  { value: 'name', label: 'Name' },
]

export function activeTickets(customer: CustomerOverview): number {
  return customer.statuses.open + customer.statuses.inProgress
}

/** Share of judged first response targets that were met, in whole percent; null when none can be judged yet. */
export function targetsMetPercent(customer: CustomerOverview): number | null {
  const judged = customer.targetsMet + customer.targetsMissed
  return judged === 0 ? null : Math.round((customer.targetsMet / judged) * 100)
}

export function matchesCustomer(customer: CustomerOverview, search: string): boolean {
  const term = search.trim().toLowerCase()
  return !term || customer.name.toLowerCase().includes(term) || customer.email.toLowerCase().includes(term)
}

/** A sorted copy. Ties keep the order given, which is by name as the API sends it. */
export function sortCustomers(customers: readonly CustomerOverview[], sort: CustomerSort): CustomerOverview[] {
  const by: Record<CustomerSort, (a: CustomerOverview, b: CustomerOverview) => number> = {
    active: (a, b) => activeTickets(b) - activeTickets(a),
    // Customers with nothing to judge go last: they are not the ones being let down.
    targets: (a, b) => (targetsMetPercent(a) ?? 101) - (targetsMetPercent(b) ?? 101),
    recent: (a, b) => Date.parse(b.lastActivityAt) - Date.parse(a.lastActivityAt),
    name: () => 0,
  }
  return [...customers].sort(by[sort])
}
