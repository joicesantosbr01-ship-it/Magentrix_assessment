import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Read as a file: the test runner turns imported stylesheets into nothing. It runs from the frontend folder.
const css = readFileSync(resolve(process.cwd(), 'src/style.css'), 'utf-8')

/**
 * The look of the customer highlight is decided in the stylesheet, which the component tests do not load.
 * These guard the decisions: purple thick border, no pink, no fading, and a card that pulses from bigger to normal,
 * can be told to stop, and never loops under reduced motion.
 */
describe('customer highlight in the stylesheet', () => {
  const rule = (selector: string) => {
    const start = css.indexOf(`${selector} {`)
    return start < 0 ? '' : css.slice(start, css.indexOf('}', start))
  }

  it('draws a thick brand-purple border that follows the ticket shape', () => {
    const highlighted = rule('.is-highlighted .ticket')
    expect(highlighted).toContain('filter: drop-shadow(3px 0 0 var(--color-brand-600))')
    for (const side of ['3px 0 0', '-3px 0 0', '0 3px 0', '0 -3px 0']) expect(highlighted).toContain(`drop-shadow(${side} var(--color-brand-600))`)
  })

  it('does not resize, tint or move the card', () => {
    const everything = css.slice(css.indexOf('.is-highlighted'))
    const block = rule('.is-highlighted .ticket')
    for (const property of ['transform', 'scale', 'width', 'height', 'padding', 'margin', 'zoom']) expect(block).not.toContain(`${property}:`)
    expect(everything).not.toMatch(/\.is-highlighted[^{]*\.ticket-paper/)
  })

  it('leaves every other card alone: nothing dims, fades or blurs them', () => {
    expect(css).not.toContain('.is-dimmed')
    expect(css).not.toMatch(/blur\(/)
    expect(css).not.toMatch(/saturate\(/)
  })

  it('has no pink', () => {
    expect(css).not.toContain('--color-spot')
    expect(css).not.toMatch(/#(?:db2777|ec4899|f472b6|fdf2f8|9d174d)/i)
  })

  it('pulses from bigger than normal to exactly normal size, rests, and repeats', () => {
    const start = css.indexOf('@keyframes spot')
    const frames = css.slice(start, css.indexOf('@keyframes float-in'))
    const from = Number(/0%\s*\{[^}]*scale\(([\d.]+)\)/.exec(frames)?.[1])
    const rest = /35%,\s*100%\s*\{[^}]*scale\(([\d.]+)\)/.exec(frames)
    expect(from).toBeGreaterThan(1)
    expect(from).toBeLessThanOrEqual(1.15) // a nudge, not a jump
    expect(Number(rest?.[1])).toBe(1) // settles at 35% and rests at normal size until the loop starts again
    const animation = /--animate-spot:\s*spot\s+([\d.]+)s[^;]*;/.exec(css)
    expect(animation).not.toBeNull()
    expect(Number(animation![1])).toBeGreaterThanOrEqual(1.5) // a rest between pulses, not a flutter
    expect(Number(animation![1])).toBeLessThanOrEqual(3)
    expect(animation![0]).toContain('infinite')
  })

  it('can be switched off for the whole board with one attribute', () => {
    expect(css).toMatch(/\[data-pulse='off'\]\s+\.animate-spot\s*\{\s*animation:\s*none;\s*\}/)
    // Not inside a layer: an unlayered rule beats the layered utility that sets the animation.
    const before = css.slice(0, css.indexOf("[data-pulse='off']"))
    expect((before.match(/\{/g) ?? []).length).toBe((before.match(/\}/g) ?? []).length)
  })

  it('leaves the end state alone: the card rests at normal size', () => {
    expect(rule('.is-highlighted')).not.toMatch(/transform|scale/)
    expect(rule('.is-highlighted .ticket')).not.toMatch(/transform|scale/)
  })

  it('never loops under reduced motion: the rule that shortens every animation also stops repeats', () => {
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
    expect(reduced).toMatch(/\*,[\s\S]*animation-duration: 0\.01ms !important/)
    // Without this a 0.01 ms loop would flicker 100,000 times a second instead of standing still.
    expect(reduced).toMatch(/animation-iteration-count: 1 !important/)
  })
})
