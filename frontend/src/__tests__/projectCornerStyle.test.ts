import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Read as a file: the test runner turns imported stylesheets into nothing. It runs from the frontend folder.
const css = readFileSync(resolve(process.cwd(), 'src/style.css'), 'utf-8')

/** The project corner is decided in the stylesheet, which the component tests do not load. */
describe('project corner in the stylesheet', () => {
  const rule = (selector: string) => {
    const start = css.indexOf(`${selector} {`)
    return start < 0 ? '' : css.slice(start, css.indexOf('}', start))
  }

  it('is a triangle in the top-left corner of the ticket paper, in the project colour', () => {
    const corner = rule('.project-corner')
    expect(corner).toContain('position: absolute')
    expect(corner).toMatch(/top:\s*0/)
    expect(corner).toMatch(/left:\s*0/)
    expect(corner).toContain('background: var(--corner)')
    expect(corner).toContain('clip-path: polygon(0 0, 100% 0, 0 100%)') // vertices: top-left, top-right, bottom-left
    expect(rule('.ticket-paper')).toContain('position: relative') // so the corner is placed against the paper
  })

  it('writes the key along the diagonal, in white, centred on the middle of the triangle', () => {
    const text = rule('.project-corner-text')
    expect(text).toContain('rotate(-45deg)')
    expect(text).toContain('translate(-50%, -50%)')
    expect(text).toMatch(/top:\s*33%/)
    expect(text).toMatch(/left:\s*33%/)
    expect(text).toContain('color: #fff')
    expect(text).toContain('white-space: nowrap')
  })

  it('stays small: under three and a half rem, and narrower than the stub of a card and of the ticket page', () => {
    const size = Number(/--corner-size:\s*([\d.]+)rem/.exec(rule('.project-corner'))?.[1])
    expect(size).toBeLessThanOrEqual(3.5)
    expect(size).toBeLessThan(Number(/--stub-width:\s*([\d.]+)rem/.exec(rule('.ticket'))?.[1]))
    expect(size).toBeLessThan(Number(/--stub-width:\s*([\d.]+)rem/.exec(rule('.ticket-hero'))?.[1]))
  })

  it('leaves room under the corner: the stub starts its key below the triangle, on a card and on the ticket page', () => {
    const size = Number(/--corner-size:\s*([\d.]+)rem/.exec(rule('.project-corner'))?.[1])
    // The key starts `left` in from the stub's edge, where the triangle reaches down to (size - left) from the top.
    const clearance = (selector: string) => {
      const [top, , , left] = rule(selector)
        .match(/padding:\s*([^;]+);/)![1]!
        .split(/\s+/)
        .map((v) => parseFloat(v))
      return top! - (size - left!)
    }
    expect(clearance('.ticket-stub')).toBeGreaterThanOrEqual(0)
    expect(clearance('.ticket-hero .ticket-stub')).toBeGreaterThanOrEqual(0)
  })

  it('does not resize the ticket or take part in its layout', () => {
    const corner = rule('.project-corner')
    expect(corner).not.toMatch(/margin|padding|float/)
    for (const selector of ['.project-corner', '.ticket-hero .project-corner']) expect(rule(selector)).not.toMatch(/transform|scale/)
  })
})
