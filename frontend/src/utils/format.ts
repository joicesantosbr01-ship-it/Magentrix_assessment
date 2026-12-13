const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const dateYearFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const fullFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' })

/** "Dec 4" this year, "Dec 4, 2025" otherwise. */
export function formatDate(iso: string, now = new Date()): string {
  const date = new Date(iso)
  return (date.getFullYear() === now.getFullYear() ? dateFormat : dateYearFormat).format(date)
}

/** "Dec 4, 2026, 9:30 AM", for tooltips and screen readers. */
export function formatDateTime(iso: string): string {
  return fullFormat.format(new Date(iso))
}

/** "just now", "5m ago", "3h ago", "2d ago", then the date. */
export function formatRelative(iso: string, now = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return formatDate(iso, now)
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('')
}

/** A mail link to the address and nothing else: "?" or "&" in a stored address must not add a subject or a hidden copy. */
export function mailtoLink(email: string): string {
  return `mailto:${encodeURIComponent(email).replaceAll('%40', '@')}`
}
