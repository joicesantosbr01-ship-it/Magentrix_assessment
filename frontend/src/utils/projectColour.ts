/**
 * Eight deep colours that give white text 4.5:1 or better. They keep clear of the brand purple (selection and the
 * customer highlight) and of pink and red (priority). The order puts the seeded projects, BILL, TECH and ACCT,
 * on blue, teal and brown.
 */
export const PROJECT_COLOURS = ['#15803d', '#4d7c0f', '#475569', '#92400e', '#0e7490', '#1e3a8a', '#0f766e', '#1d4ed8'] as const

/** A project's colour comes from its key alone, so it is the same on every screen and in every session. */
export function projectColour(key: string): string {
  let hash = 0
  for (const char of key.trim().toUpperCase()) hash = (hash * 31 + char.codePointAt(0)!) >>> 0
  return PROJECT_COLOURS[hash % PROJECT_COLOURS.length]!
}
