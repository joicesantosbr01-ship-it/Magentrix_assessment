/** Deep enough that white initials read on every one of them (4.5:1 or better). */
const COLOURS = ['#6d28d9', '#4338ca', '#0f766e', '#be185d', '#1d4ed8', '#c2410c']

/** "Lena Fischer" -> "LF"; one word gives its first letter. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters = words.length > 1 ? [words[0]!, words[words.length - 1]!] : words
  return letters.map((w) => [...w][0]!.toUpperCase()).join('')
}

/** The same person gets the same colour on every visit and in every view, whatever the case of the email. */
export function avatarColour(email: string): string {
  let hash = 0
  for (const char of email.toLowerCase()) hash = (hash * 31 + char.codePointAt(0)!) >>> 0
  return COLOURS[hash % COLOURS.length]!
}
