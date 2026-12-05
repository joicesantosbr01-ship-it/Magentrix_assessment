import { describe, expect, it } from 'vitest'
import router from '@/router'

describe('router', () => {
  it('resolves a numeric ticket id to the detail page with a number prop', () => {
    const route = router.resolve('/tickets/42')
    expect(route.name).toBe('ticket-detail')
    const props = route.matched[0]!.props.default as (r: typeof route) => { id: number }
    expect(props(route)).toEqual({ id: 42 })
  })

  it.each(['/tickets/abc', '/nope', '/tickets/1/extra'])('sends %s to not-found', (path) => {
    expect(router.resolve(path).name).toBe('not-found')
  })
})
