import { describe, expect, it } from 'vitest'
import { PROJECT_COLOURS, projectColour } from '@/utils/projectColour'

/** WCAG relative luminance and contrast of white text on a colour. */
function contrastWithWhite(hex: string): number {
  const channel = (i: number) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
  return 1.05 / (luminance + 0.05)
}

describe('projectColour', () => {
  it('is the same every time and ignores letter case and surrounding spaces', () => {
    expect(projectColour('BILL')).toBe(projectColour('BILL'))
    expect(projectColour('bill')).toBe(projectColour('BILL'))
    expect(projectColour(' Bill ')).toBe(projectColour('BILL'))
  })

  it('always gives one of the palette colours, whatever the key', () => {
    for (const key of ['A', 'AB', 'BILL', 'TECH', 'ACCT', 'ABCDEF', 'ZZZZZZ', '', 'İSTANBUL', 'x'.repeat(50)]) {
      expect(PROJECT_COLOURS).toContain(projectColour(key))
    }
  })

  it.each(PROJECT_COLOURS)('lets white text read on %s (4.5:1 or better)', (colour) => {
    expect(contrastWithWhite(colour)).toBeGreaterThanOrEqual(4.5)
  })

  it('has eight different colours, none of them the brand purple or a pink', () => {
    expect(new Set(PROJECT_COLOURS).size).toBe(PROJECT_COLOURS.length)
    for (const colour of PROJECT_COLOURS) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16))
      const purple = b > r && b > g + 40 && r > g // violet and pink-violet: blue and red both above green
      const pink = r > 150 && b > 80 && g < 80
      expect(purple || pink, colour).toBe(false)
    }
  })

  it('gives the seeded projects three different colours', () => {
    const colours = ['BILL', 'TECH', 'ACCT'].map(projectColour)
    expect(new Set(colours).size).toBe(3)
    // Pinned, so a change to the palette order is a decision and not an accident.
    expect(colours).toEqual(['#1d4ed8', '#0f766e', '#92400e'])
  })

  it('spreads keys over the palette instead of favouring a few colours', () => {
    const keys = Array.from({ length: 26 * 26 }, (_, i) => String.fromCharCode(65 + Math.floor(i / 26), 65 + (i % 26)))
    const counts = new Map<string, number>()
    for (const key of keys) counts.set(projectColour(key), (counts.get(projectColour(key)) ?? 0) + 1)
    expect(counts.size).toBe(PROJECT_COLOURS.length)
    for (const count of counts.values()) expect(count).toBeGreaterThan(keys.length / PROJECT_COLOURS.length / 2)
  })
})
